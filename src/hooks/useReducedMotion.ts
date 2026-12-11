import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Tracks the OS "reduce motion" preference and updates when it changes.
 */
export function useReducedMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;

    function update(enabled: boolean) {
      if (active) setReduceMotion(enabled);
    }
    let preferenceChanged = false;

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        preferenceChanged = true;
        update(enabled);
      },
    );

    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => { if (!preferenceChanged) update(enabled); },
      () => { if (!preferenceChanged) update(false); },
    );

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
