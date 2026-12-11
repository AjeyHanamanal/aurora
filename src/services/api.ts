import { resolveApiBaseUrl } from '../config/api.ts';
import type { ApiChannel, ApiChannelsData, ApiHealth, ChannelDetails, RecordedVideo } from '../types/index.ts';

type ErrorCode = 'CONFIG' | 'TIMEOUT' | 'NETWORK' | 'HTTP' | 'PARSE' | 'CANCELLED';

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly statusCode?: number;

  constructor(code: ErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function invalid(): never {
  throw new ApiError('PARSE', 'The server sent an invalid response. Please try again.');
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function string(value: unknown): string {
  if (typeof value !== 'string') invalid();
  return value;
}

function identity(value: unknown): string {
  const result = string(value);
  if (!result.trim()) invalid();
  return result;
}

function nullableString(value: unknown): string | null {
  return value == null ? null : string(value);
}

function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') invalid();
  return value;
}

function natural(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) invalid();
  return value;
}

function parseVideo(value: unknown): RecordedVideo {
  const video = record(value);
  const videoId = identity(video.videoId);
  if (!/^[\w-]{11}$/.test(videoId) || video.embeddable !== true ||
      (video.kind !== 'completed' && video.kind !== 'upload')) invalid();
  const publishedAt = identity(video.publishedAt);
  if (!Number.isFinite(Date.parse(publishedAt))) invalid();
  return {
    videoId, title: identity(video.title), thumbnailUrl: nullableString(video.thumbnailUrl),
    publishedAt, duration: nullableString(video.duration), embeddable: true, kind: video.kind,
  };
}

export function parseChannelDetails(value: unknown): ChannelDetails {
  const envelope = record(value);
  if (envelope.ok !== true) invalid();
  const data = record(envelope.data);
  if (!Array.isArray(data.videos) || data.videos.length > 10) invalid();
  return {
    channel: parseChannel(data.channel),
    videos: data.videos.map(parseVideo),
    updatedAt: nullableString(data.updatedAt),
    stale: boolean(data.stale),
    unavailable: data.unavailable === true,
    quotaExhausted: data.quotaExhausted === true,
  };
}

function parseChannel(value: unknown): ApiChannel {
  const channel = record(value);
  const resolutionError = channel.resolutionError == null ? null : record(channel.resolutionError);
  return {
    id: identity(channel.id),
    youtubeHandle: identity(channel.youtubeHandle),
    youtubeChannelId: nullableString(channel.youtubeChannelId),
    name: nullableString(channel.name),
    thumbnailUrl: nullableString(channel.thumbnailUrl),
    description: nullableString(channel.description),
    youtubeUrl: nullableString(channel.youtubeUrl),
    subscriberCount: channel.hiddenSubscriberCount === true || channel.subscriberCount == null ? null : natural(channel.subscriberCount),
    hiddenSubscriberCount: channel.hiddenSubscriberCount == null ? null : boolean(channel.hiddenSubscriberCount),
    uploadsPlaylistId: nullableString(channel.uploadsPlaylistId),
    metadataUpdatedAt: nullableString(channel.metadataUpdatedAt),
    latestVideo: channel.latestVideo == null ? null : parseVideo(channel.latestVideo),
    status: channel.status === 'live' || channel.status === 'offline' ? channel.status : 'unknown',
    liveVideoId: nullableString(channel.liveVideoId),
    liveTitle: nullableString(channel.liveTitle),
    liveDescription: nullableString(channel.liveDescription),
    liveThumbnailUrl: nullableString(channel.liveThumbnailUrl),
    concurrentViewers: channel.concurrentViewers == null ? null : natural(channel.concurrentViewers),
    actualStartTime: nullableString(channel.actualStartTime),
    embeddable: channel.embeddable == null ? null : boolean(channel.embeddable),
    lastDiscoveryAt: nullableString(channel.lastDiscoveryAt),
    lastStatusCheckAt: nullableString(channel.lastStatusCheckAt),
    updatedAt: nullableString(channel.updatedAt),
    isStale: channel.isStale == null ? true : boolean(channel.isStale),
    ...(resolutionError && {
      resolutionError: { code: string(resolutionError.code), message: string(resolutionError.message) },
    }),
  };
}

export function parseChannels(value: unknown): ApiChannelsData {
  const envelope = record(value);
  if (envelope.ok !== true) invalid();
  const data = record(envelope.data);
  const cache = record(data.cache);
  if (!Array.isArray(data.channels)) invalid();
  const channels = data.channels.map(parseChannel);
  if (new Set(channels.map(({ id }) => id)).size !== channels.length) invalid();
  return {
    channels,
    cache: {
      fresh: boolean(cache.fresh),
      stale: boolean(cache.stale),
      cachedAt: string(cache.cachedAt),
      expiresAt: string(cache.expiresAt),
      ttlSeconds: natural(cache.ttlSeconds),
      staleReason: nullableString(cache.staleReason),
    },
  };
}

function parseHealth(value: unknown): ApiHealth {
  const health = record(value);
  if (health.status !== 'ok') invalid();
  return {
    name: identity(health.name),
    status: health.status,
    timestamp: identity(health.timestamp),
    youtubeConfigured: boolean(health.youtubeConfigured),
  };
}

export function createApiClient(baseUrl: string | null, request: typeof fetch = fetch, timeoutMs = 10_000) {
  function endpoint<T>(path: string, parse: (value: unknown) => T) {
    let pending: { controller: AbortController; promise: Promise<T> } | undefined;

    async function load(controller: AbortController): Promise<T> {
      if (!baseUrl) {
        throw new ApiError('CONFIG', 'Set EXPO_PUBLIC_API_BASE_URL to the PNS Media server URL. Release builds require HTTPS.');
      }
      const response = await request(`${baseUrl}${path}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (response.status === 429 || response.status === 503) {
        throw new ApiError('HTTP', 'The PNS Media server is temporarily unavailable. Please try again later.', response.status);
      }
      if (!response.ok) {
        throw new ApiError('HTTP', 'The PNS Media server could not complete the request.', response.status);
      }
      return parse(await response.json());
    }

    async function run(controller: AbortController): Promise<T> {
      const cancelled = new ApiError('CANCELLED', 'Request cancelled.');
      if (controller.signal.aborted) throw cancelled;
      let abortError = cancelled;
      let onAbort!: () => void;
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(abortError);
        controller.signal.addEventListener('abort', onAbort, { once: true });
      });
      const timer = setTimeout(() => {
        abortError = new ApiError('TIMEOUT', 'The server took too long to respond. Please try again.');
        controller.abort();
      }, timeoutMs);

      try {
        return await Promise.race([load(controller), aborted]);
      } catch (error) {
        if (controller.signal.aborted) throw abortError;
        if (error instanceof ApiError) throw error;
        if (error instanceof SyntaxError) invalid();
        throw new ApiError('NETWORK', 'Could not reach the PNS Media server. Check your connection and try again.');
      } finally {
        clearTimeout(timer);
        controller.signal.removeEventListener('abort', onAbort);
        if (pending?.controller === controller) pending = undefined;
      }
    }

    return {
      fetch() {
        if (pending) return pending.promise;
        const controller = new AbortController();
        const promise = Promise.resolve().then(() => run(controller));
        pending = { controller, promise };
        return promise;
      },
      cancel() {
        const current = pending;
        pending = undefined;
        current?.controller.abort();
      },
    };
  }

  return {
    channels: endpoint('/api/channels', parseChannels),
    health: endpoint('/api/health', parseHealth),
    channelDetails(id: string) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) invalid();
      return endpoint(`/api/channels/${id}/videos`, (value) => {
        const details = parseChannelDetails(value);
        if (details.channel.id !== id) invalid();
        return details;
      });
    },
  };
}

const baseUrl = resolveApiBaseUrl(
  process.env.EXPO_PUBLIC_API_BASE_URL,
  typeof __DEV__ !== 'undefined' && __DEV__,
);
const api = createApiClient(baseUrl);
export const fetchChannels = api.channels.fetch;
export const cancelChannels = api.channels.cancel;
export const fetchHealth = api.health.fetch;
export const createChannelDetailsRequest = api.channelDetails;
