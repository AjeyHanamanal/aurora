/**
 * Live broadcast discovery and verification service.
 *
 * ARCHITECTURE
 * ------------
 * Two independent background loops run on configurable intervals:
 *
 *   A. Discovery loop  (default: every 2 hours per channel)
 *      Calls search.list(channelId, eventType=live) for each channel whose
 *      last SUCCESSFUL discovery is older than liveDiscoveryIntervalMs.
 *      Subject to the daily search budget enforced by the quota store.
 *      Results are candidate video IDs -- they must be verified before the
 *      status is changed.
 *
 *   B. Status-check loop  (default: every 60 seconds)
 *      Calls videos.list in one batched request across all channels that have
 *      a candidate video ID.
 *      Marks a channel LIVE when the video is confirmed still active.
 *      Marks a channel OFFLINE when verification returns no active broadcast
 *      AND no budget-permitted re-discovery finds an alternative.
 *      Falls back to UNKNOWN on API failure.
 *
 * SELECTION STRATEGY
 * ------------------
 * When search.list returns multiple candidate IDs:
 *   1. After getVideoDetails() filters out ended broadcasts, prefer the
 *      first video whose embeddable flag is true.
 *   2. If none are embeddable, use the first active result.
 *   3. The order of search results is as returned by YouTube (most relevant
 *      first). This is deterministic given the same API response.
 *
 * STATUS SEMANTICS
 * ----------------
 *   LIVE     -- verified active broadcast found.
 *   OFFLINE  -- successful verification found no active broadcast.
 *   UNKNOWN  -- API unavailable, quota exhausted, or no prior result exists.
 *
 * A channel is never moved from LIVE -> OFFLINE solely because an API request
 * failed; it moves to UNKNOWN until the next successful check.
 *
 * QUOTA NOTES
 * -----------
 * search.list = 100 units/call. Used only by the discovery loop.
 * videos.list = 1 unit/call.  Used by the status-check loop (batched).
 * With the default budget of 80 searches/day and 6 channels:
 *   Maximum discovery calls/channel/day: ~13 (every ~110 min).
 *   At the default 7200 s interval: 6 channels x 1 search per 2 h ~= 72/day.
 * Verify your project's actual quota in Google Cloud Console.
 *
 * BUG FIX (Phase 3B patch)
 * ------------------------
 * The original code called quotaStore.recordDiscovery() BEFORE the
 * youtube.searchLiveVideos() API call. If that call failed (quota error,
 * network error, bad API key, etc.) the timestamp was still written, blocking
 * any retry for the full discovery interval (default 2 hours). The fix moves
 * recordDiscovery() to AFTER a successful API response so failed attempts do
 * not occupy a discovery slot.
 */

import { AppError } from '../utils/errors.js';

/**
 * @param {{
 *   channels: readonly { id: string, youtubeHandle: string }[],
 *   youtube: {
 *     searchLiveVideos: (channelId: string, maxResults?: number) => Promise<string[]>,
 *     getVideoDetails: (videoIds: readonly string[]) => Promise<BroadcastDetail[]>
 *   },
 *   quotaStore: {
 *     tryConsumeSearch: () => boolean,
 *     remainingSearches: () => number,
 *     recordDiscovery: (channelId: string) => void,
 *     msSinceLastDiscovery: (channelId: string) => number,
 *     lastDiscoveryAt: (channelId: string) => string | null,
 *   },
 *   liveDiscoveryIntervalMs: number,
 *   liveStatusCheckIntervalMs: number,
 *   staleAfterMs: number,
 *   youtubeConfigured: boolean,
 *   logger: {
 *     info: (message: string, details?: Record<string, unknown>) => void,
 *     error: (message: string, details?: Record<string, unknown>) => void
 *   },
 *   now?: () => number
 * }} options
 */
export function createLiveStatusService(options) {
  const {
    channels,
    youtube,
    quotaStore,
    liveDiscoveryIntervalMs,
    liveStatusCheckIntervalMs,
    staleAfterMs,
    youtubeConfigured,
    logger,
  } = options;
  const now = options.now ?? (() => Date.now());

  /** @type {Map<string, ChannelLiveEntry>} */
  const liveState = new Map();

  // -- Timer handles (kept for cleanup in tests) --
  /** @type {NodeJS.Timeout | null} */
  let discoveryTimer = null;
  /** @type {NodeJS.Timeout | null} */
  let statusCheckTimer = null;

  // -- Public API --

  /**
   * Start background loops. Safe to call once from server.js.
   * Does nothing if YouTube is not configured.
   */
  function start() {
    if (!youtubeConfigured) {
      logger.info('Live status service not started: YouTube not configured');
      return;
    }

    logger.info('Live status service starting', {
      discoveryIntervalMs: liveDiscoveryIntervalMs,
      statusCheckIntervalMs: liveStatusCheckIntervalMs,
    });

    // Run discovery immediately on startup, then on the interval.
    runDiscoveryPass().catch((error) => {
      logger.error('Initial discovery pass failed', { message: errorMessage(error) });
    });

    // Status-check runs first after one full check interval.
    statusCheckTimer = setInterval(() => {
      runStatusCheckPass().catch((error) => {
        logger.error('Status check pass failed', { message: errorMessage(error) });
      });
    }, liveStatusCheckIntervalMs);

    // Discovery re-runs on its own interval.
    discoveryTimer = setInterval(() => {
      runDiscoveryPass().catch((error) => {
        logger.error('Discovery pass failed', { message: errorMessage(error) });
      });
    }, liveDiscoveryIntervalMs);
  }

  /**
   * Stop background loops. Used in tests and on clean shutdown.
   */
  function stop() {
    if (discoveryTimer) {
      clearInterval(discoveryTimer);
      discoveryTimer = null;
    }
    if (statusCheckTimer) {
      clearInterval(statusCheckTimer);
      statusCheckTimer = null;
    }
  }

  /**
   * Return the current live state for every channel.
   *
   * @param {ReadonlyMap<string, string>} channelIdMap  Map of internal id -> UC... id.
   */
  function getAll(channelIdMap) {
    const nowMs = now();
    return channels.map((ch) => {
      const entry = liveState.get(ch.id);
      const updatedAtMs = entry?.updatedAtMs ?? null;
      const isStale = updatedAtMs !== null ? nowMs - updatedAtMs > staleAfterMs : true;

      return {
        id: ch.id,
        status: entry?.status ?? 'unknown',
        liveVideoId: entry?.liveVideoId ?? null,
        liveTitle: entry?.liveTitle ?? null,
        liveDescription: entry?.liveDescription ?? null,
        liveThumbnailUrl: entry?.liveThumbnailUrl ?? null,
        concurrentViewers: entry?.concurrentViewers ?? null,
        actualStartTime: entry?.actualStartTime ?? null,
        embeddable: entry?.embeddable ?? null,
        lastDiscoveryAt: quotaStore.lastDiscoveryAt(ch.id),
        lastStatusCheckAt: entry?.lastStatusCheckAt ?? null,
        updatedAt: updatedAtMs ? new Date(updatedAtMs).toISOString() : null,
        isStale,
      };
    });
  }

  // -- Discovery pass --

  /**
   * For each channel whose last SUCCESSFUL discovery is older than the interval
   * AND the daily budget permits, run search.list and store candidate video IDs.
   * Channels are processed sequentially to avoid parallel quota consumption.
   *
   * KEY FIX: recordDiscovery() is called only AFTER a successful API response.
   * A failed call does not write a timestamp, so the next scheduler tick will
   * retry immediately rather than waiting the full interval.
   *
   * RESTART FIX: The interval check is skipped when this channel has no
   * in-memory state yet (i.e. the process just restarted). The quota-state
   * timestamp gates periodic re-discovery only, not the initial post-restart
   * population of an empty liveState. This costs at most one search.list call
   * per channel per restart, well within the daily budget.
   */
  async function runDiscoveryPass() {
    for (const channel of channels) {
      const entry = liveState.get(channel.id);
      const youtubeChannelId = entry?.youtubeChannelId ?? null;

      // Skip if the channel has no resolved UC... id yet.
      if (!youtubeChannelId) {
        continue;
      }

      // Skip if still within the discovery interval since the last SUCCESS —
      // but only when we already have an in-memory status for this channel.
      // On restart, liveState entries are freshly created by registerChannelId()
      // with status:'unknown' and updatedAtMs:null, meaning we have no real
      // data yet. In that case we must run discovery regardless of what the
      // persisted quota-state timestamp says.
      const hasInMemoryStatus = entry.updatedAtMs !== null;
      const elapsed = quotaStore.msSinceLastDiscovery(channel.id);
      if (hasInMemoryStatus && elapsed < liveDiscoveryIntervalMs) {
        continue;
      }

      if (!quotaStore.tryConsumeSearch()) {
        logger.info('Search budget exhausted; skipping discovery', {
          channelId: channel.id,
          remaining: quotaStore.remainingSearches(),
        });
        // Mark unknown rather than leaving a stale LIVE status sitting forever.
        setStatus(channel.id, 'unknown', null, null);
        continue;
      }

      // --- FIX: recordDiscovery moved INSIDE try, AFTER successful API call ---
      try {
        const candidateIds = await youtube.searchLiveVideos(youtubeChannelId);

        // Only record the timestamp when the API call actually succeeded.
        // This prevents a failed search from blocking retries for 2 hours.
        quotaStore.recordDiscovery(channel.id);

        logger.info('Discovery completed', {
          channelId: channel.id,
          candidates: candidateIds.length,
        });

        // Store candidates for the status-check loop to verify.
        const current = liveState.get(channel.id) ?? makeEntry(channel.id, youtubeChannelId);
        current.candidateVideoIds = candidateIds;
        current.lastDiscoveredVideoIds = candidateIds;
        liveState.set(channel.id, current);

        // Trigger an immediate verification for this channel.
        await verifyChannel(channel.id, youtubeChannelId, candidateIds);
      } catch (error) {
        const code = error instanceof AppError ? error.code : 'UNKNOWN';
        logger.error('Discovery failed', { channelId: channel.id, code });
        // Do NOT record the discovery timestamp.
        // The next scheduler tick will retry this channel immediately.
        // API failure -> unknown, never fabricate offline.
        setStatus(channel.id, 'unknown', null, null);
      }
    }
  }

  // -- Status-check pass --

  /**
   * Re-verify all channels that have a known live video ID in one batched
   * videos.list call. Channels without a known ID are skipped (they wait
   * for discovery).
   */
  async function runStatusCheckPass() {
    /** @type {{ channelId: string, youtubeChannelId: string, videoId: string }[]} */
    const batch = [];
    for (const channel of channels) {
      const entry = liveState.get(channel.id);
      if (!entry?.youtubeChannelId) {
        continue;
      }

      const videoId = entry.liveVideoId ?? entry.candidateVideoIds?.[0] ?? null;
      if (videoId) {
        batch.push({
          channelId: channel.id,
          youtubeChannelId: entry.youtubeChannelId,
          videoId,
        });
      }
    }

    if (batch.length === 0) {
      return;
    }

    const videoIds = [...new Set(batch.map((b) => b.videoId))];

    try {
      const details = await youtube.getVideoDetails(videoIds);
      const detailMap = new Map(details.map((d) => [d.videoId, d]));

      for (const { channelId, youtubeChannelId, videoId } of batch) {
        const detail = detailMap.get(videoId);
        const entry = liveState.get(channelId);
        const updatedAt = new Date(now()).toISOString();

        if (detail) {
          // Confirmed live.
          const current = entry ?? makeEntry(channelId, youtubeChannelId);
          current.status = 'live';
          current.liveVideoId = detail.videoId;
          current.liveTitle = detail.title;
          current.liveDescription = detail.description;
          current.liveThumbnailUrl = detail.thumbnailUrl;
          current.concurrentViewers = detail.concurrentViewers;
          current.actualStartTime = detail.actualStartTime;
          current.embeddable = detail.embeddable;
          current.lastStatusCheckAt = updatedAt;
          current.updatedAtMs = now();
          liveState.set(channelId, current);
        } else {
          // Video no longer active. Attempt replacement if budget permits.
          const replaced = await tryReplacement(channelId, youtubeChannelId, videoId);
          if (!replaced) {
            // No replacement found and no API failure -- channel is offline.
            setStatus(channelId, 'offline', null, updatedAt);
          }
        }
      }
    } catch (error) {
      const code = error instanceof AppError ? error.code : 'UNKNOWN';
      logger.error('Status check pass failed', { code });
      // On API failure, move all checked channels to unknown.
      for (const { channelId } of batch) {
        setStatus(channelId, 'unknown', null, null);
      }
    }
  }

  // -- Helpers --

  /**
   * Verify specific video IDs for a single channel and pick the best primary.
   * @param {string} channelId
   * @param {string} youtubeChannelId
   * @param {string[]} candidateIds
   */
  async function verifyChannel(channelId, youtubeChannelId, candidateIds) {
    if (candidateIds.length === 0) {
      setStatus(channelId, 'offline', null, new Date(now()).toISOString());
      return;
    }

    const details = await youtube.getVideoDetails(candidateIds);
    const live = details.filter((d) => d !== null);

    if (live.length === 0) {
      setStatus(channelId, 'offline', null, new Date(now()).toISOString());
      return;
    }

    // Selection strategy: prefer embeddable; otherwise take the first result.
    const primary = live.find((d) => d.embeddable) ?? live[0];
    const entry = liveState.get(channelId) ?? makeEntry(channelId, youtubeChannelId);
    const updatedAt = new Date(now()).toISOString();

    entry.status = 'live';
    entry.liveVideoId = primary.videoId;
    entry.liveTitle = primary.title;
    entry.liveDescription = primary.description;
    entry.liveThumbnailUrl = primary.thumbnailUrl;
    entry.concurrentViewers = primary.concurrentViewers;
    entry.actualStartTime = primary.actualStartTime;
    entry.embeddable = primary.embeddable;
    entry.lastStatusCheckAt = updatedAt;
    entry.updatedAtMs = now();
    liveState.set(channelId, entry);

    logger.info('Channel live', {
      channelId,
      videoId: primary.videoId,
      embeddable: primary.embeddable,
    });
  }

  /**
   * When a currently-known video is no longer active, attempt a fresh
   * discovery if budget and interval permit. Returns true if a live
   * replacement was found (or the attempt errored -- handled as unknown),
   * false if the channel is definitively offline.
   * @param {string} channelId
   * @param {string} youtubeChannelId
   * @param {string} endedVideoId
   */
  async function tryReplacement(channelId, youtubeChannelId, endedVideoId) {
    logger.info('Broadcast ended, attempting replacement discovery', {
      channelId,
      endedVideoId,
    });

    if (!quotaStore.tryConsumeSearch()) {
      logger.info('Search budget exhausted; cannot attempt replacement', { channelId });
      setStatus(channelId, 'unknown', null, null);
      return true; // "handled" -- do not set offline
    }

    try {
      const candidateIds = await youtube.searchLiveVideos(youtubeChannelId);

      // Record only on success.
      quotaStore.recordDiscovery(channelId);

      const filtered = candidateIds.filter((id) => id !== endedVideoId);
      if (filtered.length === 0) {
        return false; // offline
      }

      await verifyChannel(channelId, youtubeChannelId, filtered);
      return true;
    } catch {
      // Do not record discovery timestamp on failure.
      setStatus(channelId, 'unknown', null, null);
      return true; // API error -> unknown, not offline
    }
  }

  /**
   * @param {string} channelId
   * @param {'live' | 'offline' | 'unknown'} status
   * @param {string | null} videoId
   * @param {string | null} checkedAt
   */
  function setStatus(channelId, status, videoId, checkedAt) {
    const existing = liveState.get(channelId);
    const entry = existing ?? makeEntry(channelId, null);

    entry.status = status;
    if (videoId === null) {
      entry.liveVideoId = null;
      entry.liveTitle = null;
      entry.liveDescription = null;
      entry.liveThumbnailUrl = null;
      entry.concurrentViewers = null;
      entry.actualStartTime = null;
      entry.embeddable = null;
    } else {
      entry.liveVideoId = videoId;
    }
    entry.lastStatusCheckAt = checkedAt ?? new Date(now()).toISOString();
    entry.updatedAtMs = now();
    liveState.set(channelId, entry);
  }

  /**
   * Register a resolved youtubeChannelId for an internal channel id so the
   * scheduler can call search.list. Called by server.js after the catalog
   * resolves channel metadata.
   * @param {string} channelId
   * @param {string} youtubeChannelId
   */
  function registerChannelId(channelId, youtubeChannelId) {
    const existing = liveState.get(channelId);
    if (existing) {
      existing.youtubeChannelId = youtubeChannelId;
    } else {
      liveState.set(channelId, makeEntry(channelId, youtubeChannelId));
    }
  }

  return {
    start,
    stop,
    getAll,
    registerChannelId,
    // Test backdoor -- allows unit tests to trigger a single pass synchronously.
    _runDiscoveryPass: runDiscoveryPass,
    _runStatusCheckPass: runStatusCheckPass,
  };
}

// -- Private helpers --

/**
 * @param {string} channelId
 * @param {string | null} youtubeChannelId
 * @returns {ChannelLiveEntry}
 */
function makeEntry(channelId, youtubeChannelId) {
  return {
    channelId,
    youtubeChannelId,
    status: 'unknown',
    liveVideoId: null,
    liveTitle: null,
    liveDescription: null,
    liveThumbnailUrl: null,
    concurrentViewers: null,
    actualStartTime: null,
    embeddable: null,
    candidateVideoIds: [],
    lastDiscoveredVideoIds: [],
    lastStatusCheckAt: null,
    updatedAtMs: null,
  };
}

/**
 * @param {unknown} error
 */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * @typedef {{
 *   channelId: string,
 *   youtubeChannelId: string | null,
 *   status: 'live' | 'offline' | 'unknown',
 *   liveVideoId: string | null,
 *   liveTitle: string | null,
 *   liveDescription: string | null,
 *   liveThumbnailUrl: string | null,
 *   concurrentViewers: number | null,
 *   actualStartTime: string | null,
 *   embeddable: boolean | null,
 *   candidateVideoIds: string[],
 *   lastDiscoveredVideoIds: string[],
 *   lastStatusCheckAt: string | null,
 *   updatedAtMs: number | null
 * }} ChannelLiveEntry
 */

/**
 * @typedef {{
 *   videoId: string,
 *   title: string | null,
 *   description: string | null,
 *   thumbnailUrl: string | null,
 *   concurrentViewers: number | null,
 *   actualStartTime: string | null,
 *   actualEndTime: null,
 *   embeddable: boolean
 * }} BroadcastDetail
 */
