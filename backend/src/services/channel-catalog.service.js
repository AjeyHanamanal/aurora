import { AppError } from '../utils/errors.js';

const CACHE_KEY = 'channel-metadata';

/**
 * Resolve configured handles, then batch profile and statistics refreshes by canonical ID.
 *
 * @param {{
 *   channels: readonly { id: string, displayName: string, youtubeHandle: string, youtubeUrl: string }[],
 *   youtube: {
 *     lookupChannelByHandle: (handle: string) => Promise<{ youtubeChannelId: string }>,
 *     getChannelsByIds: (ids: string[]) => Promise<{ youtubeChannelId: string, name: string | null, description: string | null, thumbnailUrl: string | null }[]>
 *   },
 *   cache: {
 *     read: (key: string) => { value: any, fresh: boolean, stale: boolean, cachedAt: string, expiresAt: string } | null,
 *     write: (key: string, value: unknown, ttlSeconds: number) => { cachedAt: string, expiresAt: string },
 *     coalesce: <T>(key: string, factory: () => Promise<T>) => Promise<T>
 *   },
 *   ttlSeconds: number,
 *   youtubeConfigured: boolean
 * }} options
 */
export function createChannelCatalog(options) {
  const { channels, youtube, cache, ttlSeconds, youtubeConfigured } = options;

  let failure;
  let retryAfter = 0;

  async function getChannels() {
    if (!youtubeConfigured) {
      throw new AppError('CONFIGURATION', 'YouTube API key is not configured.', {
        statusCode: 503,
        retryable: false,
      });
    }

    const cached = cache.read(CACHE_KEY);
    if (cached?.fresh) {
      return toResponse(cached.value, {
        fresh: true,
        stale: false,
        cachedAt: cached.cachedAt,
        expiresAt: cached.expiresAt,
        staleReason: null,
      });
    }

    try {
      const { value, stored } = await cache.coalesce(CACHE_KEY, async () => {
        if (Date.now() < retryAfter) throw failure;
        try {
          const value = await refresh(cached?.value ?? null);
          return { value, stored: cache.write(CACHE_KEY, value, ttlSeconds) };
        } catch (error) {
          failure = error;
          retryAfter = Date.now() + 60_000;
          throw error;
        }
      });
      return toResponse(value, {
        fresh: true,
        stale: false,
        cachedAt: stored.cachedAt,
        expiresAt: stored.expiresAt,
        staleReason: null,
      });
    } catch (error) {
      if (cached?.value) {
        const code = error instanceof AppError ? error.code : 'UPSTREAM';
        return toResponse(cached.value, {
          fresh: false,
          stale: true,
          cachedAt: cached.cachedAt,
          expiresAt: cached.expiresAt,
          staleReason: code,
        });
      }
      throw error;
    }
  }

  /**
   * @param {{ channels: { id: string, youtubeChannelId: string | null }[] } | null} previous
   */
  async function refresh(previous) {
    const previousIds = new Map((previous?.channels ?? []).map((channel) => [channel.id, channel.youtubeChannelId]));

    const resolved = await Promise.all(
      channels.map(async (channel) => {
        const knownId = previousIds.get(channel.id);
        if (typeof knownId === 'string' && knownId.length > 0) {
          return { channel, youtubeChannelId: knownId, invalid: false };
        }

        try {
          const found = await youtube.lookupChannelByHandle(channel.youtubeHandle);
          const expected = channel.expectedYouTubeChannelId;
          if (expected && found.youtubeChannelId !== expected) {
            return { channel, youtubeChannelId: null, invalid: true };
          }
          return { channel, youtubeChannelId: found.youtubeChannelId, invalid: false };
        } catch (error) {
          if (error instanceof AppError && error.code === 'INVALID_CHANNEL') {
            return { channel, youtubeChannelId: null, invalid: true };
          }
          throw error;
        }
      }),
    );

    const metadata = await youtube.getChannelsByIds(
      resolved.map((entry) => entry.youtubeChannelId).filter((id) => typeof id === 'string'),
    );
    const byId = new Map(metadata.map((item) => [item.youtubeChannelId, item]));
    const updatedAt = new Date().toISOString();

    return {
      channels: resolved.map((entry) => {
        const meta = entry.youtubeChannelId ? byId.get(entry.youtubeChannelId) : undefined;
        return {
          id: entry.channel.id,
          youtubeChannelId: entry.youtubeChannelId,
          youtubeHandle: entry.channel.youtubeHandle,
          name: meta?.name ?? null,
          thumbnailUrl: meta?.thumbnailUrl ?? null,
          description: meta?.description ?? null,
          subscriberCount: meta?.subscriberCount ?? null,
          hiddenSubscriberCount: meta?.hiddenSubscriberCount ?? null,
          uploadsPlaylistId: meta?.uploadsPlaylistId ?? null,
          youtubeUrl: entry.youtubeChannelId ? `https://www.youtube.com/channel/${entry.youtubeChannelId}` : null,
          metadataUpdatedAt: updatedAt,
          status: 'unknown',
          liveVideoId: null,
          updatedAt,
          ...(entry.invalid
            ? {
                resolutionError: {
                  code: 'INVALID_CHANNEL',
                  message: `No YouTube channel found for handle ${entry.channel.youtubeHandle}.`,
                },
              }
            : {}),
        };
      }),
    };
  }

  /**
   * @param {{ channels: unknown[] }} payload
   * @param {{ fresh: boolean, stale: boolean, cachedAt: string, expiresAt: string, staleReason: string | null }} freshness
   */
  function toResponse(payload, freshness) {
    return {
      channels: payload.channels,
      cache: {
        fresh: freshness.fresh,
        stale: freshness.stale,
        cachedAt: freshness.cachedAt,
        expiresAt: freshness.expiresAt,
        ttlSeconds,
        staleReason: freshness.staleReason,
      },
    };
  }

  return { getChannels };
}
