import type { ApiChannel, ChannelStatus } from '../types/index.ts';

export function confirmedStatus(channel: ApiChannel): ChannelStatus {
  if (channel.isStale || (channel.status === 'live' && !channel.liveVideoId)) return 'unknown';
  return channel.status;
}

export function countVerifiedLive(channels: readonly ApiChannel[]): number {
  return channels.filter((channel) => confirmedStatus(channel) === 'live').length;
}

export function channelThumbnails(channel: ApiChannel): string[] {
  const liveThumbnail = confirmedStatus(channel) === 'live' ? channel.liveThumbnailUrl : null;
  const recentThumbnail = confirmedStatus(channel) === 'live' ? null : channel.latestVideo?.thumbnailUrl;
  return [...new Set([liveThumbnail, recentThumbnail, channel.thumbnailUrl].filter((url): url is string => Boolean(url?.trim())))];
}

export function liveViewerCount(channel: ApiChannel): number | null {
  return confirmedStatus(channel) === 'live' ? channel.concurrentViewers : null;
}
