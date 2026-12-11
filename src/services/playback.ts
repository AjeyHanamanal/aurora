import type { ApiChannel, RecordedVideo } from '../types/index.ts';
import { confirmedStatus } from './channelPresentation.ts';

export function selectChannelSnapshot(cached: ApiChannel | undefined, detail: ApiChannel | undefined, failed: boolean) {
  if (!detail) return cached;
  if (cached && ((cached.updatedAt ?? '') > (detail.updatedAt ?? '') || (failed && !cached.isStale))) {
    return { ...detail, ...cached };
  }
  return failed ? { ...detail, isStale: true } : detail;
}

export const isYouTubeVideoId = (value: string) => /^[\w-]{11}$/.test(value);

export function playableLive(channel: ApiChannel) {
  if (confirmedStatus(channel) !== 'live' || channel.embeddable !== true ||
      !channel.liveVideoId || !isYouTubeVideoId(channel.liveVideoId)) return null;
  return { videoId: channel.liveVideoId, title: channel.liveTitle ?? channel.name ?? channel.youtubeHandle };
}

export function chooseVideo(channel: ApiChannel, videos: RecordedVideo[], selected: RecordedVideo | null):
  ({ videoId: string; title: string; live: true } | (RecordedVideo & { live: false })) | null {
  const live = playableLive(channel);
  if (selected) return { ...selected, live: false };
  if (live) return { ...live, live: true };
  return videos[0] ? { ...videos[0], live: false } : null;
}

export function durationLabel(duration: string | null) {
  const match = duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return null;
  const [, hours, minutes = '0', seconds = '0'] = match;
  return hours ? `${hours}:${minutes.padStart(2, '0')}:${seconds.padStart(2, '0')}`
    : `${minutes}:${seconds.padStart(2, '0')}`;
}
