import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import '@/global.css';
import { ChannelsProvider } from '@/hooks/ChannelsContext';

export const unstable_settings = { anchor: 'index' };

if (Platform.OS === 'android' || Platform.OS === 'ios') {
  void SplashScreen.preventAutoHideAsync().catch(() => SplashScreen.hide());
  SplashScreen.setOptions({ duration: 400, fade: true });
}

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
      <Head>
        <title>PNS Media</title>
      </Head>
      {/*
        ChannelsProvider sits outside the navigator so both the splash screen
        (index route) and the home screen share the same fetch result without
        issuing duplicate API requests.
      */}
      <ChannelsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            title: 'PNS Media',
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
              animation: 'slide_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen name="channel/[id]" />
        </Stack>
      </ChannelsProvider>
    </ThemeProvider>
  );
}
