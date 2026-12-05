import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { createTestApp, listen, silentLogger } from './support.js';

describe('GET /api/health', () => {
  it('reports health without a YouTube API key and never returns the key', async () => {
    const app = createApp({
      env: { nodeEnv: 'test', youtubeConfigured: false },
      catalog: { async getChannels() { throw new Error('unused'); } },
      rateLimitEnabled: false,
      logger: silentLogger,
    });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/health`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.name, 'Aurora Stream API');
      assert.equal(body.status, 'ok');
      assert.equal(body.youtubeConfigured, false);
      assert.equal(typeof body.timestamp, 'string');
      assert.equal(JSON.stringify(body).includes('secret-key'), false);
    } finally {
      await server.close();
    }
  });

  it('reports credentials as configured without revealing the key', async () => {
    const app = createTestApp({
      channels: [],
      apiKey: 'secret-key',
      fetchImpl: async () => {
        throw new Error('YouTube must not be called');
      },
    });
    const server = await listen(app);

    try {
      const response = await fetch(`${server.baseUrl}/api/health`);
      const body = await response.json();
      assert.equal(body.youtubeConfigured, true);
      assert.equal(JSON.stringify(body).includes('secret-key'), false);
    } finally {
      await server.close();
    }
  });
});

describe('environment validation', () => {
  it('allows an empty YouTube API key', () => {
    const env = loadEnv({ NODE_ENV: 'test', PORT: '5000' });
    assert.equal(env.youtubeConfigured, false);
    assert.equal(env.youtubeApiKey, '');
    assert.equal(env.port, 5000);
  });

  it('rejects an invalid port', () => {
    assert.throws(() => loadEnv({ PORT: '0', NODE_ENV: 'test' }), /PORT must be between/);
  });
});
