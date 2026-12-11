import { AppError } from '../utils/errors.js';

export function createChannelController(catalog, liveStatusService = null, recent = null, configured = []) {
  const allowed = new Set(configured.map((channel) => channel.id));

  async function getChannelRecords() {
    const { channels, cache } = await catalog.getChannels();
    const ids = new Map();
    for (const channel of channels) {
      if (!channel.youtubeChannelId) continue;
      ids.set(channel.id, channel.youtubeChannelId);
      liveStatusService?.registerChannelId(channel.id, channel.youtubeChannelId);
    }
    const statuses = new Map((liveStatusService?.getAll(ids) ?? []).map((entry) => [entry.id, entry]));
    return {
      cache,
      channels: channels.map((meta) => {
        const live = statuses.get(meta.id);
        return {
          ...meta,
          status: live?.status ?? 'unknown',
          liveVideoId: live?.liveVideoId ?? null,
          liveTitle: live?.liveTitle ?? null,
          liveDescription: live?.liveDescription ?? null,
          liveThumbnailUrl: live?.liveThumbnailUrl ?? null,
          concurrentViewers: live?.concurrentViewers ?? null,
          actualStartTime: live?.actualStartTime ?? null,
          embeddable: live?.embeddable ?? null,
          lastDiscoveryAt: live?.lastDiscoveryAt ?? null,
          lastStatusCheckAt: live?.lastStatusCheckAt ?? null,
          updatedAt: live?.updatedAt ?? meta.updatedAt ?? null,
          isStale: live?.isStale ?? true,
        };
      }),
    };
  }

  async function listChannels(_req, res, next) {
    try {
      const { channels, cache } = await getChannelRecords();
      const combined = recent ? await Promise.all(channels.map(async (channel) => {
        if (channel.status === 'live' && !channel.isStale) return channel;
        try {
          const uploads = await recent.get(channel);
          return { ...channel, latestVideo: uploads.videos[0] ?? null };
        } catch {
          return channel;
        }
      })) : channels;
      res.json({ ok: true, data: { channels: combined, cache } });
    } catch (error) {
      next(error);
    }
  }

  async function listVideos(req, res, next) {
    try {
      if (!allowed.has(req.params.channelId)) {
        throw new AppError('NOT_FOUND', 'This channel is not configured.', { statusCode: 404 });
      }
      const { channels, cache } = await getChannelRecords();
      const channel = channels.find(({ id }) => id === req.params.channelId);
      if (!channel?.youtubeChannelId) {
        throw new AppError('CHANNEL_UNAVAILABLE', 'This channel could not be verified.', { statusCode: 503 });
      }
      let uploads;
      try {
        uploads = await recent.get(channel);
      } catch (error) {
        uploads = { videos: [], updatedAt: null, stale: false, unavailable: true,
          quotaExhausted: error instanceof AppError && error.code === 'QUOTA' };
      }
      res.json({ ok: true, data: { channel, cache, ...uploads } });
    } catch (error) {
      next(error);
    }
  }

  return { listChannels, listVideos };
}
