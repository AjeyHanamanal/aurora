import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createApp } from '../src/app.js';
import { createCache } from '../src/services/cache.service.js';
import { createChannelCatalog } from '../src/services/channel-catalog.service.js';
import { createLiveStatusService } from '../src/services/live-status.service.js';
import { createQuotaStore } from '../src/services/quota-store.js';
import { createYouTubeService } from '../src/services/youtube.service.js';

export const silentLogger = {
  info() {},
  error() {},
};

/**
 * @param {import('express').Express} app
 */
export async function listen(app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind to a port.');
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

/**
 * Build a minimal Express app wired with the catalog but NO live-status
 * service. All 17 existing metadata tests use this helper unchanged.
 *
 * @param {{
 *   channels: { id: string, displayName: string, youtubeHandle: string, youtubeUrl: string }[],
 *   apiKey?: string,
 *   fetchImpl: typeof fetch,
 *   ttlSeconds?: number,
 *   now?: () => number,
 *   youtubeConfigured?: boolean
 * }} options
 */
export function createTestApp(options) {
  const apiKey = options.apiKey ?? 'test-key';
  const youtubeConfigured = options.youtubeConfigured ?? apiKey.length > 0;
  const env = {
    nodeEnv: 'test',
    youtubeConfigured,
  };
  const cache = createCache({ now: options.now });
  const youtube = createYouTubeService({
    apiKey: youtubeConfigured ? apiKey : '',
    timeoutMs: 1000,
    fetchImpl: options.fetchImpl,
    logger: silentLogger,
  });
  const catalog = createChannelCatalog({
    channels: options.channels,
    youtube,
    cache,
    ttlSeconds: options.ttlSeconds ?? 3600,
    youtubeConfigured,
  });

  return createApp({
    env,
    catalog,
    rateLimitEnabled: false,
    logger: silentLogger,
  });
}

/**
 * Build an Express app wired with both catalog AND live-status service.
 * Live-status scheduling is disabled (intervals set to 999 hours) so timers
 * never fire during tests; callers control state by calling the service directly.
 *
 * @param {{
 *   channels: { id: string, displayName: string, youtubeHandle: string, youtubeUrl: string }[],
 *   metaFetchImpl: typeof fetch,
 *   liveFetchImpl: typeof fetch,
 *   apiKey?: string,
 *   now?: () => number,
 *   quotaStore?: ReturnType<typeof createQuotaStore>,
 * }} options
 * @returns {{ app: import('express').Express, liveStatusService: ReturnType<typeof createLiveStatusService> }}
 */
export function createTestAppWithLive(options) {
  const apiKey = options.apiKey ?? 'test-key';
  const now = options.now ?? (() => Date.now());

  const metaYoutube = createYouTubeService({
    apiKey,
    timeoutMs: 1000,
    fetchImpl: options.metaFetchImpl,
    logger: silentLogger,
  });

  const liveYoutube = createYouTubeService({
    apiKey,
    timeoutMs: 1000,
    fetchImpl: options.liveFetchImpl,
    logger: silentLogger,
  });

  const cache = createCache({ now });
  const catalog = createChannelCatalog({
    channels: options.channels,
    youtube: metaYoutube,
    cache,
    ttlSeconds: 3600,
    youtubeConfigured: true,
  });

  const quotaStore = options.quotaStore ?? (() => {
    const dir = mkdtempSync(join(tmpdir(), 'aurora-quota-'));
    return createQuotaStore({
      filePath: join(dir, 'quota-state.json'),
      dailyBudget: 80,
      now,
      logger: silentLogger,
    });
  })();

  const liveStatusService = createLiveStatusService({
    channels: options.channels,
    youtube: liveYoutube,
    quotaStore,
    // Scheduler intervals at 999 hours — timers never fire in tests.
    liveDiscoveryIntervalMs: 999 * 60 * 60 * 1000,
    liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
    staleAfterMs: 180_000,
    youtubeConfigured: true,
    logger: silentLogger,
    now,
  });

  const app = createApp({
    env: { nodeEnv: 'test', youtubeConfigured: true },
    catalog,
    liveStatusService,
    rateLimitEnabled: false,
    logger: silentLogger,
  });

  return { app, liveStatusService };
}

/**
 * In-memory quota store for tests. Creates a temporary directory in os.tmpdir()
 * so read/write works on all platforms including Windows.
 * Returns the store plus a cleanup function that removes the temp dir.
 *
 * @param {{ now?: () => number, dailyBudget?: number }} [options]
 * @returns {{ store: ReturnType<typeof createQuotaStore>, cleanup: () => void }}
 */
export function createTestQuotaStore(options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'aurora-quota-'));
  const filePath = join(dir, 'quota-state.json');
  const store = createQuotaStore({
    filePath,
    dailyBudget: options.dailyBudget ?? 80,
    dailyDataBudget: options.dailyDataBudget,
    now: options.now ?? (() => Date.now()),
    logger: silentLogger,
  });
  return {
    store,
    filePath,
    cleanup() {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
    },
  };
}

export const SAMPLE_CHANNELS = [
  {
    id: 'nasa',
    displayName: 'NASA',
    youtubeHandle: '@NASA',
    youtubeUrl: 'https://www.youtube.com/@NASA',
  },
  {
    id: 'sky-news',
    displayName: 'Sky News',
    youtubeHandle: '@SkyNews',
    youtubeUrl: 'https://www.youtube.com/@SkyNews',
  },
];

/**
 * @param {URL} url
 */
export function paramsWithoutKey(url) {
  const params = Object.fromEntries(url.searchParams.entries());
  delete params.key;
  return params;
}

// ── Shared mock response helpers ─────────────────────────────────────────────

/**
 * @param {number} status
 * @param {unknown} body
 */
export function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function quotaBody() {
  return {
    error: {
      code: 403,
      message: 'quota',
      errors: [{ reason: 'quotaExceeded', domain: 'youtube.quota' }],
    },
  };
}

/**
 * Build a minimal channels.list snippet response for a UC… id.
 * @param {string} ucId
 * @param {{ title?: string, description?: string, thumbnailUrl?: string }} [overrides]
 */
export function channelSnippetItem(ucId, overrides = {}) {
  return {
    id: ucId,
    snippet: {
      title: overrides.title ?? `Channel ${ucId}`,
      description: overrides.description ?? '',
      thumbnails: { high: { url: overrides.thumbnailUrl ?? `https://img.test/${ucId}.jpg` } },
    },
  };
}

/**
 * Build a minimal videos.list item that is currently live.
 *
 * @param {string} videoId
 * @param {{
 *   title?: string,
 *   description?: string,
 *   thumbnailUrl?: string,
 *   concurrentViewers?: string,
 *   actualStartTime?: string,
 *   embeddable?: boolean
 * }} [overrides]
 */
export function liveVideoItem(videoId, overrides = {}) {
  return {
    id: videoId,
    snippet: {
      title: overrides.title ?? `Live stream ${videoId}`,
      description: overrides.description ?? '',
      thumbnails: {
        high: { url: overrides.thumbnailUrl ?? `https://img.test/live-${videoId}.jpg` },
      },
    },
    liveStreamingDetails: {
      actualStartTime: overrides.actualStartTime ?? '2026-12-05T10:00:00Z',
      concurrentViewers: overrides.concurrentViewers ?? '1234',
    },
    status: {
      embeddable: overrides.embeddable ?? true,
    },
  };
}

/**
 * Build a videos.list item that has ended (actualEndTime populated).
 * @param {string} videoId
 */
export function endedVideoItem(videoId) {
  return {
    id: videoId,
    snippet: {
      title: 'Ended stream',
      description: '',
      thumbnails: { high: { url: 'https://img.test/ended.jpg' } },
    },
    liveStreamingDetails: {
      actualStartTime: '2026-12-05T08:00:00Z',
      actualEndTime: '2026-12-05T09:00:00Z',
      concurrentViewers: '0',
    },
    status: { embeddable: true },
  };
}
