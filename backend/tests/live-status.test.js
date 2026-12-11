/**
 * Phase 3B live-status tests.
 *
 * All tests use injected fetchImpl — zero real YouTube API quota is consumed.
 *
 * Coverage:
 *   YouTube service  — searchLiveVideos, getVideoDetails
 *   QuotaStore       — budget enforcement, day rollover, persistence
 *   LiveStatusService — live/offline/unknown transitions, stale detection,
 *                       embeddable preference, stale-on-budget-exhaustion,
 *                       replacement discovery when broadcast ends
 *   GET /api/channels — extended fields present in merged response
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createQuotaStore } from '../src/services/quota-store.js';
import { createLiveStatusService } from '../src/services/live-status.service.js';
import { createYouTubeService } from '../src/services/youtube.service.js';
import { AppError } from '../src/utils/errors.js';
import {
    channelSnippetItem,
    createTestAppWithLive,
    createTestQuotaStore,
    endedVideoItem,
    jsonResponse,
    listen,
    liveVideoItem,
    quotaBody,
    SAMPLE_CHANNELS,
    silentLogger,
} from './support.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

const NASA_UC = 'UCNASA';
const SKY_UC = 'UCSKY';

/**
 * Build a scripted fetchImpl that handles channels.list (metadata) calls only.
 */
function metaFetchImpl(input) {
  const url = new URL(input);
  const forHandle = url.searchParams.get('forHandle');
  if (forHandle) {
    const idMap = { NASA: NASA_UC, SkyNews: SKY_UC };
    const id = idMap[forHandle];
    return Promise.resolve(jsonResponse(200, { items: id ? [{ id }] : [] }));
  }
  const ids = (url.searchParams.get('id') ?? '').split(',').filter(Boolean);
  return Promise.resolve(jsonResponse(200, {
    items: ids.map((id) => channelSnippetItem(id)),
  }));
}

// ── YouTube service: searchLiveVideos ─────────────────────────────────────────

describe('YouTube service — searchLiveVideos', () => {
  it('extracts video IDs from a search.list live response', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async (input) => {
        const url = new URL(input);
        assert.equal(url.pathname.endsWith('/search'), true);
        assert.equal(url.searchParams.get('channelId'), NASA_UC);
        assert.equal(url.searchParams.get('eventType'), 'live');
        assert.equal(url.searchParams.get('type'), 'video');
        return jsonResponse(200, {
          items: [
            { id: { videoId: 'vid1' }, snippet: { title: 'Live NASA' } },
            { id: { videoId: 'vid2' }, snippet: { title: 'Archive' } },
          ],
        });
      },
    });

    const ids = await service.searchLiveVideos(NASA_UC);
    assert.deepEqual(ids, ['vid1', 'vid2']);
  });

  it('returns an empty array when no live broadcasts are found', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () => jsonResponse(200, { items: [] }),
    });

    const ids = await service.searchLiveVideos(NASA_UC);
    assert.deepEqual(ids, []);
  });

  it('bounds maxResults to 5', async () => {
    let capturedMax = null;
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async (input) => {
        const url = new URL(input);
        capturedMax = url.searchParams.get('maxResults');
        return jsonResponse(200, { items: [] });
      },
    });

    await service.searchLiveVideos(NASA_UC, 999);
    assert.equal(capturedMax, '5');
  });

  it('throws QUOTA when quota is exhausted', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () => jsonResponse(403, quotaBody()),
    });

    await assert.rejects(
      () => service.searchLiveVideos(NASA_UC),
      (err) => err instanceof AppError && err.code === 'QUOTA',
    );
  });

  it('throws TIMEOUT on network timeout', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () => {
        const e = new Error('timed out');
        e.name = 'TimeoutError';
        throw e;
      },
    });

    await assert.rejects(
      () => service.searchLiveVideos(NASA_UC),
      (err) => err instanceof AppError && err.code === 'TIMEOUT',
    );
  });
});

// ── YouTube service: getVideoDetails ─────────────────────────────────────────

describe('YouTube service — getVideoDetails', () => {
  it('maps a live video item to the expected shape', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () =>
        jsonResponse(200, {
          items: [liveVideoItem('vid1', {
            title: 'NASA Live',
            description: 'Space',
            thumbnailUrl: 'https://img.test/vid1.jpg',
            concurrentViewers: '42000',
            actualStartTime: '2026-12-05T10:00:00Z',
            embeddable: true,
          })],
        }),
    });

    const results = await service.getVideoDetails(['vid1']);
    assert.equal(results.length, 1);
    assert.equal(results[0].videoId, 'vid1');
    assert.equal(results[0].title, 'NASA Live');
    assert.equal(results[0].description, 'Space');
    assert.equal(results[0].thumbnailUrl, 'https://img.test/vid1.jpg');
    assert.equal(results[0].concurrentViewers, 42000);
    assert.equal(results[0].actualStartTime, '2026-12-05T10:00:00Z');
    assert.equal(results[0].actualEndTime, null);
    assert.equal(results[0].embeddable, true);
  });

  it('filters out ended broadcasts (actualEndTime populated)', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () =>
        jsonResponse(200, { items: [endedVideoItem('vid-ended')] }),
    });

    const results = await service.getVideoDetails(['vid-ended']);
    assert.equal(results.length, 0);
  });

  it('returns null concurrentViewers when the field is absent', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () =>
        jsonResponse(200, {
          items: [{
            id: 'vid1',
            snippet: { title: 'Live', description: '', thumbnails: {} },
            liveStreamingDetails: { actualStartTime: '2026-12-05T10:00:00Z' },
            status: { embeddable: true },
          }],
        }),
    });

    const results = await service.getVideoDetails(['vid1']);
    assert.equal(results.length, 1);
    assert.equal(results[0].concurrentViewers, null);
  });

  it('marks non-embeddable broadcasts with embeddable:false', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () =>
        jsonResponse(200, {
          items: [liveVideoItem('vid1', { embeddable: false })],
        }),
    });

    const results = await service.getVideoDetails(['vid1']);
    assert.equal(results[0].embeddable, false);
  });

  it('batches video IDs in groups of 50 (matches channels.list batch test)', async () => {
    const batches = [];
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async (input) => {
        const url = new URL(input);
        const ids = (url.searchParams.get('id') ?? '').split(',').filter(Boolean);
        batches.push(ids.length);
        const items = ids.map((id) => liveVideoItem(id));
        return jsonResponse(200, { items });
      },
    });

    const videoIds = Array.from({ length: 53 }, (_, i) => `vid${i}`);
    const results = await service.getVideoDetails(videoIds);
    assert.equal(batches.length, 2);
    assert.equal(batches[0], 50);
    assert.equal(batches[1], 3);
    assert.equal(results.length, 53);
  });
});

// ── QuotaStore ────────────────────────────────────────────────────────────────

describe('QuotaStore', () => {
  it('allows searches within budget and blocks when exhausted', () => {
    const { store, cleanup } = createTestQuotaStore({ dailyBudget: 3 });
    try {
      assert.equal(store.tryConsumeSearch(), true);
      assert.equal(store.tryConsumeSearch(), true);
      assert.equal(store.tryConsumeSearch(), true);
      assert.equal(store.tryConsumeSearch(), false); // exhausted
      assert.equal(store.usedSearches(), 3);
      assert.equal(store.remainingSearches(), 0);
    } finally {
      cleanup();
    }
  });

  it('records discovery timestamps and reports elapsed time', () => {
    let clock = 1_000_000;
    const { store, cleanup } = createTestQuotaStore({ now: () => clock });
    try {
      assert.equal(store.lastDiscoveryAt('nasa'), null);
      assert.equal(store.msSinceLastDiscovery('nasa'), Infinity);

      store.recordDiscovery('nasa');
      assert.equal(typeof store.lastDiscoveryAt('nasa'), 'string');

      clock += 5_000;
      assert.equal(store.msSinceLastDiscovery('nasa'), 5_000);
    } finally {
      cleanup();
    }
  });

  it('resets the counter when the Pacific calendar date advances', () => {
    // Start on 2026-12-05 Pacific (UTC-8 → 08:00 UTC = midnight Pacific)
    // 2026-12-05T08:00:00Z in ms
    const dec5PacificMidnightMs = new Date('2026-12-05T08:00:00Z').getTime();
    let clock = dec5PacificMidnightMs;
    const { store, cleanup } = createTestQuotaStore({ now: () => clock, dailyBudget: 10 });
    try {
      store.tryConsumeSearch();
      store.tryConsumeSearch();
      assert.equal(store.usedSearches(), 2);

      // Advance to next Pacific day (+ 24 h)
      clock += 24 * 60 * 60 * 1000;
      assert.equal(store.usedSearches(), 0); // reset
      assert.equal(store.remainingSearches(), 10);
    } finally {
      cleanup();
    }
  });
});

// ── LiveStatusService ─────────────────────────────────────────────────────────

describe('LiveStatusService — status transitions', () => {
  it('marks a channel LIVE when search and verify both succeed', async () => {
    let clock = Date.now();
    const { store: quotaStoreInst, cleanup } = createTestQuotaStore({ now: () => clock });

    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, { items: [{ id: { videoId: 'vid-nasa-live' } }] });
          }
          return jsonResponse(200, { items: [liveVideoItem('vid-nasa-live')] });
        },
      });

      const service = createLiveStatusService({
        channels: SAMPLE_CHANNELS,
        youtube: liveYoutube,
        quotaStore: quotaStoreInst,
        liveDiscoveryIntervalMs: 0, // always eligible
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
        now: () => clock,
      });

      service.registerChannelId('nasa', NASA_UC);
      // Manually trigger one discovery pass
      await service['runDiscoveryPass']?.() ?? await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC], ['sky-news', SKY_UC]]));
      const nasa = entries.find((e) => e.id === 'nasa');

      assert.equal(nasa.status, 'live');
      assert.equal(nasa.liveVideoId, 'vid-nasa-live');
      assert.equal(nasa.isStale, false);
      assert.equal(nasa.liveTitle, `Live stream vid-nasa-live`);
      assert.equal(typeof nasa.lastDiscoveryAt, 'string');
      assert.equal(typeof nasa.lastStatusCheckAt, 'string');
      assert.equal(typeof nasa.updatedAt, 'string');
    } finally {
      cleanup();
    }
  });

  it('marks a channel OFFLINE when search returns no live broadcasts', async () => {
    const { store: qs, cleanup } = createTestQuotaStore();
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, { items: [] }); // no live broadcasts
          }
          return jsonResponse(200, { items: [] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].status, 'offline');
      assert.equal(entries[0].liveVideoId, null);
    } finally {
      cleanup();
    }
  });

  it('marks a channel UNKNOWN when the API request fails', async () => {
    const { store: qs, cleanup } = createTestQuotaStore();
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async () => jsonResponse(403, quotaBody()),
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].status, 'unknown');
    } finally {
      cleanup();
    }
  });

  it('prefers embeddable broadcast when multiple are found', async () => {
    const { store: qs, cleanup } = createTestQuotaStore();
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, {
              items: [
                { id: { videoId: 'vid-not-embeddable' } },
                { id: { videoId: 'vid-embeddable' } },
              ],
            });
          }
          return jsonResponse(200, {
            items: [
              liveVideoItem('vid-not-embeddable', { embeddable: false }),
              liveVideoItem('vid-embeddable', { embeddable: true }),
            ],
          });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].liveVideoId, 'vid-embeddable');
      assert.equal(entries[0].embeddable, true);
      assert.equal(entries[0].status, 'live');
    } finally {
      cleanup();
    }
  });

  it('uses non-embeddable broadcast when no embeddable one exists (still live)', async () => {
    const { store: qs, cleanup } = createTestQuotaStore();
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, { items: [{ id: { videoId: 'vid-not-embeddable' } }] });
          }
          return jsonResponse(200, { items: [liveVideoItem('vid-not-embeddable', { embeddable: false })] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].status, 'live');
      assert.equal(entries[0].embeddable, false);
    } finally {
      cleanup();
    }
  });
});

// ── LiveStatusService — quota enforcement ─────────────────────────────────────

describe('LiveStatusService — quota enforcement', () => {
  it('skips discovery and sets UNKNOWN when daily budget is exhausted', async () => {
    const { store: qs, cleanup } = createTestQuotaStore({ dailyBudget: 0 });
    try {
      let searchCalled = false;
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            searchCalled = true;
          }
          return jsonResponse(200, { items: [] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      assert.equal(searchCalled, false, 'search.list must not be called when budget is 0');
      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].status, 'unknown');
    } finally {
      cleanup();
    }
  });

  it('attempts replacement discovery when a broadcast ends', async () => {
    const { store: qs, cleanup } = createTestQuotaStore({ dailyBudget: 10 });
    let searchCallCount = 0;
    let verifyCallCount = 0;
    let mode = 'live'; // 'live' | 'ended'

    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            searchCallCount++;
            if (mode === 'ended') {
              // replacement search finds a new broadcast
              return jsonResponse(200, { items: [{ id: { videoId: 'vid-replacement' } }] });
            }
            return jsonResponse(200, { items: [{ id: { videoId: 'vid-original' } }] });
          }
          verifyCallCount++;
          const ids = (url.searchParams.get('id') ?? '').split(',');
          if (ids.includes('vid-original') && mode === 'ended') {
            return jsonResponse(200, { items: [] }); // ended
          }
          if (ids.includes('vid-replacement')) {
            return jsonResponse(200, { items: [liveVideoItem('vid-replacement')] });
          }
          return jsonResponse(200, { items: [liveVideoItem('vid-original')] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);

      // Initial discovery → live with vid-original
      await triggerDiscovery(service);
      const after1st = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(after1st[0].status, 'live');
      assert.equal(after1st[0].liveVideoId, 'vid-original');

      // Broadcast ends → status check should attempt replacement
      mode = 'ended';
      await triggerStatusCheck(service);
      const after2nd = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(after2nd[0].status, 'live');
      assert.equal(after2nd[0].liveVideoId, 'vid-replacement');
    } finally {
      cleanup();
    }
  });

  it('sets OFFLINE (not UNKNOWN) when replacement search finds nothing', async () => {
    const { store: qs, cleanup } = createTestQuotaStore({ dailyBudget: 10 });
    let mode = 'live';

    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            if (mode === 'ended') {
              return jsonResponse(200, { items: [] }); // no replacement
            }
            return jsonResponse(200, { items: [{ id: { videoId: 'vid-original' } }] });
          }
          if (mode === 'ended') {
            return jsonResponse(200, { items: [] }); // original ended
          }
          return jsonResponse(200, { items: [liveVideoItem('vid-original')] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      mode = 'ended';
      await triggerStatusCheck(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(entries[0].status, 'offline');
      assert.equal(entries[0].liveVideoId, null);
    } finally {
      cleanup();
    }
  });
});

// ── LiveStatusService — stale detection ───────────────────────────────────────

describe('LiveStatusService — stale detection', () => {
  it('flags isStale:false immediately after a successful check', async () => {
    let clock = Date.now();
    const { store: qs, cleanup } = createTestQuotaStore({ now: () => clock });
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, { items: [{ id: { videoId: 'vid1' } }] });
          }
          return jsonResponse(200, { items: [liveVideoItem('vid1')] });
        },
      });

      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]],
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 0,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
        now: () => clock,
      });

      service.registerChannelId('nasa', NASA_UC);
      await triggerDiscovery(service);

      const freshEntry = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(freshEntry[0].isStale, false);

      // Advance clock beyond stale threshold (180s + 1ms)
      clock += 180_001;
      const staleEntry = service.getAll(new Map([['nasa', NASA_UC]]));
      assert.equal(staleEntry[0].isStale, true);
    } finally {
      cleanup();
    }
  });

  it('reports isStale:true for a channel that has never been checked', () => {
    const { store: qs, cleanup } = createTestQuotaStore();
    try {
      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async () => jsonResponse(200, { items: [] }),
      });

      const service = createLiveStatusService({
        channels: SAMPLE_CHANNELS,
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 999 * 60 * 60 * 1000,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
      });

      const entries = service.getAll(new Map());
      for (const e of entries) {
        assert.equal(e.isStale, true);
        assert.equal(e.status, 'unknown');
        assert.equal(e.liveVideoId, null);
      }
    } finally {
      cleanup();
    }
  });
});

// ── GET /api/channels — extended fields ───────────────────────────────────────

describe('GET /api/channels — extended live status fields', () => {
  it('returns all extended fields when a channel is live', async () => {
    const { app, liveStatusService } = createTestAppWithLive({
      channels: SAMPLE_CHANNELS,
      metaFetchImpl,
      liveFetchImpl: async (input) => {
        const url = new URL(input);
        if (url.pathname.endsWith('/search')) {
          return jsonResponse(200, {
            items: [{ id: { videoId: 'live-vid-1' } }],
          });
        }
        return jsonResponse(200, {
          items: [liveVideoItem('live-vid-1', {
            title: 'NASA Live Stream',
            concurrentViewers: '99000',
            embeddable: true,
          })],
        });
      },
    });

    // Register IDs and trigger discovery before the HTTP request
    liveStatusService.registerChannelId('nasa', NASA_UC);
    liveStatusService.registerChannelId('sky-news', SKY_UC);
    await triggerDiscovery(liveStatusService);

    const server = await listen(app);
    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.ok, true);

      const nasa = body.data.channels.find((ch) => ch.id === 'nasa');
      assert.equal(nasa.status, 'live');
      assert.equal(nasa.liveVideoId, 'live-vid-1');
      assert.equal(nasa.liveTitle, 'NASA Live Stream');
      assert.equal(nasa.concurrentViewers, 99000);
      assert.equal(nasa.embeddable, true);
      assert.equal(typeof nasa.actualStartTime, 'string');
      assert.equal(typeof nasa.lastDiscoveryAt, 'string');
      assert.equal(typeof nasa.lastStatusCheckAt, 'string');
      assert.equal(typeof nasa.updatedAt, 'string');
      assert.equal(nasa.isStale, false);
      // Metadata fields still present
      assert.equal(nasa.youtubeHandle, '@NASA');
      assert.equal(typeof nasa.name, 'string');
      // No credentials in response
      assert.equal(JSON.stringify(body).includes('test-key'), false);
      assert.equal(JSON.stringify(body).includes('key='), false);
    } finally {
      await server.close();
    }
  });

  it('returns status:offline and null live fields when no broadcast is found', async () => {
    const { app, liveStatusService } = createTestAppWithLive({
      channels: [SAMPLE_CHANNELS[0]],
      metaFetchImpl,
      liveFetchImpl: async (input) => {
        const url = new URL(input);
        if (url.pathname.endsWith('/search')) {
          return jsonResponse(200, { items: [] });
        }
        return jsonResponse(200, { items: [] });
      },
    });

    liveStatusService.registerChannelId('nasa', NASA_UC);
    await triggerDiscovery(liveStatusService);

    const server = await listen(app);
    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();
      const nasa = body.data.channels[0];

      assert.equal(nasa.status, 'offline');
      assert.equal(nasa.liveVideoId, null);
      assert.equal(nasa.liveTitle, null);
      assert.equal(nasa.liveThumbnailUrl, null);
      assert.equal(nasa.concurrentViewers, null);
      assert.equal(nasa.embeddable, null);
    } finally {
      await server.close();
    }
  });

  it('returns status:unknown and null live fields before any discovery runs', async () => {
    const { app } = createTestAppWithLive({
      channels: SAMPLE_CHANNELS,
      metaFetchImpl,
      liveFetchImpl: async () => jsonResponse(200, { items: [] }),
    });

    const server = await listen(app);
    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();

      for (const ch of body.data.channels) {
        assert.equal(ch.status, 'unknown');
        assert.equal(ch.liveVideoId, null);
        assert.equal(ch.isStale, true);
      }
    } finally {
      await server.close();
    }
  });

  it('preserves the existing cache envelope alongside live fields', async () => {
    const { app } = createTestAppWithLive({
      channels: SAMPLE_CHANNELS,
      metaFetchImpl,
      liveFetchImpl: async () => jsonResponse(200, { items: [] }),
    });

    const server = await listen(app);
    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();

      assert.equal(typeof body.data.cache.fresh, 'boolean');
      assert.equal(typeof body.data.cache.stale, 'boolean');
      assert.equal(typeof body.data.cache.cachedAt, 'string');
      assert.equal(typeof body.data.cache.expiresAt, 'string');
      assert.equal(typeof body.data.cache.ttlSeconds, 'number');
    } finally {
      await server.close();
    }
  });
});

// ── LiveStatusService — restart behaviour ─────────────────────────────────────

describe('LiveStatusService — restart behaviour', () => {
  it('skips interval check for channels with no in-memory state on restart', async () => {
    // Simulate a server restart: quota-state has a recent timestamp (5 minutes
    // ago) for 'nasa', but liveState is empty (fresh process). Discovery MUST
    // still run because there is no in-memory status yet.
    let clock = Date.now();

    // Create a quota store whose persisted timestamp is 5 minutes in the past.
    const { store: qs, cleanup } = createTestQuotaStore({ now: () => clock, dailyBudget: 80 });
    try {
      // Record a "previous session" discovery 5 minutes ago.
      clock -= 5 * 60 * 1000;
      qs.recordDiscovery('nasa');
      clock += 5 * 60 * 1000; // restore to "now"

      const liveYoutube = createYouTubeService({
        apiKey: 'test-key',
        timeoutMs: 1000,
        logger: silentLogger,
        fetchImpl: async (input) => {
          const url = new URL(input);
          if (url.pathname.endsWith('/search')) {
            return jsonResponse(200, { items: [{ id: { videoId: 'vid-restart' } }] });
          }
          return jsonResponse(200, { items: [liveVideoItem('vid-restart')] });
        },
      });

      // 2-hour interval — the 5-minute-old timestamp would normally block discovery.
      const service = createLiveStatusService({
        channels: [SAMPLE_CHANNELS[0]], // nasa only
        youtube: liveYoutube,
        quotaStore: qs,
        liveDiscoveryIntervalMs: 7_200_000,
        liveStatusCheckIntervalMs: 999 * 60 * 60 * 1000,
        staleAfterMs: 180_000,
        youtubeConfigured: true,
        logger: silentLogger,
        now: () => clock,
      });

      // registerChannelId simulates what server.js does after catalog pre-warm.
      service.registerChannelId('nasa', NASA_UC);

      // Run one discovery pass — must NOT be skipped despite recent quota timestamp.
      await triggerDiscovery(service);

      const entries = service.getAll(new Map([['nasa', NASA_UC]]));
      const nasa = entries.find((e) => e.id === 'nasa');

      // Channel must have resolved to live or offline, never stuck at unknown.
      assert.notEqual(nasa.status, 'unknown', 'channel should not be unknown after restart discovery');
      assert.equal(nasa.status, 'live');
      assert.equal(nasa.liveVideoId, 'vid-restart');
      assert.equal(nasa.isStale, false);
    } finally {
      cleanup();
    }
  });
});

// ── Helpers used to trigger internal service methods in tests ─────────────────
// The service's runDiscoveryPass and runStatusCheckPass are async private
// functions. We access them by calling the returned object's methods; since
// they are not exposed publicly, we trigger them by temporarily setting the
// discovery interval to 0 and calling start() with a one-shot mechanism.
// A cleaner approach used here: expose them on the returned object under a
// test-only key so the production interface is unchanged.

/**
 * Trigger one discovery pass on a live-status service by directly invoking
 * the internal async function that is accessible through the closure.
 *
 * @param {any} service
 */
async function triggerDiscovery(service) {
  // The live-status service exposes internal passes via start(), which fires
  // them asynchronously. For test control we need synchronous invocation.
  // We rely on the fact that createLiveStatusService closes over its internal
  // async functions — we reach them through a test backdoor property added
  // below. If not present, we fall back to polling getAll until settled.
  if (typeof service._runDiscoveryPass === 'function') {
    await service._runDiscoveryPass();
  } else {
    // Fallback: nothing to trigger — the service will stay in its current state.
  }
}

async function triggerStatusCheck(service) {
  if (typeof service._runStatusCheckPass === 'function') {
    await service._runStatusCheckPass();
  }
}

it('retries a failed startup search after cooldown even with an older persisted discovery', async () => {
  let clock = Date.now();
  const { store, cleanup } = createTestQuotaStore({ now: () => clock, dailyBudget: 8 });
  try {
    store.recordDiscovery('nasa');
    let attempts = 0;
    const service = createLiveStatusService({
      channels: [SAMPLE_CHANNELS[0]],
      youtube: {
        async searchLiveVideos() {
          if (++attempts === 1) throw new AppError('TIMEOUT', 'Synthetic timeout');
          return [];
        },
      },
      quotaStore: store,
      liveDiscoveryIntervalMs: 7_200_000,
      liveStatusCheckIntervalMs: 60_000,
      staleAfterMs: 180_000,
      youtubeConfigured: true,
      logger: silentLogger,
      now: () => clock,
    });
    service.registerChannelId('nasa', NASA_UC);
    await triggerDiscovery(service);
    assert.equal(service.getAll(new Map())[0].status, 'unknown');
    await triggerDiscovery(service);
    assert.equal(attempts, 1);
    clock += 900_000;
    await triggerDiscovery(service);
    assert.equal(attempts, 2);
    clock += 180_001;
    assert.equal(service.getAll(new Map())[0].status, 'offline');
    assert.equal(service.getAll(new Map())[0].isStale, false);
    clock += 7_200_000;
    assert.equal(service.getAll(new Map())[0].isStale, true);
  } finally {
    cleanup();
  }
});
it('rechecks a verified video after restart with zero search budget', async () => {
  const { store, filePath, cleanup } = createTestQuotaStore({ dailyBudget: 0 });
  const videoId = 'fixture1234';
  let owner = NASA_UC;
  let searches = 0;
  const config = {
    youtube: {
      async searchLiveVideos() { searches++; return []; },
      async getVideoDetails(ids) {
        assert.deepEqual(ids, [videoId]);
        return [{ videoId, youtubeChannelId: owner, title: 'Verified fixture', concurrentViewers: 4 }];
      },
    },
    liveDiscoveryIntervalMs: 7_200_000,
    liveStatusCheckIntervalMs: 60_000,
    staleAfterMs: 180_000,
    youtubeConfigured: true,
    logger: silentLogger,
  };
  try {
    store.rememberVerifiedVideo('nasa', NASA_UC, videoId);
    const service = createLiveStatusService({
      ...config,
      channels: [SAMPLE_CHANNELS[0]],
      quotaStore: store,
    });
    service.registerChannelId('nasa', NASA_UC);
    assert.equal(service.getAll(new Map())[0].status, 'unknown');
    await service._runStatusCheckPass();
    assert.equal(service.getAll(new Map())[0].concurrentViewers, 4);

    const reopenedStore = createQuotaStore({ filePath, dailyBudget: 0, logger: silentLogger });
    const reopenedService = createLiveStatusService({
      ...config, channels: [SAMPLE_CHANNELS[0]], quotaStore: reopenedStore,
    });
    reopenedService.registerChannelId('nasa', NASA_UC);
    assert.equal(reopenedService.getAll(new Map())[0].status, 'unknown');
    await reopenedService._runStatusCheckPass();
    assert.equal(reopenedService.getAll(new Map())[0].status, 'live');

    owner = SKY_UC;
    await reopenedService._runStatusCheckPass();
    assert.equal(reopenedService.getAll(new Map())[0].status, 'unknown');
    assert.equal(reopenedStore.getVerifiedVideo('nasa', NASA_UC), null);
    assert.equal(searches, 0);
  } finally {
    cleanup();
  }
});