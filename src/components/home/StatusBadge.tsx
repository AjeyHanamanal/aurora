import { StyleSheet, Text, View } from 'react-native';

import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { ChannelStatus } from '@/types';

export function StatusBadge({ status }: { status: ChannelStatus }) {
  const label = status === 'live' ? 'LIVE' : status === 'offline' ? 'OFFLINE' : 'STATUS UNAVAILABLE';

  return (
    <View style={[styles.badge, styles[status]]}>
      {status === 'live' && <View style={styles.dot} />}
      <Text style={[styles.label, status === 'live' ? styles.liveText : styles.dimText]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: 3,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.full,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  live: {
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.45)',
  },
  offline: {
    backgroundColor: 'rgba(100,116,139,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(100,116,139,0.3)',
  },
  unknown: {
    backgroundColor: 'rgba(148,163,184,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: Radii.full,
    backgroundColor: Colors.live,
  },
  label: {
    flexShrink: 1,
    ...Typography.caption,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  liveText: {
    color: Colors.live,
  },
  dimText: {
    color: Colors.textSecondary,
  },
});
