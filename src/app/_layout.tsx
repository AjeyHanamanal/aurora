import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { Colors } from '@/constants/theme';
import '@/global.css';
import { ChannelsProvider } from '@/hooks/ChannelsContext';

void SplashScreen.preventAutoHideAsync();

SplashScreen.setOptions({
  duration: 400,
  fade: true,
});

const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: Colors.background,
    card: Colors.surface,
    primary: Colors.accent,
    text: Colors.textPrimary,
    border: Colors.cardBorder,
    notification: Colors.live,
  },
};

export default function RootLayout() {
  return (
    <ThemeProvider value={navigationTheme}>
      {/*
        ChannelsProvider sits outside the navigator so both the splash screen
        (index route) and the home screen share the same fetch result without
        issuing duplicate API requests.
      */}
      <ChannelsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
          }}
        >
          <Stack.Screen
            name="index"
            options={{
              animation: 'none',
              gestureEnabled: false,
            }}
          />
          <Stack.Screen
            name="home"
            options={{
              animation: 'fade',
              gestureEnabled: true,
            }}
          />
        </Stack>
      </ChannelsProvider>
    </ThemeProvider>
  );
}
