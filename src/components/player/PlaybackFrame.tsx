import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Spacing, Typography } from '@/constants/theme';
import { YouTubePlayer } from './YouTubePlayer';

export function PlaybackFrame({ videoId }: { videoId: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback((code: number) => setError(code), []);
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    if (ready || error !== null) return;
    const timeout = setTimeout(() => setError(0), 18_000);
    return () => clearTimeout(timeout);
  }, [attempt, error, ready]);

  const message = error === 153 ? 'YouTube could not identify this embedded player.'
    : error === 101 || error === 150 ? 'This video’s owner restricts embedded playback.'
    : error === 100 ? 'This video is private, deleted or unavailable.'
    : 'The YouTube player could not start. Check your connection or try again.';

  return (
    <View style={styles.container}>
      <View style={styles.frame}>
        {error === null && <YouTubePlayer key={attempt} videoId={videoId} onReady={onReady} onError={onError} />}
      </View>
      {!ready && error === null && <ActivityIndicator color={Colors.accent} accessibilityLabel="Loading player" />}
      {error !== null && (
        <View style={styles.options}>
          <Text accessibilityRole="alert" style={styles.message}>{message}</Text>
          <Pressable accessibilityRole="button" style={styles.action} onPress={() => {
            setReady(false);
            setError(null);
            setLinkError(false);
            setAttempt((previous) => previous + 1);
          }}><Text style={styles.link}>Retry playback</Text></Pressable>
          <Pressable accessibilityRole="link" style={styles.action} onPress={() => {
            void Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`).catch(() => setLinkError(true));
          }}><Text style={styles.link}>Watch on YouTube</Text></Pressable>
          {linkError && <Text style={styles.message}>Could not open YouTube.</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.sm },
  frame: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  options: { padding: Spacing.sm, backgroundColor: Colors.surface },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { ...Typography.body, color: Colors.accent },
  message: { ...Typography.body, color: Colors.textPrimary },
});
