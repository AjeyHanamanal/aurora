
import { useSyncExternalStore } from 'react';

const query = '(prefers-reduced-motion: reduce)';

function getPreference() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia(query).matches;
}

function subscribe(notify: () => void) {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const preference = window.matchMedia(query);
  if (typeof preference.addEventListener === 'function') {
    preference.addEventListener('change', notify);
    return () => preference.removeEventListener('change', notify);
  }
  preference.addListener(notify);
  return () => preference.removeListener(notify);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, getPreference, () => null);
}
