import { SplashScreen } from '@/screens/SplashScreen';

/**
 * Launch route: animated branded splash.
 * Navigates to `/home` via `router.replace` so Android back cannot reopen it.
 */
export default function SplashRoute() {
  return <SplashScreen />;
}
