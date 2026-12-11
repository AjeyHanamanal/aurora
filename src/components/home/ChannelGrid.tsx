import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ChannelCard } from '@/components/home/ChannelCard';
import { CHANNEL_GRID_GAP, CHANNEL_GRID_MAX_WIDTH, CHANNEL_GRID_PADDING, channelGridLayout } from '@/constants/responsiveLayout';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { ApiChannel } from '@/types';

interface ChannelGridProps {
  channels: ApiChannel[];
  loading: boolean;
  error: string | null;
  stale: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onChannelPress: (id: string) => void;
}

export function ChannelGrid({ channels, loading, error, stale, refreshing, onRefresh, onChannelPress }: ChannelGridProps) {
  const { width, height, fontScale } = useWindowDimensions();
  const [availableWidth, setAvailableWidth] = useState(0);
  const { columns, cardWidth } = channelGridLayout(width, height, availableWidth, fontScale);

  return (
    <View style={styles.frame} onLayout={(event) => setAvailableWidth(event.nativeEvent.layout.width)}>
      {availableWidth > 0 && (
        <FlatList
          key={columns}
          style={styles.scroll}
          data={channels}
          keyExtractor={(item) => item.id}
          numColumns={columns}
          columnWrapperStyle={styles.row}
          contentContainerStyle={[styles.list, channels.length === 0 && styles.emptyList]}
          contentInsetAdjustmentBehavior="never"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.accent}
              colors={[Colors.accent]}
              progressBackgroundColor={Colors.surface}
            />
          }
          ListEmptyComponent={
            <View style={styles.centred}>
              {loading ? (
                <>
                  <ActivityIndicator size="large" color={Colors.accent} />
                  <Text style={styles.detail}>Loading channels…</Text>
                </>
              ) : (
                <>
                  <Text style={styles.errorText}>{error ? 'Unable to load channels' : 'No channels available'}</Text>
                  {error && <Text style={styles.detail}>{error}</Text>}
                  <Pressable
                    accessibilityRole="button"
                    disabled={refreshing}
                    onPress={onRefresh}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryHint}>{refreshing ? 'Retrying…' : 'Tap to retry'}</Text>
                  </Pressable>
                </>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <View style={{ width: cardWidth }}>
              <ChannelCard channel={item} onPress={() => onChannelPress(item.id)} />
            </View>
          )}
          ListHeaderComponent={
            stale && channels.length > 0 ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>
                  {error ? 'Refresh failed. Showing last known channel information.' : refreshing ? 'Checking channel status…' : 'Showing cached channel information. Live status is unavailable.'}
                </Text>
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, width: '100%', maxWidth: CHANNEL_GRID_MAX_WIDTH, alignSelf: 'center', minWidth: 0 },
  scroll: { flex: 1 },
  list: {
    paddingHorizontal: CHANNEL_GRID_PADDING,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
    gap: CHANNEL_GRID_GAP,
  },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
  row: { gap: CHANNEL_GRID_GAP },
  centred: { alignItems: 'center', paddingHorizontal: Spacing.sm, gap: Spacing.sm },
  errorText: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  detail: { ...Typography.caption, color: Colors.textSecondary, textAlign: 'center' },
  retryButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: Spacing.md },
  retryHint: { ...Typography.body, color: Colors.accent, textDecorationLine: 'underline' },
  errorBanner: {
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderRadius: Radii.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
  },
  errorBannerText: { ...Typography.caption, color: Colors.live, textAlign: 'center' },
});
