/**
 * Shared domain models for Aurora Stream.
 * Live status and stream metadata are populated only after a verified backend response.
 */

export type ChannelStatus = 'live' | 'offline' | 'unknown';

export interface ChannelConfig {
  /** Stable internal application identifier. Not a YouTube channel ID. */
  id: string;
  displayName: string;
  /** Public handle including the leading @, e.g. `@NASA`. */
  youtubeHandle: string;
  /** Public channel URL used as a development reference. */
  youtubeUrl: string;
  /**
   * Canonical YouTube channel ID (UC…).
   * Null until the backend resolves and verifies the ID.
   */
  youtubeChannelId: string | null;
}

export interface LiveStreamMetadata {
  /** YouTube video ID of the current live broadcast, when known. */
  videoId: string | null;
  title: string | null;
  startedAt: string | null;
  concurrentViewers: number | null;
}

export interface ChannelLiveState {
  /** Internal application channel id (`ChannelConfig.id`). */
  channelId: string;
  status: ChannelStatus;
  stream: LiveStreamMetadata | null;
  lastCheckedAt: string | null;
}

export interface NetworkError {
  code: 'NETWORK' | 'TIMEOUT' | 'HTTP' | 'PARSE' | 'UNKNOWN';
  message: string;
  statusCode?: number;
  retryable: boolean;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: NetworkError;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface ChannelStatusPayload {
  channels: ChannelLiveState[];
  fetchedAt: string;
}
