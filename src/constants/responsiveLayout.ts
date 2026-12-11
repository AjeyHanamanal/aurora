export const CHANNEL_GRID_PADDING = 16;
export const CHANNEL_GRID_GAP = 8;
export const CHANNEL_GRID_MAX_WIDTH = 960;

export function channelGridLayout(width: number, height: number, safeWidth: number, fontScale: number) {
  const gridWidth = Math.min(safeWidth, CHANNEL_GRID_MAX_WIDTH);
  const columns = width > height && gridWidth >= 600 * Math.max(1, fontScale / 1.25) ? 3 : 2;
  const cardWidth = Math.max(0,
    (gridWidth - CHANNEL_GRID_PADDING * 2 - CHANNEL_GRID_GAP * (columns - 1)) / columns,
  );
  return { columns, gridWidth, cardWidth };
}

export function welcomeLayout(safeWidth: number, safeHeight: number, fontScale: number) {
  const sideBySide = safeWidth > safeHeight && safeWidth >= 440 * Math.max(1, fontScale / 1.25);
  const padding = safeHeight < 400 ? 16 : 24;
  const contentWidth = Math.max(0, safeWidth - 2 * padding);
  return {
    sideBySide,
    padding,
    wordmarkWidth: Math.min(contentWidth * (sideBySide ? 0.58 : 1), 420),
    logoSize: Math.round(Math.min(150, contentWidth * 0.35, safeHeight * 0.28)),
  };
}
