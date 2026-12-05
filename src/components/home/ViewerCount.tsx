import { StyleSheet, Text } from 'react-native';

import { Colors, Typography } from '@/constants/theme';

interface ViewerCountProps {
  count: number | null;
}

/** Formats a viewer count. Returns null when count is unavailable. */
function formatViewers(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M viewers`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K viewers`;
  return `${n} viewers`;
}

export function ViewerCount({ count }: ViewerCountProps) {
  if (count === null || !Number.isFinite(count)) return null;
  return <Text style={styles.text}>{formatViewers(count)}</Text>;
}

const styles = StyleSheet.create({
  text: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
});
