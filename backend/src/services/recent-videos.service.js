import { AppError } from '../utils/errors.js';

const LATEST_VIDEO_LIMIT = 10;
const UPLOAD_TTL_SECONDS = 300;
const ARCHIVE_TTL_SECONDS = 86_400;

export function createRecentVideos({ youtube, cache, quotaStore, onLiveCandidates = () => {}, now = Date.now }) {
  const failures = new Map();

  function snapshot(channel, uploads, updatedAt, stale = false) {
    const archived = cache.read(`archive:${channel.youtubeChannelId}`);
    const unique = new Map([...(archived?.value ?? []), ...uploads].map((video) => [video.videoId, video]));
    const videos = [...unique.values()]
      .filter((video) => video.videoId !== channel.liveVideoId)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, LATEST_VIDEO_LIMIT);
    const usedArchive = videos.some((video) => !uploads.includes(video));
    return {
      videos,
      updatedAt: usedArchive && archived && (!updatedAt || archived.cachedAt > updatedAt) ? archived.cachedAt : updatedAt,
      stale: stale || (usedArchive && archived?.stale === true),
    };
  }

  async function get(channel) {
    if (!channel.youtubeChannelId || !channel.uploadsPlaylistId) {
      return snapshot(channel, [], null);
    }
    const key = `uploads:${channel.youtubeChannelId}`;
    const cached = cache.read(key);
    if (cached?.fresh) return snapshot(channel, cached.value, cached.cachedAt);

    try {
      const entry = await cache.coalesce(key, async () => {
        const failure = failures.get(key);
        if (failure && now() < failure.retryAt) throw failure.error;
        try {
          const { videos, liveCandidateIds } = await youtube.getUploadsSnapshot(channel.uploadsPlaylistId, channel.youtubeChannelId);
          onLiveCandidates(channel.id, channel.youtubeChannelId, liveCandidateIds);
          const entry = cache.write(key, videos, UPLOAD_TTL_SECONDS);
          failures.delete(key);
          return entry;
        } catch (error) {
          failures.set(key, { error, retryAt: now() + 60_000 });
          throw error;
        }
      });
      return snapshot(channel, entry.value, entry.cachedAt);
    } catch (error) {
      const fallback = snapshot(channel, cached?.value ?? [], cached?.cachedAt ?? null, true);
      if (!cached && !fallback.videos.length) throw error;
      return fallback;
    }
  }

  async function refreshArchive(channel) {
    if (!channel.youtubeChannelId) return;
    await get(channel);
    const uploads = cache.read(`uploads:${channel.youtubeChannelId}`);
    if (!uploads?.fresh || uploads.value.length >= LATEST_VIDEO_LIMIT) return;
    const key = `archive:${channel.youtubeChannelId}`;
    if (cache.read(key)?.fresh) return;
    await cache.coalesce(key, async () => {
      if (quotaStore.msSinceLastDiscovery(key) < ARCHIVE_TTL_SECONDS * 1000 ||
          quotaStore.remainingSearches() <= 12 || !quotaStore.tryConsumeSearch()) return;
      quotaStore.recordDiscovery(key);
      try {
        const ids = await youtube.searchCompletedVideos(channel.youtubeChannelId);
        const videos = await youtube.getRecordedVideos(ids, channel.youtubeChannelId);
        cache.write(key, videos.filter((video) => video.kind === 'completed'), ARCHIVE_TTL_SECONDS);
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
      }
    });
  }

  return { get, refreshArchive };
}
