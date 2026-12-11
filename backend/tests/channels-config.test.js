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
  it('loads the ten permanent channels in dashboard order', () => {
    const channels = loadChannelConfig();
    assert.deepEqual(
      channels.map(({ id, youtubeHandle, expectedYouTubeChannelId }) => [id, youtubeHandle, expectedYouTubeChannelId]),
      [
        ['vistara-news-live', '@vistaranewzlive', 'UCcko36LSLlEQRvncSela3NA'],
        ['vistara-news', '@VistaraNews', 'UChl-MciRVsq6RPyhaIMceOg'],
        ['pns-raj-news-kannada', '@PNSRajNewsKannada24x7', 'UCmzQXTjsQIYiwQ1_4UQlgeg'],
        ['raj-musix-kannada', '@pnsrajmusickannada', 'UCiR6KBld5WRfHon65NbjSYA'],
        ['pns-vistaara-english', '@PNSVistaaraEnglish', 'UCEdluUTrC4-tDH4j96l9f-Q'],
        ['siri-kannada', '@SiriKannada', 'UCbrpeOoXQ5_MEJVNF5xwY3A'],
        ['guarantee-news', '@guaranteenews', 'UC8_bom1ERrqG-QdEsK98WkA'],
        ['sampoorna-news', '@sampoornanewschannel', 'UC_fA0zorI0nG9vHHmv4-0ww'],
        ['bgs-sjb-group-of-institutions', '@bgssjbgroupofinstitutions', 'UCi2Q66kKtH7ZO-8gt9qN6fg'],
        ['vistara-omkara', '@vistaraomkara', 'UCPzdFO96PNk_M821BHW9QqA'],
      ],
    );
  });

  it('rejects a list that is not ten channels', () => {
    assert.throws(() => validateChannels([baseChannel]), /Exactly 10 channels/);
  });

  it('rejects duplicate handles', () => {
    const channels = Array.from({ length: 10 }, (_, index) => ({
      ...baseChannel,
      id: `channel-${index}`,
      youtubeHandle: index === 5 ? '@Channel0' : `@Channel${index}`,
    }));

    assert.throws(() => validateChannels(channels), /must be unique/);
  });
});
