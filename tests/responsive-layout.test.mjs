import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CHANNEL_GRID_GAP,
  CHANNEL_GRID_MAX_WIDTH,
  CHANNEL_GRID_PADDING,
  channelGridLayout,
  welcomeLayout,
} from '../src/constants/responsiveLayout.ts';

const portraitSizes = [
  [320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [412, 968], [430, 932],
  [768, 1024], [1024, 1366],
];

for (const [portraitWidth, portraitHeight] of portraitSizes) {
  test(`responsive measurements at ${portraitWidth} × ${portraitHeight} and rotated`, () => {
    for (const [width, height] of [[portraitWidth, portraitHeight], [portraitHeight, portraitWidth]]) {
      const landscape = width > height;
      const safeWidth = width - (landscape ? 88 : 0);
      const safeHeight = height - (landscape ? 24 : 80);
      for (const fontScale of [1, 1.5, 2]) {
        const { columns, gridWidth, cardWidth } = channelGridLayout(width, height, safeWidth, fontScale);
        if (!landscape) assert.equal(columns, 2);
        assert.ok(columns === 2 || columns === 3);
        assert.ok(gridWidth <= safeWidth && gridWidth <= CHANNEL_GRID_MAX_WIDTH);
        assert.ok(cardWidth > 0);
        const rowWidth = columns * cardWidth + (columns - 1) * CHANNEL_GRID_GAP;
        assert.ok(Math.abs(rowWidth + 2 * CHANNEL_GRID_PADDING - gridWidth) < 0.01);

        const { logoSize, wordmarkWidth, padding, sideBySide } =
          welcomeLayout(safeWidth, safeHeight, fontScale);
        const brandedWidth = sideBySide ? logoSize + wordmarkWidth + 16 : Math.max(logoSize, wordmarkWidth);
        assert.ok(brandedWidth + 2 * padding <= safeWidth);
      }
    }
  });
}

test('wide landscape uses three columns and prioritizes readable card widths at large text sizes', () => {
  assert.equal(channelGridLayout(844, 390, 756, 1).columns, 3);
  assert.equal(channelGridLayout(844, 390, 756, 2).columns, 2);
  assert.equal(channelGridLayout(1366, 1024, 1366, 2).columns, 3);
});
