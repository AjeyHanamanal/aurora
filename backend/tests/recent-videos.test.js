import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createCache } from '../src/services/cache.service.js';
import { createChannelCatalog } from '../src/services/channel-catalog.service.js';
import { createRecentVideos } from '../src/services/recent-videos.service.js';
import { createYouTubeService } from '../src/services/youtube.service.js';
import { createApp } from '../src/app.js';
import { listen, silentLogger, createTestQuotaStore } from './support.js';

const channel = { id: 'vistara-news-live', youtubeChannelId: 'UCcko36LSLlEQRvncSela3NA',
  expectedYouTubeChannelId: 'UCcko36LSLlEQRvncSela3NA', youtubeHandle: '@vistaranewzlive',
  uploadsPlaylistId: 'UUcko36LSLlEQRvncSela3NA' };
const when = '2026-12-05T07:00:00Z';
const video = (n, overrides = {}) => ({
  id: 'fixture00' + String(n).padStart(2, '0'),
  snippet: { title: 'ಕನ್ನಡ ' + n, publishedAt: when, channelId: channel.youtubeChannelId },
  status: { privacyStatus: 'public', embeddable: true, uploadStatus: 'processed' },
  contentDetails: { duration: 'PT15M' },
  ...overrides,
});

test('maps real metadata and uses forHandle before requesting extended channel fields', async () => {
  const calls = [];
  const client = createYouTubeService({ apiKey: 'fixture', timeoutMs: 1000, logger: silentLogger,
    fetchImpl: async (url) => {
      calls.push(new URL(url));
      return Response.json({ items: [{
        id: channel.youtubeChannelId,
        snippet: { title: 'Vistara News Live', description: 'ಕನ್ನಡ ಸುದ್ದಿ', thumbnails: { high: { url: 'https://example.com/official.jpg' } } },
        contentDetails: { relatedPlaylists: { uploads: channel.uploadsPlaylistId } },
        statistics: { subscriberCount: '1000', hiddenSubscriberCount: true },
      }] });
    },
  });
  const catalog = createChannelCatalog({ channels: [channel], youtube: client, cache: createCache(),
    ttlSeconds: 3600, youtubeConfigured: true });
  const [first, second] = await Promise.all([catalog.getChannels(), catalog.getChannels()]);
  assert.equal(calls[0].searchParams.get('forHandle'), 'vistaranewzlive');
  assert.equal(calls[1].searchParams.get('part'), 'id,snippet,statistics,contentDetails');
  assert.equal(calls.length, 2);
  assert.equal(first.channels[0].thumbnailUrl, 'https://example.com/official.jpg');
  assert.equal(first.channels[0].description, 'ಕನ್ನಡ ಸುದ್ದಿ');
  assert.equal(first.channels[0].name, 'Vistara News Live');
  assert.equal(first.channels[0].uploadsPlaylistId, channel.uploadsPlaylistId);
  assert.equal(first.channels[0].subscriberCount, null);
  assert.deepEqual(first, second);
});

test('batches playlist IDs and retains only owned, public, eligible and unique videos', async () => {
  const ended = video(1, { liveStreamingDetails: { actualStartTime: when, actualEndTime: '2026-12-05T08:00:00Z' } });
  const live = video(2, { liveStreamingDetails: { actualStartTime: when } });
  const wrongOwner = video(3, { snippet: { title: 'Other', publishedAt: when, channelId: 'other' } });
  const disabled = video(4, { status: { privacyStatus: 'public', embeddable: false } });
  const upcoming = video(5, { snippet: { title: 'Future', publishedAt: when, channelId: channel.youtubeChannelId, liveBroadcastContent: 'upcoming' } });
  const privateVideo = video(6, { status: { privacyStatus: 'private', embeddable: true } });
  const regular = video(7);
  const rows = [ended, live, wrongOwner, disabled, upcoming, privateVideo, regular, regular];
  const requested = [];
  const client = createYouTubeService({ apiKey: 'fixture', timeoutMs: 1000, logger: silentLogger,
    fetchImpl: async (url) => {
      requested.push(new URL(url));
      return Response.json({ items: url.pathname.endsWith('/playlistItems')
        ? rows.map((row) => ({ contentDetails: { videoId: row.id } })) : rows });
    },
  });
  const result = await client.getUploadsSnapshot(channel.uploadsPlaylistId, channel.youtubeChannelId);
  assert.equal(requested.length, 2);
  assert.equal(requested[1].searchParams.get('id').split(',').length, 7);
  assert.deepEqual(result.liveCandidateIds, [live.id]);
  assert.deepEqual(result.videos.map(({ kind }) => kind), ['completed', 'upload']);
  assert.equal(result.videos[0].title, 'ಕನ್ನಡ 1');
});

test('cache updates, preserves stale records after failure and limits archive searches using the live search budget', async () => {
  let now = Date.parse(when);
  const { store, cleanup } = createTestQuotaStore({ dailyBudget: 14, now: () => now });
  let reads = 0;
  let archives = 0;
  let fail = false;
  const recent = createRecentVideos({ cache: createCache({ now: () => now }), quotaStore: store, now: () => now,
    youtube: {
      async getUploadsSnapshot() {
        reads++;
        if (fail) throw new Error('fixture outage');
        return { videos: [], liveCandidateIds: [] };
      },
      async searchCompletedVideos() { archives++; return [video(1).id]; },
      async getRecordedVideos() { return [{ videoId: video(1).id, title: 'Archived', kind: 'completed', publishedAt: when }]; },
    },
  });
  try {
    await Promise.all([recent.get(channel), recent.get(channel)]);
    assert.equal(reads, 1);
    assert.deepEqual((await recent.get(channel)).videos, []);
    await recent.refreshArchive(channel);
    await recent.refreshArchive(channel);
    assert.equal(archives, 1);
    assert.equal(store.usedSearches(), 1);
    assert.equal((await recent.get(channel)).videos[0].kind, 'completed');

    now += 301_000;
    fail = true;
    const result = await recent.get(channel);
    assert.equal(result.stale, true);
    assert.equal(result.videos.length, 1);
    await recent.get(channel);
    assert.equal(reads, 2);
  } finally {
    cleanup();
  }
});

test('rejects unknown channel IDs before catalog calls and returns the scoped player contract', async () => {
  let calls = 0;
  const app = createApp({ env: { nodeEnv: 'test', youtubeConfigured: true }, channels: [channel],
    catalog: { async getChannels() { calls++; return { channels: [channel], cache: {} }; } },
    recent: { async get() { return { videos: [], updatedAt: when, stale: false }; } },
    logger: silentLogger,
  });
  const server = await listen(app);
  try {
    const invalid = await fetch(server.baseUrl + '/api/channels/invalid/videos');
    assert.equal(invalid.status, 404);
    assert.equal(calls, 0);
    const response = await fetch(server.baseUrl + '/api/channels/vistara-news-live/videos');
    assert.equal(response.status, 200);
    const json = await response.json();
    assert.equal(json.data.channel.youtubeChannelId, channel.youtubeChannelId);
    assert.deepEqual(json.data.videos, []);
  } finally {
    await server.close();
  }
});

test('keeps shared daily search accounting independent of the general YouTube request cap', () => {
  const { store, cleanup } = createTestQuotaStore({ dailyBudget: 1, dailyDataBudget: 1 });
  try {
    assert.equal(store.tryConsumeSearch(), true);
    assert.equal(store.tryConsumeSearch(), false);
    assert.equal(store.tryConsumeData(), true);
    assert.equal(store.tryConsumeData(), false);
  } finally {
    cleanup();
  }
});

test('production CORS allows only configured web origins', async () => {
  const app = createApp({
    env: { nodeEnv: 'production', youtubeConfigured: true, webOrigins: ['https://example.com'] },
    catalog: { async getChannels() { return { channels: [], cache: {} }; } },
    logger: silentLogger,
  });
  const server = await listen(app);
  try {
    const url = server.baseUrl + '/api/channels';
    const approved = await fetch(url, { headers: { Origin: 'https://example.com' } });
    const blocked = await fetch(url, { headers: { Origin: 'https://other.example' } });
    assert.equal(approved.headers.get('Access-Control-Allow-Origin'), 'https://example.com');
    assert.equal(blocked.headers.get('Access-Control-Allow-Origin'), null);
  } finally {
    await server.close();
  }
});
test('malformed successful YouTube lists fail instead of reporting an empty feed', async () => {
  for (const payload of [{}, { items: null }, { items: [null] }, { items: [{}] }]) {
    const client = createYouTubeService({
      apiKey: 'fixture', timeoutMs: 1000, logger: silentLogger,
      fetchImpl: async () => Response.json(payload),
    });
    await assert.rejects(client.searchLiveVideos(channel.youtubeChannelId),
      { code: 'INVALID_UPSTREAM', statusCode: 502 });
  }
});

test('invalid and oversized JSON receive sanitized client errors', async () => {
  const app = createApp({
    env: { nodeEnv: 'test', youtubeConfigured: true },
    catalog: { async getChannels() { return { channels: [], cache: {} }; } },
    logger: silentLogger,
  });
  const server = await listen(app);
  try {
    const url = server.baseUrl + '/api/channels';
    for (const [body, status, code] of [
      ['{"secret":', 400, 'INVALID_JSON'],
      [JSON.stringify('x'.repeat(33_000)), 413, 'PAYLOAD_TOO_LARGE'],
    ]) {
      const result = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      assert.equal(result.status, status);
      assert.equal((await result.json()).error.code, code);
    }
  } finally {
    await server.close();
  }
});

test('returns the ten newest eligible uploads in descending order', async () => {
  const rows = Array.from({ length: 12 }, (_, index) => {
    const row = video(index + 1);
    row.snippet.publishedAt = new Date(Date.parse(when) + index * 60_000).toISOString();
    return row;
  });
  const client = createYouTubeService({
    apiKey: 'fixture', timeoutMs: 1000, logger: silentLogger,
    fetchImpl: async (url) => Response.json({ items: new URL(url).pathname.endsWith('/playlistItems')
      ? rows.map((row) => ({ contentDetails: { videoId: row.id } })) : rows }),
  });
  const recent = createRecentVideos({ youtube: client, cache: createCache() });
  const result = await recent.get(channel);
  assert.deepEqual(result.videos.map((item) => item.videoId), rows.slice(2).reverse().map((row) => row.id));
});
