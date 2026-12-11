import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WelcomeLogo } from '@/components/splash/WelcomeLogo';
import { getLiveStatusLabel, LiveStatusBadge } from '@/components/splash/LiveStatusBadge';
import { SplashBackground } from '@/components/splash/SplashBackground';
import { revealProgress, STELLAR } from '@/components/splash/stellarMotion';
import { useStellarClock } from '@/components/splash/useStellarClock';
import { welcomeLayout } from '@/constants/responsiveLayout';
import { Spacing, Typography } from '@/constants/theme';
import { useChannels } from '@/hooks/useChannels';
import { useClientReady } from '@/hooks/useClientReady';
import { useResponsiveWindow } from '@/hooks/useResponsiveWindow';

export function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useResponsiveWindow();
  const ready = useClientReady();
  const focused = useIsFocused();
  const opening = useRef(false);
  const { elapsed, introTime, brandTime, still, showFinal, canPause, staticStars, paused, togglePause } = useStellarClock(ready, focused);
  const { verifiedLiveCount, initialised, statusAvailable } = useChannels();
  const { logoSize, wordmarkWidth, padding } = welcomeLayout(
    width - (ready ? insets.left + insets.right : 0),
    height - (ready ? insets.top + insets.bottom : 0),
    fontScale,
  );
  const status = {
    liveCount: statusAvailable ? verifiedLiveCount : null,
    unavailable: initialised && !statusAvailable,
  };

  const logoReveal = useAnimatedStyle(() => {
    const amount = showFinal ? 1 : revealProgress(brandTime.get(), 0, STELLAR.pnsStart);
    return { opacity: amount, transform: [{ scale: 0.9 + 0.1 * amount }] };
  });
  const detailsReveal = useAnimatedStyle(() => ({
    opacity: showFinal ? 1 : revealProgress(brandTime.get(), STELLAR.sweepStart, STELLAR.introEnd),
  }));

  useFocusEffect(useCallback(() => {
    opening.current = false;
  }, []));

  function openChannels() {
    if (!focused || opening.current) return;
    opening.current = true;
    router.navigate('/home');
  }

  useEffect(() => {
    if (Platform.OS === 'android' || Platform.OS === 'ios') ExpoSplashScreen.hide();
  }, []);

  return (
    <View style={styles.root}>
      {ready && <SplashBackground width={width} height={height} elapsed={elapsed} introTime={introTime} still={still} />}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="never"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'PNS Media. Ten Channels. One Experience. ' + getLiveStatusLabel(status) + '. Tap to Continue'}
          onPress={openChannels}
          style={[
            styles.content,
            {
              paddingTop: (ready ? insets.top : 0) + padding,
              paddingBottom: (ready ? insets.bottom : 0) + padding,
              paddingLeft: (ready ? insets.left : 0) + padding,
              paddingRight: (ready ? insets.right : 0) + padding,
            },
          ]}
        >
          <View style={styles.brandGroup}>
            <View style={[styles.identity, { width: wordmarkWidth }]}>
              <Animated.View style={logoReveal}>
                <WelcomeLogo width={Math.min(logoSize * 1.65, wordmarkWidth)} />
              </Animated.View>
              <Animated.Text style={[styles.tagline, detailsReveal]}>Ten Channels. One Experience.</Animated.Text>
              <Animated.View style={[styles.badge, detailsReveal]}>
                <LiveStatusBadge {...status} />
              </Animated.View>
            </View>
          </View>

          <Text style={styles.instruction}>Tap to Continue</Text>
        </Pressable>
      </ScrollView>
      {canPause && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={staticStars ? 'Enable star animation' : paused ? 'Resume star animation' : 'Pause star animation'}
          onPress={togglePause}
          style={[styles.motionControl, { top: (ready ? insets.top : 0) + Spacing.xs, right: padding }]}
        >
          <Text style={styles.motionLabel}>{staticStars ? 'Enable stars' : paused ? 'Resume stars' : 'Pause stars'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: STELLAR.background },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, gap: Spacing.sm },
  brandGroup: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  identity: { alignItems: 'center', gap: Spacing.sm, flexShrink: 1 },
  motionControl: {
    position: 'absolute',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing.sm,
  },
  motionLabel: { ...Typography.caption, color: '#E2E8F0' },
  badge: { maxWidth: '100%' },
  tagline: {
    ...Typography.caption,
    color: '#E2E8F0',
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  instruction: {
    ...Typography.body,
    fontWeight: '600',
    color: '#FFE500',
    textAlign: 'center',
    paddingVertical: Spacing.sm,
  },
});
