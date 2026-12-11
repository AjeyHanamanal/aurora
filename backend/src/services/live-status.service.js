/**
 * Verify known video IDs in one batched request, then discover broadcasts for
 * channels whose status needs a search. Discovery uses the daily quota store.
 * Recoverable search failures back off before retrying, and an upstream quota
 * error pauses all searches. A failed check never confirms an offline status.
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
 *     getVerifiedVideo: (channelId: string, youtubeChannelId: string) => string | null,
 *     rememberVerifiedVideo: (channelId: string, youtubeChannelId: string, videoId: string) => void,
 *     forgetVerifiedVideo: (channelId: string, youtubeChannelId: string, videoId: string) => void,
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
  let nextSearchAt = 0;
  /** @type {NodeJS.Timeout | null} */
  let statusCheckTimer = null;
  let checking = false;
  const retryDelayMs = Math.max(60_000, Math.min(liveDiscoveryIntervalMs, 15 * 60_000));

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

    if (statusCheckTimer) return;

    void checkChannels();
    statusCheckTimer = setInterval(() => void checkChannels(), liveStatusCheckIntervalMs);
  }

  async function checkChannels() {
    if (checking) return;
    checking = true;
    try {
      await runStatusCheckPass();
      await runDiscoveryPass();
    } catch (error) {
      logger.error('Live status check failed', { message: errorMessage(error) });
    } finally {
      checking = false;
    }
  }

  function stop() {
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
      const freshnessMs = entry?.status === 'offline'
        ? liveDiscoveryIntervalMs + Math.max(staleAfterMs, liveStatusCheckIntervalMs)
        : staleAfterMs;
      const isStale = entry?.status === 'unknown' || updatedAtMs === null || nowMs - updatedAtMs > freshnessMs;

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

  async function runDiscoveryPass() {
    for (const channel of channels) {
      const entry = liveState.get(channel.id);
      const youtubeChannelId = entry?.youtubeChannelId ?? null;

      // Skip if the channel has no resolved UC... id yet.
      if (!youtubeChannelId) {
        continue;
      }

      if (entry.liveVideoId || entry.candidateVideoIds.length > 0) continue;
      if (now() < nextSearchAt || now() < entry.nextDiscoveryAt) continue;
      const elapsed = quotaStore.msSinceLastDiscovery(channel.id);
      if (entry.status === 'offline' && elapsed < liveDiscoveryIntervalMs) {
        continue;
      }

      if (!quotaStore.tryConsumeSearch()) {
        logger.info('Search budget exhausted; skipping discovery', {
          channelId: channel.id,
          remaining: quotaStore.remainingSearches(),
        });
        break;
      }

      entry.nextDiscoveryAt = now() + retryDelayMs;
      try {
        const candidateIds = await youtube.searchLiveVideos(youtubeChannelId);

        // Only record the timestamp when the API call actually succeeded.
        // This prevents a failed search from blocking retries for 2 hours.
        quotaStore.recordDiscovery(channel.id);
        entry.nextDiscoveryAt = 0;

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
        if (code === 'QUOTA') nextSearchAt = now() + retryDelayMs;
        // Do NOT record the discovery timestamp.
        // Retry after the cooldown, subject to the existing daily budget.
        // API failure -> unknown, never fabricate offline.
        setStatus(channel.id, 'unknown', null, null);
        if (code === 'QUOTA') break;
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
    /** @type {{ channelId: string, youtubeChannelId: string, videoIds: string[] }[]} */
    const batch = [];
    for (const channel of channels) {
      const entry = liveState.get(channel.id);
      if (!entry?.youtubeChannelId) {
        continue;
      }

      const videoIds = entry.liveVideoId ? [entry.liveVideoId] : entry.candidateVideoIds;
      if (videoIds.length > 0) {
        batch.push({
          channelId: channel.id,
          youtubeChannelId: entry.youtubeChannelId,
          videoIds,
        });
      }
    }

    if (batch.length === 0) {
      return;
    }

    const videoIds = [...new Set(batch.flatMap((b) => b.videoIds))];

    try {
      const details = await youtube.getVideoDetails(videoIds);
      const detailMap = new Map(details.map((d) => [d.videoId, d]));

      for (const { channelId, youtubeChannelId, videoIds } of batch) {
        const [videoId] = videoIds;
        const entry = liveState.get(channelId);
        const updatedAt = new Date(now()).toISOString();

        const detail = videoIds.map((id) => detailMap.get(id)).find((item) =>
          item && (item.youtubeChannelId === youtubeChannelId ||
            (!item.youtubeChannelId && !entry?.requiresCandidateOwner)),
        );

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
          current.requiresCandidateOwner = false;
          liveState.set(channelId, current);
          quotaStore.rememberVerifiedVideo(channelId, youtubeChannelId, detail.videoId);
        } else {
          // Video no longer active. Attempt replacement if budget permits.
          quotaStore.forgetVerifiedVideo(channelId, youtubeChannelId, videoId);
          if (entry) entry.requiresCandidateOwner = false;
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
      if (code === 'QUOTA') nextSearchAt = now() + retryDelayMs;
      // On API failure, move all checked channels to unknown.
      for (const { channelId } of batch) {
        const entry = liveState.get(channelId);
        if (entry?.liveVideoId) entry.candidateVideoIds = [entry.liveVideoId];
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
    const live = details.filter((d) => d && (!d.youtubeChannelId || d.youtubeChannelId === youtubeChannelId));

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

    quotaStore.rememberVerifiedVideo(channelId, youtubeChannelId, primary.videoId);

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

    const entry = liveState.get(channelId);
    if (entry) entry.candidateVideoIds = [];
    if (now() < nextSearchAt || !quotaStore.tryConsumeSearch()) {
      logger.info('Search unavailable; cannot attempt replacement', { channelId });
      setStatus(channelId, 'unknown', null, null);
      return true; // "handled" -- do not set offline
    }

    if (entry) entry.nextDiscoveryAt = now() + retryDelayMs;
    try {
      const candidateIds = await youtube.searchLiveVideos(youtubeChannelId);

      // Record only on success.
      quotaStore.recordDiscovery(channelId);

      const filtered = candidateIds.filter((id) => id !== endedVideoId);
      if (filtered.length === 0) {
        return false; // offline
      }

      if (entry) entry.candidateVideoIds = filtered;
      await verifyChannel(channelId, youtubeChannelId, filtered);
      return true;
    } catch (error) {
      if (error instanceof AppError && error.code === 'QUOTA') nextSearchAt = now() + retryDelayMs;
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
    if (status === 'offline') entry.candidateVideoIds = [];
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
    if (checkedAt) entry.lastStatusCheckAt = checkedAt;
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
    if (existing?.youtubeChannelId === youtubeChannelId) return;

    const entry = makeEntry(channelId, youtubeChannelId);
    const savedVideo = quotaStore.getVerifiedVideo(channelId, youtubeChannelId);
    entry.candidateVideoIds = savedVideo ? [savedVideo] : [];
    entry.requiresCandidateOwner = entry.candidateVideoIds.length > 0;
    liveState.set(channelId, entry);
  }

  function offerCandidates(channelId, youtubeChannelId, videoIds) {
    const entry = liveState.get(channelId);
    if (!entry || entry.youtubeChannelId !== youtubeChannelId || entry.liveVideoId || !videoIds.length) return;
    entry.candidateVideoIds = [...new Set([...entry.candidateVideoIds, ...videoIds])].slice(0, 5);
    entry.requiresCandidateOwner = true;
  }

  return {
    offerCandidates,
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
    requiresCandidateOwner: false,
    lastDiscoveredVideoIds: [],
    nextDiscoveryAt: 0,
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
 *   requiresCandidateOwner: boolean,
 *   lastDiscoveredVideoIds: string[],
 *   nextDiscoveryAt: number,
 *   lastStatusCheckAt: string | null,
 *   updatedAtMs: number | null
 * }} ChannelLiveEntry
 */

/**
 * @typedef {{
 *   videoId: string,
 *   youtubeChannelId?: string | null,
 *   title: string | null,
 *   description: string | null,
 *   thumbnailUrl: string | null,
 *   concurrentViewers: number | null,
 *   actualStartTime: string | null,
 *   actualEndTime: null,
 *   embeddable: boolean
 * }} BroadcastDetail
 */
