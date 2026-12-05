import { StyleSheet, Text, View } from 'react-native';

import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

type LiveStatusBadgeProps = {
  liveCount: number | null;
  unavailable: boolean;
};

export function LiveStatusBadge({ liveCount, unavailable }: LiveStatusBadgeProps) {
  const label = liveCount !== null
    ? `${liveCount} LIVE ${liveCount === 1 ? 'CHANNEL' : 'CHANNELS'} NOW`
    : unavailable ? 'LIVE STATUS UNAVAILABLE' : 'CHECKING LIVE CHANNELS';

  return (
    <View style={styles.badge} accessibilityRole="text" accessibilityLabel={label}>
      <View style={styles.dotHalo}>
        <View style={styles.dot} />
      </View>
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '100%',
    gap: Spacing.sm,
    paddingVertical: 7,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.full,
    backgroundColor: Colors.glassFill,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  dotHalo: {
    width: 14,
    height: 14,
    borderRadius: Radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.22)',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: Radii.full,
    backgroundColor: Colors.live,
  },
  label: {
    ...Typography.caption,
    flexShrink: 1,
    color: Colors.textPrimary,
    fontWeight: '600',
    letterSpacing: 1.05,
    textTransform: 'uppercase',
  },
});
