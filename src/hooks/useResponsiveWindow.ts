import { useWindowDimensions } from 'react-native';
import { useClientReady } from './useClientReady';

const INITIAL_WINDOW = { width: 390, height: 844, fontScale: 1, scale: 1 };

export function useResponsiveWindow() {
  const window = useWindowDimensions();
  const ready = useClientReady();
  return ready ? window : INITIAL_WINDOW;
}
