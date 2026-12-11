/**
 * Shared domain models for PNS Media.
 * Live status and stream metadata are populated only after a verified backend response.
 */

export type ChannelStatus = 'live' | 'offline' | 'unknown';

/**
 * Full channel record returned by GET /api/channels.
 * Fields come from two sources:
 *   - Metadata (name, thumbnail, description): from YouTube channels.list
 *   - Live status (status, liveVideoId, …): from YouTube search.list + videos.list
 */
export interface ApiChannel {
  id: string;
  youtubeChannelId: string | null;
  youtubeHandle: string;
  name: string | null;
  /** Channel profile thumbnail URL. */
  thumbnailUrl: string | null;
  description: string | null;
  youtubeUrl: string | null;
  subscriberCount: number | null;
  hiddenSubscriberCount: boolean | null;
  uploadsPlaylistId: string | null;
  metadataUpdatedAt: string | null;
  latestVideo: RecordedVideo | null;
  /** Live status verified by the backend. */
  status: ChannelStatus;
  liveVideoId: string | null;
  liveTitle: string | null;
  liveDescription: string | null;
  /** Thumbnail from the active live video (higher quality than the channel thumbnail). */
  liveThumbnailUrl: string | null;
  /** Null when unavailable or not live. Never fabricated. */
  concurrentViewers: number | null;
  actualStartTime: string | null;
  /** Whether the live stream allows in-app embedding. Null when not live. */
  embeddable: boolean | null;
  lastDiscoveryAt: string | null;
  lastStatusCheckAt: string | null;
  updatedAt: string | null;
  /** True when the status record is older than the backend's stale threshold. */
  isStale: boolean;
  resolutionError?: { code: string; message: string };
}

export interface ApiChannelsCache {
  fresh: boolean;
  stale: boolean;
  cachedAt: string;
  expiresAt: string;
  ttlSeconds: number;
  staleReason: string | null;
}

export interface ApiChannelsData {
  channels: ApiChannel[];
  cache: ApiChannelsCache;
}

export interface RecordedVideo {
  videoId: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  duration: string | null;
  embeddable: true;
  kind: 'upload' | 'completed';
}

export interface ChannelDetails {
  channel: ApiChannel;
  videos: RecordedVideo[];
  updatedAt: string | null;
  stale: boolean;
  unavailable: boolean;
  quotaExhausted: boolean;
}

export interface ApiHealth {
  name: string;
  status: 'ok';
  timestamp: string;
  youtubeConfigured: boolean;
}
