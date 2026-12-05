import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { loadChannelConfig, validateChannels } from '../src/config/channels.js';

const baseChannel = {
  id: 'nasa',
  displayName: 'NASA',
  youtubeHandle: '@NASA',
  youtubeUrl: 'https://www.youtube.com/@NASA',
};

describe('channel configuration', () => {
  it('loads exactly six unique development channels with the mobile internal ids', () => {
    const channels = loadChannelConfig();
    assert.equal(channels.length, 6);
    assert.deepEqual(
      channels.map((channel) => channel.id),
      ['nasa', 'sky-news', 'al-jazeera-english', 'lofi-girl', 'dw-news', 'bloomberg-television'],
    );
    assert.deepEqual(
      channels.map((channel) => channel.youtubeHandle),
      ['@NASA', '@SkyNews', '@aljazeeraenglish', '@LofiGirl', '@dwnews', '@markets'],
    );
  });

  it('rejects a list that is not six channels', () => {
    assert.throws(() => validateChannels([baseChannel]), /Exactly 6 channels/);
  });

  it('rejects duplicate handles', () => {
    const channels = Array.from({ length: 6 }, (_, index) => ({
      ...baseChannel,
      id: `channel-${index}`,
      youtubeHandle: index === 5 ? '@Channel0' : `@Channel${index}`,
    }));

    assert.throws(() => validateChannels(channels), /must be unique/);
  });
});
