import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../src/utils/errors.js';
import { createCache } from '../src/services/cache.service.js';
import { createChannelCatalog } from '../src/services/channel-catalog.service.js';
import { createYouTubeService } from '../src/services/youtube.service.js';
import { createTestApp, listen, paramsWithoutKey, SAMPLE_CHANNELS, silentLogger } from './support.js';

const HANDLES = {
  '@NASA': 'UCNASA',
  '@SkyNews': 'UCSKY',
};

describe('GET /api/channels', () => {
  it('returns resolved metadata, unknown status, and a fresh cache', async () => {
    const youtube = createScriptedYouTube();
    const app = createTestApp({ channels: SAMPLE_CHANNELS, fetchImpl: youtube.fetchImpl });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.data.channels.length, 2);
      assert.deepEqual(
        body.data.channels.map((channel) => channel.id),
        ['nasa', 'sky-news'],
      );
      assert.equal(body.data.channels[0].youtubeChannelId, 'UCNASA');
      assert.equal(body.data.channels[0].youtubeHandle, '@NASA');
      assert.equal(body.data.channels[0].name, 'NASA Official');
      assert.equal(body.data.channels[0].thumbnailUrl, 'https://img.youtube.test/nasa.jpg');
      assert.equal(body.data.channels[0].description, 'Space');
      assert.equal(body.data.channels[0].status, 'unknown');
      assert.equal(body.data.channels[0].liveVideoId, null);
      assert.equal(typeof body.data.channels[0].updatedAt, 'string');
      assert.equal(body.data.cache.fresh, true);
      assert.equal(body.data.cache.stale, false);
      assert.equal(JSON.stringify(body).includes('test-key'), false);
      assert.equal(youtube.calls.some((call) => call.path.endsWith('/search')), false);
      assert.equal(youtube.calls.filter((call) => call.params.forHandle).length, 2);
      assert.equal(youtube.calls.some((call) => call.params.id === 'UCNASA,UCSKY'), true);
    } finally {
      await server.close();
    }
  });

  it('keeps an invalid handle unresolved and does not invent a channel id', async () => {
    const youtube = createScriptedYouTube({ invalidHandles: ['@SkyNews'] });
    const app = createTestApp({ channels: SAMPLE_CHANNELS, fetchImpl: youtube.fetchImpl });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();
      const sky = body.data.channels.find((channel) => channel.id === 'sky-news');

      assert.equal(response.status, 200);
      assert.equal(sky.youtubeChannelId, null);
      assert.equal(sky.name, null);
      assert.equal(sky.thumbnailUrl, null);
      assert.equal(sky.description, null);
      assert.equal(sky.status, 'unknown');
      assert.equal(sky.liveVideoId, null);
      assert.equal(sky.resolutionError.code, 'INVALID_CHANNEL');
      assert.equal(body.data.channels[0].youtubeChannelId, 'UCNASA');
    } finally {
      await server.close();
    }
  });

  it('returns a configuration error when the API key is missing and does not call YouTube', async () => {
    let called = false;
    const app = createTestApp({
      channels: SAMPLE_CHANNELS,
      apiKey: '',
      youtubeConfigured: false,
      fetchImpl: async () => {
        called = true;
        throw new Error('should not be called');
      },
    });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.ok, false);
      assert.equal(body.error.code, 'CONFIGURATION');
      assert.equal(body.error.message.includes('not configured'), true);
      assert.equal(called, false);
      assert.equal(JSON.stringify(body).includes('stack'), false);
    } finally {
      await server.close();
    }
  });

  it('returns a quota error when YouTube quota is exhausted and nothing is cached', async () => {
    const app = createTestApp({
      channels: SAMPLE_CHANNELS,
      fetchImpl: async () => jsonResponse(403, quotaBody()),
    });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.equal(body.error.code, 'QUOTA');
      assert.equal(JSON.stringify(body).includes('key='), false);
    } finally {
      await server.close();
    }
  });

  it('returns a timeout when YouTube does not respond and nothing is cached', async () => {
    const app = createTestApp({
      channels: SAMPLE_CHANNELS,
      fetchImpl: async () => {
        const error = new Error('timed out');
        error.name = 'TimeoutError';
        throw error;
      },
    });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();
      assert.equal(response.status, 504);
      assert.equal(body.error.code, 'TIMEOUT');
    } finally {
      await server.close();
    }
  });

  it('reuses cached metadata instead of calling YouTube again', async () => {
    const youtube = createScriptedYouTube();
    const app = createTestApp({ channels: SAMPLE_CHANNELS, fetchImpl: youtube.fetchImpl });
    const server = await listen(app);

    try {
      await fetch(`${server.baseUrl}/api/channels`);
      const callsAfterFirst = youtube.calls.length;
      const response = await fetch(`${server.baseUrl}/api/channels`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(youtube.calls.length, callsAfterFirst);
      assert.equal(body.data.cache.fresh, true);
      assert.ok(callsAfterFirst > 0);
    } finally {
      await server.close();
    }
  });

  it('serves stale cached metadata when a later YouTube refresh fails', async () => {
    let clock = 1_000_000;
    let mode = 'ok';
    const calls = [];
    const fetchImpl = async (input) => {
      const url = new URL(input);
      calls.push(url.pathname);
      if (mode === 'quota') {
        return jsonResponse(403, quotaBody());
      }
      return scriptedResponse(url);
    };

    const cache = createCache({ now: () => clock });
    const youtube = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      fetchImpl,
      logger: silentLogger,
    });
    const catalog = createChannelCatalog({
      channels: SAMPLE_CHANNELS,
      youtube,
      cache,
      ttlSeconds: 30,
      youtubeConfigured: true,
    });

    const first = await catalog.getChannels();
    assert.equal(first.cache.stale, false);
    assert.equal(first.channels[0].name, 'NASA Official');

    clock += 31_000;
    mode = 'quota';
    const second = await catalog.getChannels();

    assert.equal(second.cache.stale, true);
    assert.equal(second.cache.fresh, false);
    assert.equal(second.cache.staleReason, 'QUOTA');
    assert.equal(second.channels[0].name, 'NASA Official');
    assert.equal(second.channels[0].youtubeChannelId, 'UCNASA');
    assert.equal(second.channels[0].status, 'unknown');
    assert.equal(second.channels[0].liveVideoId, null);
  });

  it('coalesces concurrent refreshes into one YouTube lookup', async () => {
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const fetchImpl = async (input) => {
      calls += 1;
      if (calls === 1) {
        await gate;
      }
      return scriptedResponse(new URL(input));
    };

    const app = createTestApp({ channels: SAMPLE_CHANNELS, fetchImpl });
    const server = await listen(app);

    try {
      const pending = Promise.all([
        fetch(`${server.baseUrl}/api/channels`),
        fetch(`${server.baseUrl}/api/channels`),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 20));
      release();
      const responses = await pending;
      assert.equal(responses[0].status, 200);
      assert.equal(responses[1].status, 200);
      assert.equal(calls, 3);
    } finally {
      await server.close();
    }
  });
});

describe('YouTube service', () => {
  it('batches known channel ids into groups of 50', async () => {
    /** @type {string[]} */
    const batches = [];
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async (input) => {
        const url = new URL(input);
        assert.equal(url.searchParams.get('key'), 'test-key');
        const ids = url.searchParams.get('id') ?? '';
        batches.push(ids);
        const items = ids.split(',').map((id) => ({
          id,
          snippet: { title: id, description: '', thumbnails: { default: { url: `https://img.test/${id}` } } },
        }));
        return jsonResponse(200, { items });
      },
    });

    const ids = Array.from({ length: 51 }, (_, index) => `UC${index}`);
    const results = await service.getChannelsByIds(ids);
    assert.equal(batches.length, 2);
    assert.equal(batches[0].split(',').length, 50);
    assert.equal(batches[1].split(',').length, 1);
    assert.equal(results.length, 51);
    assert.equal(results[0].thumbnailUrl, 'https://img.test/UC0');
  });

  it('throws INVALID_CHANNEL when forHandle returns no item', async () => {
    const service = createYouTubeService({
      apiKey: 'test-key',
      timeoutMs: 1000,
      logger: silentLogger,
      fetchImpl: async () => jsonResponse(200, { items: [] }),
    });

    await assert.rejects(
      () => service.lookupChannelByHandle('@missing'),
      (error) => error instanceof AppError && error.code === 'INVALID_CHANNEL',
    );
  });
});

/**
 * @param {{ invalidHandles?: string[] }} [options]
 */
function createScriptedYouTube(options = {}) {
  const invalid = new Set(options.invalidHandles ?? []);
  /** @type {{ path: string, params: Record<string, string> }[]} */
  const calls = [];

  return {
    calls,
    /**
     * @param {URL | string} input
     */
    async fetchImpl(input) {
      const url = new URL(input);
      calls.push({ path: url.pathname, params: paramsWithoutKey(url) });
      if (invalid.has(`@${url.searchParams.get('forHandle')}`)) {
        return jsonResponse(200, { items: [] });
      }
      return scriptedResponse(url);
    },
  };
}

/**
 * @param {URL} url
 */
function scriptedResponse(url) {
  const handle = url.searchParams.get('forHandle');
  if (handle) {
    const id = HANDLES[`@${handle}`];
    return jsonResponse(200, { items: id ? [{ id }] : [] });
  }

  const ids = (url.searchParams.get('id') ?? '').split(',').filter(Boolean);
  return jsonResponse(200, {
    items: ids.map((id) => ({
      id,
      snippet: {
        title: id === 'UCNASA' ? 'NASA Official' : 'Sky News Official',
        description: id === 'UCNASA' ? 'Space' : 'News',
        thumbnails: { high: { url: id === 'UCNASA' ? 'https://img.youtube.test/nasa.jpg' : 'https://img.youtube.test/sky.jpg' } },
      },
    })),
  });
}

function quotaBody() {
  return {
    error: {
      code: 403,
      message: 'quota',
      errors: [{ reason: 'quotaExceeded', domain: 'youtube.quota' }],
    },
  };
}

/**
 * @param {number} status
 * @param {unknown} body
 */
function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}
