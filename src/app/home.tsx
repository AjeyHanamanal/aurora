import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { DashboardLogo } from '@/components/branding/DashboardLogo';
import { ChannelGrid } from '@/components/home/ChannelGrid';
import { SettingsSheet } from '@/components/home/SettingsSheet';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useChannels } from '@/hooks/useChannels';
import { useResponsiveWindow } from '@/hooks/useResponsiveWindow';

function returnToWelcome() {
  router.dismissTo('/');
}

export default function HomeScreen() {
  const { channels, loading, stale, error, refreshing, refresh } = useChannels();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gridVersion, setGridVersion] = useState(0);
  const { width, fontScale } = useResponsiveWindow();
  const insets = useSafeAreaInsets();
  const compactHeader = width - insets.left - insets.right < 460 * Math.max(fontScale, 1);
  const blessing = (
    <Text style={[styles.blessing, compactHeader ? styles.blessingCompact : styles.blessingInline]}>
      {'With the blessings of\nSri Sri Dr. Prakashanatha Swamiji.'}
    </Text>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <View style={[styles.headerContent, compactHeader && styles.headerCompact]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to welcome"
            onPress={returnToWelcome}
            style={({ pressed }) => [styles.control, compactHeader && styles.controlCompact, pressed && styles.pressed]}
          >
            <Icon name="back" />
          </Pressable>
          <DashboardLogo />
          {blessing}
        </View>
      </View>

      <ChannelGrid
        key={gridVersion}
        channels={channels}
        loading={loading}
        error={error}
        stale={stale}
        refreshing={refreshing}
        onRefresh={refresh}
        onChannelPress={(id) => router.navigate({ pathname: '/channel/[id]', params: { id } })}
      />

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          accessibilityState={{ expanded: settingsOpen }}
          onPress={() => setSettingsOpen(true)}
          style={({ pressed }) => [styles.control, pressed && styles.pressed]}
        >
          <Icon name="settings" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Home"
          accessibilityHint="Returns to the welcome screen"
          onPress={returnToWelcome}
          style={({ pressed }) => [styles.control, styles.homeButton, pressed && styles.pressed]}
        >
          <Icon name="home" />
          <Text style={styles.controlLabel}>Home</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh dashboard"
          accessibilityState={{ busy: refreshing }}
          onPress={() => {
            setGridVersion((version) => version + 1);
            void refresh();
          }}
          style={({ pressed }) => [styles.control, pressed && styles.pressed]}
        >
          {refreshing ? <ActivityIndicator color={Colors.accent} /> : <Icon name="refresh" />}
        </Pressable>
      </View>
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </SafeAreaView>
  );
}

const iconPaths = {
  back: 'M19 12H5m7-7-7 7 7 7',
  home: 'm3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9',
  settings: 'M10 3h4l.5 2.3 1.5.9 2.3-.7 2 3.5-1.7 1.6v1.8l1.7 1.6-2 3.5-2.3-.7-1.5.9L14 20h-4l-.5-2.3-1.5-.9-2.3.7-2-3.5 1.7-1.6v-1.8L3.7 9l2-3.5 2.3.7 1.5-.9L10 3Z M15 11.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  refresh: 'M20 4v5h-5M20 9a8 8 0 1 0 .3 5',
};

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
      <Path d={iconPaths[name]} fill="none" stroke={Colors.accent} strokeWidth={1.8}
        strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { borderBottomWidth: 1, borderBottomColor: Colors.cardBorder },
  headerContent: {
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.sm,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  headerCompact: { gap: Spacing.xs, paddingLeft: 0 },
  blessing: {
    ...Typography.caption,
    color: Colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
    marginLeft: 'auto',
    flexShrink: 1,
    minWidth: 0,
    paddingVertical: Spacing.xs,
  },
  blessingInline: { maxWidth: '55%' },
  blessingCompact: { letterSpacing: 0, lineHeight: 15 },
  control: {
    minWidth: 48,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    gap: Spacing.xs,
    borderRadius: Radii.md,
  },
  controlCompact: { minWidth: 44, paddingHorizontal: Spacing.xs },
  controlLabel: { ...Typography.caption, fontWeight: '600', color: Colors.accent },
  pressed: { backgroundColor: Colors.sapphire },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorder,
  },
  homeButton: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    paddingHorizontal: Spacing.lg,
  },
});
