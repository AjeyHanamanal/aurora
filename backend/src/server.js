import path from 'node:path';
import { fileURLToPath } from 'node:url';

import dotenv from 'dotenv';

import { createApp } from './app.js';
import { loadChannelConfig } from './config/channels.js';
import { loadEnv } from './config/env.js';
import { createCache } from './services/cache.service.js';
import { createChannelCatalog } from './services/channel-catalog.service.js';
import { createLiveStatusService } from './services/live-status.service.js';
import { createRecentVideos } from './services/recent-videos.service.js';
import { createQuotaStore } from './services/quota-store.js';
import { createYouTubeService } from './services/youtube.service.js';
import { logger } from './utils/logger.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendRoot, '.env') });

const env = loadEnv();
const channels = loadChannelConfig();
const cache = createCache();
const quotaStore = createQuotaStore({
  filePath: path.join(backendRoot, '.quota-state.json'),
  dailyBudget: env.youtubeDailySearchBudget,
  logger,
});
const youtube = createYouTubeService({
  tryConsumeData: quotaStore.tryConsumeData,
  apiKey: env.youtubeApiKey,
  timeoutMs: env.youtubeRequestTimeoutMs,
  logger,
});
const catalog = createChannelCatalog({
  channels,
  youtube,
  cache,
  ttlSeconds: env.channelMetadataCacheTtlSeconds,
  youtubeConfigured: env.youtubeConfigured,
});

const liveStatusService = createLiveStatusService({
  channels,
  youtube,
  quotaStore,
  liveDiscoveryIntervalMs: env.liveDiscoveryIntervalSeconds * 1000,
  liveStatusCheckIntervalMs: env.liveStatusCheckIntervalSeconds * 1000,
  staleAfterMs: env.liveStatusStaleAfterSeconds * 1000,
  youtubeConfigured: env.youtubeConfigured,
  logger,
});

const recent = createRecentVideos({
  youtube, cache, quotaStore, onLiveCandidates: liveStatusService.offerCandidates,
});

// If YouTube is configured, pre-warm the catalog so channel IDs are
// available to the live-status scheduler before the first HTTP request.
if (env.youtubeConfigured) {
  catalog.getChannels().then(async (data) => {
    for (const ch of data.channels) {
      if (typeof ch.youtubeChannelId === 'string' && ch.youtubeChannelId.length > 0) {
        liveStatusService.registerChannelId(ch.id, ch.youtubeChannelId);
      }
    }
    // Reuse public uploads as live candidates before spending search quota.
    await Promise.allSettled(data.channels.map((channel) => recent.get(channel)));
    liveStatusService.start();
  }).catch((error) => {
    logger.error('Catalog pre-warm failed; live status scheduler will start without channel IDs', {
      message: error instanceof Error ? error.message : String(error),
    });
    liveStatusService.start();
  });
} else {
  logger.info('YouTube not configured; live status scheduler not started');
}
let warmingArchives = false;
async function warmArchives() {
  if (warmingArchives) return;
  warmingArchives = true;
  try {
    const { channels: metadata } = await catalog.getChannels();
    for (const channel of metadata) await recent.refreshArchive(channel).catch(() => {});
  } catch {
    // Catalog failure cooldown controls the next attempt.
  } finally {
    warmingArchives = false;
  }
}
const archiveTimer = env.youtubeConfigured ? setInterval(() => void warmArchives(), 300_000) : null;

const app = createApp({ env, catalog, liveStatusService, recent, channels, logger });
const server = app.listen(env.port, () => {
  logger.info('Aurora Stream API listening', {
    port: env.port,
    nodeEnv: env.nodeEnv,
    youtubeConfigured: env.youtubeConfigured,
    dailySearchBudget: env.youtubeDailySearchBudget,
    discoveryIntervalSeconds: env.liveDiscoveryIntervalSeconds,
    statusCheckIntervalSeconds: env.liveStatusCheckIntervalSeconds,
  });
});

server.requestTimeout = env.youtubeRequestTimeoutMs * 3;

function shutdown() {
  clearInterval(archiveTimer);
  liveStatusService.stop();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
