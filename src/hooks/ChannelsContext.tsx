import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { cancelChannels, fetchChannels } from '@/services/api';
import { confirmedStatus, countVerifiedLive } from '@/services/channelPresentation';
import type { ApiChannel, ApiChannelsData } from '@/types';

const POLL_INTERVAL_MS = 60_000;

export interface ChannelsState {
  channels: ApiChannel[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  initialised: boolean;
  stale: boolean;
  statusAvailable: boolean;
  verifiedLiveCount: number;
  refresh: () => Promise<void>;
  lastFetchedAt: string | null;
}

export const ChannelsContext = createContext<ChannelsState | null>(null);

export function ChannelsProvider({ children }: { children: ReactNode }) {
  const [lastSuccess, setLastSuccess] = useState<{ data: ApiChannelsData; timestamp: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [initialised, setInitialised] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const refreshRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let active = (AppState.currentState ?? 'active') === 'active';
    let interval: ReturnType<typeof setInterval> | undefined;
    let pending: Promise<void> | undefined;

    function refresh(): Promise<void> {
      if (!active) return Promise.resolve();
      if (pending) return pending;
      setRefreshing(true);
      const attempt = fetchChannels()
        .then((data) => {
          if (pending !== attempt) return;
          setLastSuccess({ data, timestamp: new Date().toISOString() });
          setError(null);
        })
        .catch((failure: unknown) => {
          if (pending !== attempt) return;
          setError(failure instanceof Error ? failure.message : 'Could not load channels. Please try again.');
        })
        .finally(() => {
          if (pending !== attempt) return;
          pending = undefined;
          setInitialised(true);
          setRefreshing(false);
          setRechecking(false);
        });
      pending = attempt;
      return attempt;
    }

    function start() {
      void refresh();
      interval = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    }

    function stop() {
      clearInterval(interval);
      pending = undefined;
      cancelChannels();
    }

    refreshRef.current = refresh;
    if (active) start();
    const subscription = AppState.addEventListener('change', (next) => {
      const nextActive = next === 'active';
      if (active === nextActive) return;
      active = nextActive;
      if (active) {
        setRechecking(true);
        start();
      } else {
        stop();
        setRefreshing(false);
      }
    });

    return () => {
      active = false;
      stop();
      subscription.remove();
    };
  }, []);

  const snapshotStale = Boolean(lastSuccess && (error || rechecking || lastSuccess.data.cache.stale));
  const channels = (lastSuccess?.data.channels ?? []).map((channel) =>
    snapshotStale && !channel.isStale ? { ...channel, isStale: true } : channel,
  );

  return (
    <ChannelsContext.Provider value={{
      channels,
      loading: !initialised,
      refreshing,
      error,
      initialised,
      stale: channels.some((channel) => channel.isStale) || snapshotStale,
      statusAvailable: channels.some((channel) => confirmedStatus(channel) !== 'unknown'),
      verifiedLiveCount: countVerifiedLive(channels),
      refresh: () => refreshRef.current(),
      lastFetchedAt: lastSuccess?.timestamp ?? null,
    }}>
      {children}
    </ChannelsContext.Provider>
  );
}
