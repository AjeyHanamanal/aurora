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

import { readFileSync, writeFileSync } from 'node:fs';

const PACIFIC_TIMEZONE = 'America/Los_Angeles';

/**
 * @param {{
 *   filePath: string,
 *   dailyBudget: number,
 *   now?: () => number,
 *   logger: { info: (message: string, details?: Record<string, unknown>) => void, error: (message: string, details?: Record<string, unknown>) => void }
 * }} options
 */
export function createQuotaStore(options) {
  const { filePath, dailyBudget, logger } = options;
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

  return {
    tryConsumeSearch,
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
      persist();
    }
  }

  function loadOrInit() {
    try {
      const raw = readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) {
        return parsed;
      }
    } catch {
      // File absent or unreadable on first run — start fresh.
    }

    const initial = makeInitialState(now());
    logger.info('Quota store initialised', { filePath, budget: dailyBudget });
    return initial;
  }

  function persist() {
    try {
      writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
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
    typeof s.searchesUsedToday === 'number' &&
    s.lastDiscoveryAt !== null &&
    typeof s.lastDiscoveryAt === 'object'
  );
}

/**
 * @typedef {{
 *   quotaDate: string,
 *   searchesUsedToday: number,
 *   lastDiscoveryAt: Record<string, string>
 * }} State
 */
