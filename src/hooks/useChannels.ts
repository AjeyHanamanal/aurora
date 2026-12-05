/**
 * Channel data hook backed by a shared React context so the splash screen
 * and home screen read from the same fetch — no duplicate API requests.
 *
 * Polling:
 *  - Automatic refresh every POLL_INTERVAL_MS while the app is foregrounded.
 *  - Polling pauses when the app is backgrounded (AppState).
 *  - Manual refresh available via the returned `refresh` function.
 *
 * Error handling:
 *  - On first load failure the state is { channels: [], error }.
 *  - On subsequent poll failure, the previous channels are kept and
 *    error is set so the UI can show a stale banner without wiping the grid.
 */

import { useContext } from 'react';

import { ChannelsContext } from './ChannelsContext';
import type { ChannelsState } from './ChannelsContext';

export type { ChannelsState };

export function useChannels(): ChannelsState {
  const ctx = useContext(ChannelsContext);
  if (!ctx) {
    throw new Error('useChannels must be used inside ChannelsProvider');
  }
  return ctx;
}
