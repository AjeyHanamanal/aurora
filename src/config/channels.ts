import type { ChannelConfig } from '@/types';

/** Maximum number of channels the product is configured to surface. */
export const MAX_CONFIGURED_CHANNELS = 6;

/**
 * Temporary development channel references.
 *
 * These handles are not verified for canonical channel IDs, live status,
 * or embedded playback availability. Do not treat this list as live data.
 * Client channels will replace this source via remote configuration later.
 */
export const TEMPORARY_CHANNELS: readonly ChannelConfig[] = [
  {
    id: 'nasa',
    displayName: 'NASA',
    youtubeHandle: '@NASA',
    youtubeUrl: 'https://www.youtube.com/@NASA',
    youtubeChannelId: null,
  },
  {
    id: 'sky-news',
    displayName: 'Sky News',
    youtubeHandle: '@SkyNews',
    youtubeUrl: 'https://www.youtube.com/@SkyNews',
    youtubeChannelId: null,
  },
  {
    id: 'al-jazeera-english',
    displayName: 'Al Jazeera English',
    youtubeHandle: '@aljazeeraenglish',
    youtubeUrl: 'https://www.youtube.com/@aljazeeraenglish',
    youtubeChannelId: null,
  },
  {
    id: 'lofi-girl',
    displayName: 'Lofi Girl',
    youtubeHandle: '@LofiGirl',
    youtubeUrl: 'https://www.youtube.com/@LofiGirl',
    youtubeChannelId: null,
  },
  {
    id: 'dw-news',
    displayName: 'DW News',
    youtubeHandle: '@dwnews',
    youtubeUrl: 'https://www.youtube.com/@dwnews',
    youtubeChannelId: null,
  },
  {
    id: 'bloomberg-television',
    displayName: 'Bloomberg Television',
    youtubeHandle: '@markets',
    youtubeUrl: 'https://www.youtube.com/@markets',
    youtubeChannelId: null,
  },
] as const;
