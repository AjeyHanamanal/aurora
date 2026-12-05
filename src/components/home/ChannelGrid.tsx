/**
 * 2-column × 3-row channel grid.
 *
 * Uses FlatList for performant rendering. The grid is always exactly 2 columns
 * matching the design spec. numColumns is fixed; layout adapts to screen width.
 */

import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';

import { ChannelCard } from '@/components/home/ChannelCard';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { ApiChannel } from '@/types';

const NUM_COLUMNS = 2;
const COLUMN_GAP = Spacing.sm;
const PADDING_H = Spacing.md;

interface ChannelGridProps {
  channels: ApiChannel[];
  loading: boolean;
  error: string | null;
  stale: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onChannelPress?: (channel: ApiChannel) => void;
}

export function ChannelGrid({
  channels,
  loading,
  error,
  stale,
  refreshing,
  onRefresh,
  onChannelPress,
}: ChannelGridProps) {
  const { width } = useWindowDimensions();
  const cardWidth = (width - PADDING_H * 2 - COLUMN_GAP) / NUM_COLUMNS;

  if (loading && channels.length === 0) {
    return (
      <View style={styles.centred}>
        <ActivityIndicator size="large" color={Colors.accent} />
        <Text style={styles.loadingText}>Loading channels…</Text>
      </View>
    );
  }

  if (channels.length === 0) {
    return (
      <View style={styles.centred}>
        <Text style={styles.errorText}>{error ? 'Unable to load channels' : 'No channels available'}</Text>
        {error && <Text style={styles.errorDetail}>{error}</Text>}
        <Text accessibilityRole="button" style={styles.retryHint} onPress={refreshing ? undefined : onRefresh}>
          {refreshing ? 'Retrying…' : 'Tap to retry'}
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      data={channels}
      keyExtractor={(item) => item.id}
      numColumns={NUM_COLUMNS}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Colors.accent}
          colors={[Colors.accent]}
          progressBackgroundColor={Colors.surface}
        />
      }
      renderItem={({ item }) => (
        <View style={{ width: cardWidth }}>
          <ChannelCard channel={item} onPress={onChannelPress} />
        </View>
      )}
      ListHeaderComponent={
        stale ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>
              {error ? 'Refresh failed. Showing last known channel information.' : 'Some channel information is out of date or awaiting verification.'}
            </Text>
          </View>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: PADDING_H,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xxl,
    gap: COLUMN_GAP,
  },
  row: {
    gap: COLUMN_GAP,
    marginBottom: COLUMN_GAP,
  },
  centred: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  loadingText: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  errorText: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  errorDetail: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  retryHint: {
    ...Typography.body,
    color: Colors.accent,
    marginTop: Spacing.sm,
    textDecorationLine: 'underline',
  },
  errorBanner: {
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderRadius: Radii.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
    marginHorizontal: 0,
  },
  errorBannerText: {
    ...Typography.caption,
    color: Colors.live,
    textAlign: 'center',
  },
});
