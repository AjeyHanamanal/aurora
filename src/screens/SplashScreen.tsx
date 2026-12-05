import { useRouter } from 'expo-router';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Animated, BackHandler, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuroraLogo } from '@/components/branding/AuroraLogo';
import { BrandWordmark } from '@/components/splash/BrandWordmark';
import { LiveStatusBadge } from '@/components/splash/LiveStatusBadge';
import { LoadingRing } from '@/components/splash/LoadingRing';
import { SplashBackground } from '@/components/splash/SplashBackground';
import { Colors, Spacing, SPLASH_DURATION_MS } from '@/constants/theme';
import { useChannels } from '@/hooks/useChannels';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Animated branded splash. Distinct from the native Expo launch splash,
 * which is hidden as this screen mounts.
 *
 * Navigation is timer-based and does not wait on the network — the
 * ~1.8 s duration allows the ChannelsProvider to begin its first fetch
 * in the background. The live count badge updates if the fetch resolves
 * before navigation fires.
 */
export function SplashScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();

  // Read from the shared context — no additional fetch here.
  const { verifiedLiveCount, initialised, statusAvailable } = useChannels();

  const [bgOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [logoOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [logoScale] = useState(() => new Animated.Value(reduceMotion ? 1 : 0.94));
  const [titleOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [titleTranslate] = useState(() => new Animated.Value(reduceMotion ? 0 : 10));
  const [badgeOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [ringOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  const logoSize = Math.round(Math.min(Math.max(width * 0.34, 108), height * 0.22, 150));
  const wordmarkWidth = Math.min(width - Spacing.lg * 2, 420);
  const ringSize = Math.round(Math.min(Math.max(width * 0.16, 58), 76));

  // Prevent Android hardware back from reopening the splash
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, []);

  // Timer-based navigation — does not block on network
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) {
        router.replace('/home');
      }
    }, SPLASH_DURATION_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router]);

  // Hide the native Expo splash screen
  useEffect(() => {
    void ExpoSplashScreen.hideAsync().catch(() => {
      // Already hidden, or unavailable in this runtime.
    });
  }, []);

  // Animate in
  useEffect(() => {
    if (reduceMotion) {
      bgOpacity.setValue(1);
      logoOpacity.setValue(1);
      logoScale.setValue(1);
      titleOpacity.setValue(1);
      titleTranslate.setValue(0);
      badgeOpacity.setValue(1);
      ringOpacity.setValue(1);
      return;
    }

    const intro = Animated.parallel([
      reveal(bgOpacity, 360, 0),
      reveal(logoOpacity, 480, 120),
      slide(logoScale, 1, 520, 120),
      reveal(titleOpacity, 400, 360),
      slide(titleTranslate, 0, 400, 360),
      reveal(badgeOpacity, 300, 620),
      reveal(ringOpacity, 280, 820),
    ]);

    intro.start();

    return () => {
      intro.stop();
      bgOpacity.stopAnimation();
      logoOpacity.stopAnimation();
      logoScale.stopAnimation();
      titleOpacity.stopAnimation();
      titleTranslate.stopAnimation();
      badgeOpacity.stopAnimation();
      ringOpacity.stopAnimation();
    };
  }, [
    badgeOpacity,
    bgOpacity,
    logoOpacity,
    logoScale,
    reduceMotion,
    ringOpacity,
    titleOpacity,
    titleTranslate,
  ]);

  return (
    <View style={styles.root} accessibilityLabel="Aurora Stream splash screen">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: bgOpacity }]}>
        <SplashBackground />
      </Animated.View>

      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.md,
            paddingBottom: insets.bottom + Spacing.lg,
          },
        ]}
      >
        <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }] }}>
          <AuroraLogo size={logoSize} />
        </Animated.View>

        <Animated.View
          style={[
            styles.wordmark,
            { opacity: titleOpacity, transform: [{ translateY: titleTranslate }] },
          ]}
        >
          <BrandWordmark width={wordmarkWidth} />
        </Animated.View>

        <Animated.View style={[styles.badge, { opacity: badgeOpacity }]}>
          <LiveStatusBadge
            liveCount={statusAvailable ? verifiedLiveCount : null}
            unavailable={initialised && !statusAvailable}
          />
        </Animated.View>

        <Animated.View style={[styles.ring, { opacity: ringOpacity }]}>
          <LoadingRing size={ringSize} reduceMotion={reduceMotion} />
        </Animated.View>
      </View>
    </View>
  );
}

function reveal(value: Animated.Value, duration: number, delay: number) {
  return Animated.sequence([
    Animated.delay(delay),
    Animated.timing(value, {
      toValue: 1,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }),
  ]);
}

function slide(value: Animated.Value, toValue: number, duration: number, delay: number) {
  return Animated.sequence([
    Animated.delay(delay),
    Animated.timing(value, {
      toValue,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }),
  ]);
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.nearBlack,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  wordmark: {
    marginTop: Spacing.xl,
  },
  badge: {
    marginTop: Spacing.lg,
  },
  ring: {
    marginTop: Spacing.xxl,
  },
});
