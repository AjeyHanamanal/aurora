
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { useReducedMotion } from '@/hooks/useReducedMotion';

import { advanceStellarClock, mayAnimate, STELLAR } from './stellarMotion';

function isForeground() {
  return (AppState.currentState ?? 'active') === 'active';
}

function subscribeToAppState(notify: () => void) {
  const subscription = AppState.addEventListener('change', notify);
  return () => subscription?.remove();
}

export function useStellarClock(ready: boolean, focused: boolean) {
  const reduced = useReducedMotion();
  const foreground = useSyncExternalStore(subscribeToAppState, isForeground, () => false);
  const [paused, setPaused] = useState(false);
  const [allowStarMotion, setAllowStarMotion] = useState(false);
  const staticStars = Platform.OS !== 'web' && reduced !== false && !allowStarMotion;
  const elapsed = useSharedValue(0);
  const introTime = useSharedValue(0);
  const frame = useFrameCallback(useCallback(({ timeSincePreviousFrame: delta }) => {
    'worklet';
    elapsed.set(advanceStellarClock(elapsed.get(), delta));
    const intro = introTime.get();
    if (intro < STELLAR.dispersalEnd) {
      introTime.set(Math.min(advanceStellarClock(intro, delta), STELLAR.dispersalEnd));
    }
  }, [elapsed, introTime]), false);

  useFocusEffect(useCallback(() => {
    introTime.set(0);
    return () => {
      frame.setActive(false);
      setPaused(false);
    };
  }, [frame, introTime]));

  useEffect(() => {
    if (focused && (reduced || paused)) introTime.set(STELLAR.dispersalEnd);
    if (!mayAnimate(ready, focused, foreground, staticStars, paused)) return;

    frame.setActive(true);
    return () => frame.setActive(false);
  }, [focused, foreground, frame, introTime, paused, ready, reduced, staticStars]);

  const brandTime = useDerivedValue(() => Math.min(introTime.get(), STELLAR.introEnd));

  const showFinal = reduced === true || paused;
  return {
    elapsed,
    introTime,
    brandTime,
    still: staticStars,
    showFinal,
    canPause: Platform.OS !== 'web' && reduced !== null,
    staticStars,
    paused,
    togglePause: () => {
      if (staticStars) {
        setAllowStarMotion(true);
        setPaused(false);
      } else {
        setPaused((current) => !current);
      }
    },
  };
}
