/**
 * Home screen — 2×3 live channel grid.
 *
 * Data comes from the shared ChannelsContext (populated by ChannelsProvider
 * in the root layout). No duplicate API requests.
 *
 * Pull-to-refresh and the 60-second automatic poll are both driven by the
 * context; this screen just calls context.refresh() for manual triggers.
 */

import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuroraLogo } from '@/components/branding/AuroraLogo';
import { ChannelGrid } from '@/components/home/ChannelGrid';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useChannels } from '@/hooks/useChannels';
import type { ApiChannel } from '@/types';

export default function HomeScreen() {
  const { channels, loading, stale, error, refreshing, refresh } = useChannels();

  const handleChannelPress = useCallback((_channel: ApiChannel) => {
    // Player will be wired in a later phase.
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <AuroraLogo size={32} />
        <View style={styles.headerText}>
          <Text style={styles.title}>Aurora Stream</Text>
          <Text style={styles.tagline}>Six Channels. One Experience.</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={refreshing}
          hitSlop={8}
          onPress={() => void refresh()}
        >
          <Text style={styles.refresh}>{refreshing ? 'Refreshing…' : 'Refresh'}</Text>
        </Pressable>
      </View>

      {/* Grid */}
      <ChannelGrid
        channels={channels}
        loading={loading}
        error={error}
        stale={stale}
        refreshing={refreshing}
        onRefresh={refresh}
        onChannelPress={handleChannelPress}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...Typography.body,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontSize: 15,
  },
  refresh: {
    ...Typography.caption,
    color: Colors.accent,
  },
  tagline: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
});
