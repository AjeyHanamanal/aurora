import { AppError } from '../utils/errors.js';

const NODE_ENVIRONMENTS = new Set(['development', 'test', 'production']);

function readWebOrigins(value = '') {
  return value.split(',').map((origin) => origin.trim()).filter(Boolean).map((origin) => {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol === 'https:' && parsed.origin === origin) return origin;
    } catch {
      // Configuration errors are reported without echoing the input.
    }
    throw new AppError('CONFIGURATION', 'WEB_ALLOWED_ORIGINS must contain HTTPS origins only.');
  });
}

/**
 * Read and validate process environment. The YouTube API key may be empty so
 * the health endpoint can run before credentials exist.
 * @param {NodeJS.ProcessEnv} [source]
 */
export function loadEnv(source = process.env) {
  const nodeEnv = readString(source.NODE_ENV, 'development');
  if (!NODE_ENVIRONMENTS.has(nodeEnv)) {
    throw new AppError('CONFIGURATION', 'NODE_ENV must be development, test, or production.', {
      statusCode: 500,
      retryable: false,
    });
  }

  const youtubeApiKey = readString(source.YOUTUBE_API_KEY, '');

  return {
    port: readInteger(source.PORT, 'PORT', 5000, 1, 65535),
    nodeEnv,
    webOrigins: readWebOrigins(source.WEB_ALLOWED_ORIGINS),
    youtubeApiKey,
    youtubeConfigured: youtubeApiKey.length > 0,
    youtubeRequestTimeoutMs: readInteger(
      source.YOUTUBE_REQUEST_TIMEOUT_MS,
      'YOUTUBE_REQUEST_TIMEOUT_MS',
      10_000,
      1,
      120_000,
    ),
    channelMetadataCacheTtlSeconds: readInteger(
      source.CHANNEL_METADATA_CACHE_TTL_SECONDS,
      'CHANNEL_METADATA_CACHE_TTL_SECONDS',
      86_400,
      1,
      604_800,
    ),
    // ── Phase 3B: live stream detection ──────────────────────────────────────
    // How often the background scheduler runs search.list to discover new
    // broadcasts on each channel (seconds). Default: 7200 s = 2 hours.
    liveDiscoveryIntervalSeconds: readInteger(
      source.LIVE_DISCOVERY_INTERVAL_SECONDS,
      'LIVE_DISCOVERY_INTERVAL_SECONDS',
      7_200,
      30,
      86_400,
    ),
    // How often the background scheduler re-verifies a known live video ID
    // using videos.list (seconds). Default: 60 s.
    liveStatusCheckIntervalSeconds: readInteger(
      source.LIVE_STATUS_CHECK_INTERVAL_SECONDS,
      'LIVE_STATUS_CHECK_INTERVAL_SECONDS',
      60,
      10,
      3_600,
    ),
    // Maximum search.list requests consumed per calendar day (Pacific Time,
    // which is when the YouTube API quota resets). Default: 80.
    // Verify your actual per-project quota in Google Cloud Console before
    // increasing this. Each search.list call costs 100 quota units.
    youtubeDailySearchBudget: readInteger(
      source.YOUTUBE_DAILY_SEARCH_BUDGET,
      'YOUTUBE_DAILY_SEARCH_BUDGET',
      80,
      1,
      100,
    ),
    // A live-status entry older than this (seconds) is flagged `isStale: true`
    // in the channels response. Default: 180 s = 3 minutes.
    liveStatusStaleAfterSeconds: readInteger(
      source.LIVE_STATUS_STALE_AFTER_SECONDS,
      'LIVE_STATUS_STALE_AFTER_SECONDS',
      180,
      10,
      86_400,
    ),
  };
}

/**
 * @param {string | undefined} value
 * @param {string} fallback
 */
function readString(value, fallback) {
  if (value === undefined) {
    return fallback;
  }
  return value.trim();
}

/**
 * @param {string | undefined} value
 * @param {string} name
 * @param {number} fallback
 * @param {number} min
 * @param {number} max
 */
function readInteger(value, name, fallback, min, max) {
  const raw = value === undefined || value.trim() === '' ? String(fallback) : value.trim();
  if (!/^[0-9]+$/.test(raw)) {
    throw new AppError('CONFIGURATION', `${name} must be an integer.`, {
      statusCode: 500,
      retryable: false,
    });
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new AppError('CONFIGURATION', `${name} must be between ${min} and ${max}.`, {
      statusCode: 500,
      retryable: false,
    });
  }

  return parsed;
}
