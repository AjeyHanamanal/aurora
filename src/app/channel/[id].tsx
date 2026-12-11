import { Image } from 'expo-image';
import { Link, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChannelAvatar } from '@/components/branding/ChannelAvatar';
import { StatusBadge } from '@/components/home/StatusBadge';
import { ViewerCount } from '@/components/home/ViewerCount';
import { PlaybackFrame } from '@/components/player/PlaybackFrame';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useChannels } from '@/hooks/useChannels';
import { createChannelDetailsRequest } from '@/services/api';
import { confirmedStatus, liveViewerCount } from '@/services/channelPresentation';
import { chooseVideo, durationLabel, isYouTubeVideoId, playableLive, selectChannelSnapshot } from '@/services/playback';
import type { ChannelDetails, RecordedVideo } from '@/types';

const EMPTY_VIDEOS: RecordedVideo[] = [];

export default function ChannelRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    return <PlayerShell><Text style={styles.body}>This channel is unavailable.</Text></PlayerShell>;
  }
  return <ChannelScreen key={id} id={id} />;
}

function ChannelScreen({ id }: { id: string }) {
  const { channels } = useChannels();
  const focused = useIsFocused();
  const [active, setActive] = useState(() => (AppState.currentState ?? 'active') === 'active');
  const [details, setDetails] = useState<ChannelDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<RecordedVideo | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const request = useMemo(() => createChannelDetailsRequest(id), [id]);
  const pending = useRef<Promise<ChannelDetails> | null>(null);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);

  const load = useCallback(() => {
    if (!focused || !active || pending.current) return;
    const attempt = request.fetch();
    pending.current = attempt;
    void attempt.then((result) => {
      if (pending.current !== attempt) return;
      setDetails(result);
      setError(null);
    }).catch((problem: unknown) => {
      if (pending.current !== attempt) return;
      setError(problem instanceof Error ? problem.message : 'Channel details could not be loaded.');
    }).finally(() => {
      if (pending.current !== attempt) return;
      pending.current = null;
      setRefreshing(false);
    });
  }, [active, focused, request]);

  const refresh = useCallback(() => {
    if (!focused || !active) return;
    setRefreshing(true);
    load();
  }, [active, focused, load]);

  useEffect(() => {
    if (!focused || !active) return;
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      clearInterval(timer);
      pending.current = null;
      request.cancel();
    };
  }, [focused, active, load, request]);

  const cached = channels.find((item) => item.id === id);
  const channel = selectChannelSnapshot(cached, details?.channel, error !== null);
  const videos = details?.videos ?? EMPTY_VIDEOS;
  const live = channel ? playableLive(channel) : null;
  const playableVideos = videos.length || !channel?.latestVideo ? videos : [channel.latestVideo];
  const video = channel ? chooseVideo(channel, playableVideos, selected) : null;
  const canPlay = focused && active;
  const channelUrl = channel && /^@[A-Za-z0-9._-]{2,}$/.test(channel.youtubeHandle)
    ? `https://www.youtube.com/${channel.youtubeHandle}` as const
    : null;
  const restrictedLiveId = channel && confirmedStatus(channel) === 'live' && channel.embeddable === false &&
    channel.liveVideoId && isYouTubeVideoId(channel.liveVideoId) ? channel.liveVideoId : null;

  return (
    <PlayerShell refresh={refresh} refreshing={refreshing}>
      {error && <Text accessibilityRole="alert" style={styles.body}>{error}</Text>}
      {!channel && !error && <ActivityIndicator color={Colors.accent} accessibilityLabel="Loading channel" />}
      {channel && (
        <>
          <View style={styles.channel}>
            <ChannelAvatar url={channel.thumbnailUrl} name={channel.name ?? channel.youtubeHandle} size={60} />
            <View style={styles.identity}>
              <Text accessibilityRole="header" style={styles.heading}>{channel.name ?? channel.youtubeHandle}</Text>
              <Text selectable style={styles.caption}>{channel.youtubeHandle}</Text>
              {channel.subscriberCount != null && channel.hiddenSubscriberCount !== true && (
                <Text style={styles.caption}>{channel.subscriberCount.toLocaleString()} subscribers</Text>
              )}
              <StatusBadge status={confirmedStatus(channel)} />
            </View>
          </View>
          {channel.description && (
            <View style={styles.section}>
              <Text selectable numberOfLines={expanded ? undefined : 3} style={styles.body}>{channel.description}</Text>
              <Action title={expanded ? 'Show less' : 'Show full description'} onPress={() => setExpanded(!expanded)} />
            </View>
          )}
          {video ? (
            <View style={styles.section}>
              {canPlay && <PlaybackFrame key={video.videoId} videoId={video.videoId} />}
              <Text style={styles.heading}>{video.title}</Text>
              {video.live ? <ViewerCount count={liveViewerCount(channel)} />
                : <Text style={styles.caption}>{videoCaption(video)}</Text>}
              {live && !video.live && <Action title="Back to Live" onPress={() => setSelected(null)} />}
            </View>
          ) : (
            <View style={styles.section}>
              {!restrictedLiveId && <Text style={styles.body}>No playable video is available right now.</Text>}
              <Action title="Retry" onPress={refresh} />
            </View>
          )}
          {restrictedLiveId && (
            <View style={styles.section}>
              <Text style={styles.body}>This live broadcast does not allow embedded playback.</Text>
              <Action title="Open in YouTube" onPress={() => {
                setLinkError(false);
                void Linking.openURL(`https://www.youtube.com/watch?v=${restrictedLiveId}`).catch(() => setLinkError(true));
              }} />
              {linkError && <Text accessibilityRole="alert" style={styles.caption}>Could not open YouTube.</Text>}
            </View>
          )}
          <View style={styles.section}>
            <Text accessibilityRole="header" style={styles.heading}>Latest Videos</Text>
            {(details?.stale || (error && details)) && <Text style={styles.caption}>Showing previously loaded videos.</Text>}
            {!videos.length && <Text style={styles.body}>{details?.quotaExhausted
              ? 'YouTube’s daily quota is exhausted. Please try again later.'
              : details?.unavailable ? 'Recent videos could not be loaded.'
              : !details && !error ? 'Checking for recent videos…' : 'No eligible public recordings are available.'}</Text>}
            {videos.map((item) => (
              <Pressable key={item.videoId} accessibilityRole="button"
                accessibilityLabel={`Play ${item.title}`}
                accessibilityState={{ selected: video?.videoId === item.videoId }}
                onPress={() => setSelected(item)}
                style={[styles.videoCard, video?.videoId === item.videoId && styles.selected]}>
                <View style={styles.preview}>
                  {item.thumbnailUrl && <Image source={item.thumbnailUrl} contentFit="cover" style={StyleSheet.absoluteFill} />}
                  <Text style={styles.playMark}>▶</Text>
                </View>
                <View style={styles.identity}>
                  <Text numberOfLines={3} style={styles.body}>{item.title}</Text>
                  <Text style={styles.caption}>{videoCaption(item)}</Text>
                </View>
              </Pressable>
            ))}
            {channelUrl && (
              <Link href={channelUrl} asChild>
                <Pressable style={({ pressed }) => [styles.action, pressed && styles.selected]}>
                  <Text style={styles.link}>Visit channel on YouTube</Text>
                </Pressable>
              </Link>
            )}
          </View>
        </>
      )}
    </PlayerShell>
  );
}

function videoCaption(video: RecordedVideo) {
  return [
    new Date(video.publishedAt).toLocaleDateString(),
    durationLabel(video.duration),
    video.kind === 'completed' ? 'Completed broadcast' : null,
  ].filter(Boolean).join(' · ');
}

function Action({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.action, pressed && styles.selected, disabled && styles.disabled]}>
      <Text style={styles.link}>{title}</Text>
    </Pressable>
  );
}

function PlayerShell({ children, refresh, refreshing = false }: {
  children: React.ReactNode; refresh?: () => void; refreshing?: boolean;
}) {
  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.bar}>
        <Action title="‹ Back" onPress={back} />
        <Image
          source={require('@/assets/images/pns-logo-transparent.png')}
          contentFit="contain"
          accessible
          accessibilityLabel="PNS Media"
          style={styles.headerLogo}
        />
        {refresh && <Action title="Refresh" onPress={refresh} disabled={refreshing} />}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}
        refreshControl={refresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} /> : undefined}>
        {children}
      </ScrollView>
      <View style={styles.footer}>
        <Action title="Home" onPress={() => router.dismissTo('/')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  headerLogo: { width: 44, height: 31, marginRight: 'auto' },
  screen: { flex: 1, backgroundColor: Colors.background },
  scroll: { flex: 1, minHeight: 0 },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', gap: Spacing.md, padding: Spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.sm,
    gap: Spacing.xs, borderBottomWidth: 1, borderColor: Colors.cardBorder },
  footer: { alignItems: 'center', borderTopWidth: 1, borderColor: Colors.cardBorder },
  action: { minHeight: 48, paddingHorizontal: Spacing.sm, justifyContent: 'center', borderRadius: Radii.sm },
  disabled: { opacity: 0.55 },
  link: { ...Typography.body, color: Colors.accent },
  body: { ...Typography.body, color: Colors.textPrimary },
  caption: { ...Typography.caption, color: Colors.textSecondary },
  heading: { ...Typography.body, fontWeight: '700', color: Colors.textPrimary, fontSize: 18 },
  identity: { flex: 1, minWidth: 0, gap: Spacing.xs },
  channel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  section: { gap: Spacing.sm },
  videoCard: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.cardBorder, borderRadius: Radii.md,
  },
  selected: { backgroundColor: Colors.sapphire, borderColor: Colors.accent },
  preview: { width: '32%', aspectRatio: 16 / 9, backgroundColor: Colors.midnight, alignItems: 'center', justifyContent: 'center' },
  playMark: { color: Colors.textPrimary, backgroundColor: Colors.midnight, paddingHorizontal: Spacing.xs },
});
