import { StyleSheet, Text, View } from 'react-native';

import { MAX_CONFIGURED_CHANNELS } from '@/config/channels';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

type LiveStatusBadgeProps = {
  /**
   * Verified live channel count from the backend.
   * Leave null until a real result exists — never invent counts.
   */
  liveCount?: number | null;
  /** Override the default checking label. */
  checkingLabel?: string;
};

/**
 * Glass-style status chip under the wordmark.
 * Splash shows a checking state. A numeric label is used only when a
 * verified count is passed in later (capped at the configured maximum).
 */
export function LiveStatusBadge({
  liveCount = null,
  checkingLabel = 'CHECKING LIVE CHANNELS',
}: LiveStatusBadgeProps) {
  const hasVerifiedCount = typeof liveCount === 'number' && Number.isFinite(liveCount) && liveCount >= 0;

  const label = hasVerifiedCount
    ? `${Math.min(liveCount, MAX_CONFIGURED_CHANNELS)} OF ${MAX_CONFIGURED_CHANNELS} LIVE`
    : checkingLabel;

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
