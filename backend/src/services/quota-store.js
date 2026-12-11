/**
 * Persistent daily search-request counter for YouTube search.list quota
 * management.
 *
 * YouTube quota resets at midnight Pacific Time (America/Los_Angeles),
 * regardless of the server's local timezone. This module tracks the
 * calendar date in that timezone to determine when to reset the counter.
 *
 * PERSISTENCE MODEL
 * -----------------
 * The counter and discovery timestamps are written to a local JSON file
 * (`backend/.quota-state.json`). This survives process restarts so the
 * scheduler does not re-spend quota immediately after a restart.
 *
 * This is a single-instance development model. A multi-instance production
 * deployment MUST replace this with a shared store (Redis, a database row,
 * or equivalent) so all instances share one counter.
 *
 * The file is gitignored via backend/.gitignore (`*.quota-state.json`
 * and `.quota-state.json` patterns). Never commit it.
 */

import { readFileSync, renameSync, writeFileSync } from 'node:fs';

const PACIFIC_TIMEZONE = 'America/Los_Angeles';

/**
 * @param {{
 *   filePath: string,
 *   dailyBudget: number,
 *   dailyDataBudget?: number,
 *   now?: () => number,
 *   logger: { info: (message: string, details?: Record<string, unknown>) => void, error: (message: string, details?: Record<string, unknown>) => void }
 * }} options
 */
export function createQuotaStore(options) {
  const { filePath, dailyBudget, dailyDataBudget = 9500, logger } = options;
  const now = options.now ?? (() => Date.now());

  /** @type {State} */
  let state = loadOrInit();

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Returns true and increments the counter if a search.list request is
   * permitted within today's budget. Returns false without incrementing when
   * the budget is exhausted.
   *
   * Thread-safety note: Node.js is single-threaded so this check-and-increment
   * is atomic within a single process, which is the supported deployment model.
   */
  function tryConsumeSearch() {
    maybeReset();
    if (state.searchesUsedToday >= dailyBudget) {
      return false;
    }
    state.searchesUsedToday += 1;
    persist();
    return true;
  }

  function tryConsumeData() {
    maybeReset();
    const used = state.dataRequestsToday ?? 0;
    if (used >= dailyDataBudget) return false;
    state.dataRequestsToday = used + 1;
    persist();
    return true;
  }

  /** How many search slots remain today. */
  function remainingSearches() {
    maybeReset();
    return Math.max(0, dailyBudget - state.searchesUsedToday);
  }

  /** How many search slots have been used today. */
  function usedSearches() {
    maybeReset();
    return state.searchesUsedToday;
  }

  /**
   * Record the timestamp at which a discovery attempt was made for a channel.
   * @param {string} channelId
   */
  function recordDiscovery(channelId) {
    state.lastDiscoveryAt[channelId] = new Date(now()).toISOString();
    persist();
  }

  /**
   * ISO string of the last discovery attempt for a channel, or null.
   * @param {string} channelId
   */
  function lastDiscoveryAt(channelId) {
    return state.lastDiscoveryAt[channelId] ?? null;
  }

  /**
   * Milliseconds since the last discovery attempt for a channel, or Infinity
   * when no prior attempt exists.
   * @param {string} channelId
   */
  function msSinceLastDiscovery(channelId) {
    const ts = state.lastDiscoveryAt[channelId];
    if (!ts) {
      return Infinity;
    }
    return now() - new Date(ts).getTime();
  }

  function getVerifiedVideo(channelId, youtubeChannelId) {
    const verified = state.verifiedVideos?.[channelId];
    return verified?.youtubeChannelId === youtubeChannelId && typeof verified.videoId === 'string'
      ? verified.videoId
      : null;
  }

  function rememberVerifiedVideo(channelId, youtubeChannelId, videoId) {
    if (getVerifiedVideo(channelId, youtubeChannelId) === videoId) return;
    state.verifiedVideos ??= {};
    state.verifiedVideos[channelId] = { youtubeChannelId, videoId };
    persist();
  }

  function forgetVerifiedVideo(channelId, youtubeChannelId, videoId) {
    if (getVerifiedVideo(channelId, youtubeChannelId) !== videoId) return;
    delete state.verifiedVideos[channelId];
    persist();
  }

  return {
    getVerifiedVideo,
    rememberVerifiedVideo,
    forgetVerifiedVideo,
    tryConsumeSearch,
    tryConsumeData,
    remainingSearches,
    usedSearches,
    recordDiscovery,
    lastDiscoveryAt,
    msSinceLastDiscovery,
  };

  // ── Internals ──────────────────────────────────────────────────────────────

  /**
   * Reset the daily counter when the Pacific calendar date has advanced.
   */
  function maybeReset() {
    const today = pacificDate(now());
    if (state.quotaDate !== today) {
      logger.info('YouTube quota day rolled over', {
        previous: state.quotaDate,
        current: today,
        previousUsed: state.searchesUsedToday,
      });
      state.quotaDate = today;
      state.searchesUsedToday = 0;
      state.dataRequestsToday = 0;
      persist();
    }
  }

  function loadOrInit() {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      if (isValidState(parsed)) return parsed;
      throw new Error('Invalid quota state format.');
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        logger.error('Quota state unreadable; blocking requests until the next quota day.');
        return { ...makeInitialState(now()), searchesUsedToday: dailyBudget, dataRequestsToday: dailyDataBudget };
      }
    }

    const initial = makeInitialState(now());
    logger.info('Quota store initialised', { filePath, budget: dailyBudget });
    return initial;
  }

  function persist() {
    try {
      const tempPath = `${filePath}.tmp`;
      writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
      renameSync(tempPath, filePath);
    } catch (error) {
      logger.error('Failed to persist quota state', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns the YYYY-MM-DD calendar date string in the Pacific timezone.
 * @param {number} ms  Unix timestamp in milliseconds.
 */
function pacificDate(ms) {
  return new Date(ms).toLocaleDateString('en-CA', { timeZone: PACIFIC_TIMEZONE });
}

/**
 * @param {number} ms
 * @returns {State}
 */
function makeInitialState(ms) {
  return {
    quotaDate: pacificDate(ms),
    searchesUsedToday: 0,
    lastDiscoveryAt: {},
  };
}

/**
 * @param {unknown} value
 * @returns {value is State}
 */
function isValidState(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const s = /** @type {Record<string, unknown>} */ (value);
  return (
    typeof s.quotaDate === 'string' &&
    Number.isSafeInteger(s.searchesUsedToday) && Number(s.searchesUsedToday) >= 0 &&
    (s.dataRequestsToday === undefined ||
      (Number.isSafeInteger(s.dataRequestsToday) && Number(s.dataRequestsToday) >= 0)) &&
    s.lastDiscoveryAt !== null &&
    typeof s.lastDiscoveryAt === 'object'
  );
}

/**
 * @typedef {{
 *   quotaDate: string,
 *   searchesUsedToday: number,
 *   dataRequestsToday?: number,
 *   lastDiscoveryAt: Record<string, string>,
 *   verifiedVideos?: Record<string, { youtubeChannelId: string, videoId: string }>
 * }} State
 */
