import assert from 'node:assert/strict';
import test from 'node:test';

import { chooseVideo, durationLabel, selectChannelSnapshot } from '../src/services/playback.ts';
import { parseChannelDetails } from '../src/services/api.ts';

const channel = {
  id: 'vistara-news-live', youtubeHandle: '@vistaranewzlive', name: 'Vistara News Live',
  status: 'live', isStale: false, embeddable: true, liveVideoId: 'liveFixture',
  hiddenSubscriberCount: true, subscriberCount: 1000,
};
const video = { videoId: 'recorded001', title: 'ಕನ್ನಡ ಸುದ್ದಿ', thumbnailUrl: null,
  kind: 'completed', publishedAt: '2026-12-05T00:00:00Z', duration: 'PT1H7M9S', embeddable: true };

test('prefers verified live, falls back on stale or non-embeddable live, and preserves a manual recording', () => {
  assert.equal(chooseVideo(channel, [video], null)?.live, true);
  assert.equal(chooseVideo({ ...channel, isStale: true }, [video], null)?.videoId, video.videoId);
  assert.equal(chooseVideo({ ...channel, embeddable: false }, [video], null)?.live, false);
  assert.equal(chooseVideo(channel, [], video)?.videoId, video.videoId);
  assert.equal(chooseVideo({ ...channel, status: 'offline' }, [], null), null);
});

test('parses Unicode recordings and suppresses hidden subscriber counts', () => {
  const input = { ok: true, data: { channel, videos: [video], updatedAt: null, stale: false } };
  const data = parseChannelDetails(input);
  assert.equal(data.channel.subscriberCount, null);
  assert.equal(data.videos[0].title, 'ಕನ್ನಡ ಸುದ್ದಿ');
  assert.equal(durationLabel(data.videos[0].duration), '1:07:09');
  assert.throws(() => parseChannelDetails({ ...input, data: { ...input.data, videos: [{ ...video, embeddable: false }] } }));
});

test('failed details revalidation does not keep a cached live broadcast verified', () => {
  const stale = selectChannelSnapshot(undefined, channel, true);
  assert.equal(stale.isStale, true);
  assert.equal(chooseVideo(stale, [video], null).live, false);
  const freshDashboard = { ...channel, liveTitle: 'Fresh verification' };
  assert.equal(selectChannelSnapshot(freshDashboard, channel, true).liveTitle, 'Fresh verification');
});