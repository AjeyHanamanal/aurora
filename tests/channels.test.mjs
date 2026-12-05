import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveApiBaseUrl } from '../src/config/api.ts';
import { ApiError, createApiClient, parseChannels } from '../src/services/api.ts';
import { channelThumbnails, confirmedStatus, countVerifiedLive, liveViewerCount } from '../src/services/channelPresentation.ts';

const channel = {
  id: 'mock-channel',
  youtubeHandle: '@mock',
  status: 'live',
  liveVideoId: 'mock-video',
  isStale: false,
};
const cache = {
  fresh: true,
  stale: false,
  cachedAt: '2026-12-05T12:00:00Z',
  expiresAt: '2026-12-05T13:00:00Z',
  ttlSeconds: 3600,
  staleReason: null,
};
const envelope = (...channels) => ({ ok: true, data: { channels, cache } });
const code = (expected) => (error) => error instanceof ApiError && error.code === expected;

test('validates the channels envelope and rejects malformed data', () => {
  assert.equal(parseChannels(envelope(channel)).channels[0].liveVideoId, 'mock-video');
  assert.throws(() => parseChannels({ ok: true, data: [] }), code('PARSE'));
  assert.throws(() => parseChannels(envelope({ ...channel, embeddable: 'true' })), code('PARSE'));
  assert.throws(() => parseChannels(envelope(channel, channel)), code('PARSE'));
});

test('counts only confirmed live channels and treats unknown or stale status as unavailable', () => {
  const channels = parseChannels(envelope(
    channel,
    { ...channel, id: 'offline', status: 'offline' },
    { ...channel, id: 'unknown', status: 'unknown' },
    { ...channel, id: 'unrecognized', status: 'pending' },
    { ...channel, id: 'stale', isStale: true },
    { ...channel, id: 'unverified', liveVideoId: null },
  )).channels;
  assert.equal(countVerifiedLive(channels), 1);
  assert.deepEqual(channels.map(confirmedStatus), ['live', 'offline', 'unknown', 'unknown', 'unknown', 'unknown']);
});

test('missing viewer counts stay null and an actual zero remains visible', () => {
  const [missing, zero, stale] = parseChannels(envelope(
    channel,
    { ...channel, id: 'zero', concurrentViewers: 0 },
    { ...channel, id: 'stale', concurrentViewers: 91, isStale: true },
  )).channels;
  assert.deepEqual([missing, zero, stale].map(liveViewerCount), [null, 0, null]);
});

test('thumbnail fallback proceeds from live to channel to placeholder', () => {
  const urls = { liveThumbnailUrl: 'https://example.com/live.jpg', thumbnailUrl: 'https://example.com/channel.jpg' };
  const [live, stale, none, channelOnly] = parseChannels(envelope(
    { ...channel, ...urls },
    { ...channel, ...urls, id: 'stale', isStale: true },
    { ...channel, id: 'none' },
    { ...channel, id: 'channel-only', thumbnailUrl: urls.thumbnailUrl },
  )).channels;
  assert.deepEqual(channelThumbnails(live), [urls.liveThumbnailUrl, urls.thumbnailUrl]);
  assert.deepEqual(channelThumbnails(stale), [urls.thumbnailUrl]);
  assert.deepEqual(channelThumbnails(none), []);
  assert.deepEqual(channelThumbnails(channelOnly), [urls.thumbnailUrl]);
});

test('coalesces concurrent requests and lets a later retry recover after network failure', async () => {
  let calls = 0;
  const api = createApiClient('https://example.com', async (url) => {
    assert.equal(url, 'https://example.com/api/channels');
    if (++calls === 1) throw new TypeError('sensitive internal network detail');
    return Response.json(envelope(channel));
  });
  const first = api.channels.fetch();
  assert.equal(api.channels.fetch(), first);
  await assert.rejects(first, (error) => code('NETWORK')(error) && /Check your connection/.test(error.message));
  assert.equal((await api.channels.fetch()).channels.length, 1);
  assert.equal(calls, 2);
});

test('times out a stalled response body and cancels a request before retrying', async () => {
  let calls = 0;
  const api = createApiClient('https://example.com', async () => {
    if (++calls < 3) return new Response(new ReadableStream());
    return Response.json(envelope(channel));
  }, 20);
  await assert.rejects(api.channels.fetch(), code('TIMEOUT'));
  const pending = api.channels.fetch();
  await Promise.resolve();
  api.channels.cancel();
  await assert.rejects(pending, code('CANCELLED'));
  assert.equal((await api.channels.fetch()).channels.length, 1);
});

test('validates health and handles backend quota or temporary unavailability', async () => {
  const health = { name: 'Aurora Stream API', status: 'ok', timestamp: cache.cachedAt, youtubeConfigured: false };
  const api = createApiClient('https://example.com', async (url) =>
    url.endsWith('/health') ? Response.json(health) : Response.json({}, { status: 503 }));
  assert.deepEqual(await api.health.fetch(), health);
  await assert.rejects(api.channels.fetch(), (error) =>
    code('HTTP')(error) && /temporarily unavailable/.test(error.message));
});

test('requires HTTPS outside development and rejects missing configuration', async () => {
  assert.equal(resolveApiBaseUrl('http://192.168.1.100:5000/', true), 'http://192.168.1.100:5000');
  assert.equal(resolveApiBaseUrl('http://192.168.1.100:5000', false), null);
  assert.equal(resolveApiBaseUrl('https://example.com/', false), 'https://example.com');
  await assert.rejects(createApiClient(null).channels.fetch(), code('CONFIG'));
});
