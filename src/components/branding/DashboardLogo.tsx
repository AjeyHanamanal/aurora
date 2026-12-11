
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const interval = 4000;
const flipDuration = 700;
const logo = require('@/assets/images/pns-logo-transparent.png');
const portrait = require('@/assets/images/swamiji.jpeg');

function faceStyle(time: number, portraitFace: boolean) {
  'worklet';
  const slot = Math.floor(time / interval) % 2;
  const offset = time % interval;
  const progress = Math.min(1, offset / flipDuration);
  const eased = progress * progress * (3 - 2 * progress);
  const outgoing = portraitFace === (slot === 1);
  const visible = outgoing ? progress < 0.5 : progress >= 0.5;
  const angle = (outgoing ? eased : eased - 1) * 180;

  return {
    opacity: visible ? 1 : 0,
    transform: [{ perspective: 150 }, { rotateY: angle + 'deg' }],
  };
}

export function DashboardLogo() {
  const time = useSharedValue(0);
  const front = useAnimatedStyle(() => faceStyle(time.get(), false));
  const back = useAnimatedStyle(() => faceStyle(time.get(), true));

  useFocusEffect(useCallback(() => {
    time.set(0);
    time.set(withDelay(interval, withRepeat(
      withTiming(2 * interval, { duration: 2 * interval, easing: Easing.linear, reduceMotion: ReduceMotion.Never }),
      -1,
      false,
      undefined,
      ReduceMotion.Never,
    ), ReduceMotion.Never));
    return () => cancelAnimation(time);
  }, [time]));

  return (
    <View style={styles.frame} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="PNS Media">
      <Animated.View style={[StyleSheet.absoluteFill, front]}>
        <Image source={logo} contentFit="contain" style={styles.image} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, back]}>
        <Image source={portrait} contentFit="cover" style={[styles.image, styles.portrait]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 78, height: 55, flexShrink: 0 },
  image: { width: '100%', height: '100%' },
  portrait: { alignSelf: 'center', width: 55, borderRadius: 7 },
});
