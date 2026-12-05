/**
 * Channel card — the primary tile in the 2×3 home grid.
 *
 * Visual hierarchy:
 *  - Top: thumbnail (live video thumbnail when live, channel thumbnail as fallback).
 *  - Bottom strip: channel name, status badge, viewer count, live title.
 *
 * Accessibility: entire card is a button with a descriptive label.
 */

import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { StatusBadge } from '@/components/home/StatusBadge';
import { ViewerCount } from '@/components/home/ViewerCount';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { channelThumbnails, confirmedStatus, liveViewerCount } from '@/services/channelPresentation';
import type { ApiChannel } from '@/types';

interface ChannelCardProps {
  channel: ApiChannel;
  onPress?: (channel: ApiChannel) => void;
}

function Thumbnail({ sources, initial }: { sources: string[]; initial: string }) {
  const [index, setIndex] = useState(0);
  const uri = sources[index];

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={styles.thumbnail}
        contentFit="cover"
        transition={200}
        recyclingKey={uri}
        onError={() => setIndex(index + 1)}
      />
    );
  }

  return (
    <View style={styles.thumbnailPlaceholder}>
      <Text style={styles.placeholderInitial}>{initial}</Text>
    </View>
  );
}

export function ChannelCard({ channel, onPress }: ChannelCardProps) {
  const sources = channelThumbnails(channel);
  const status = confirmedStatus(channel);
  const isLive = status === 'live';
  const viewers = liveViewerCount(channel);
  const name = channel.name?.trim() || channel.youtubeHandle;
  const title = isLive ? channel.liveTitle : null;
  const label = [
    name,
    title,
    status === 'unknown' ? 'Status unavailable' : status.toUpperCase(),
    viewers === null ? null : `${viewers} viewers`,
  ].filter(Boolean).join(', ');

  return (
    <TouchableOpacity
      activeOpacity={0.78}
      style={styles.card}
      onPress={() => onPress?.(channel)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {/* Thumbnail */}
      <View style={styles.thumbnailWrapper}>
        <Thumbnail key={JSON.stringify(sources)} sources={sources} initial={name[0].toUpperCase()} />

        {/* LIVE badge overlay on thumbnail */}
        {isLive && (
          <View style={styles.liveBadgeOverlay} pointerEvents="none">
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.livePillText}>LIVE</Text>
            </View>
          </View>
        )}
      </View>

      {/* Info strip */}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          {sources.length > 1 && (
            <View style={styles.avatar}>
              <Thumbnail key={sources[1]} sources={sources.slice(1)} initial="" />
            </View>
          )}
          <Text style={styles.channelName} numberOfLines={1}>
            {name}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <StatusBadge status={status} />
          <ViewerCount count={viewers} />
        </View>

        {title ? (
          <Text style={styles.liveTitle} numberOfLines={2}>
            {title}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    overflow: 'hidden',
  },
  thumbnailWrapper: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: Colors.midnight,
    position: 'relative',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  thumbnailPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.sapphire,
  },
  placeholderInitial: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.accent,
    opacity: 0.7,
  },
  liveBadgeOverlay: {
    position: 'absolute',
    top: Spacing.xs,
    left: Spacing.xs,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: Spacing.xs + 2,
    borderRadius: Radii.full,
    backgroundColor: Colors.live,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: Radii.full,
    backgroundColor: '#fff',
  },
  livePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.6,
  },
  info: {
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 16,
    height: 16,
    marginRight: Spacing.xs,
    borderRadius: 8,
    overflow: 'hidden',
  },
  channelName: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
    fontSize: 13,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  liveTitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
});
