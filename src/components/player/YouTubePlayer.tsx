import Constants from 'expo-constants';
import { useMemo } from 'react';
import { Platform } from 'react-native';
import { WebView } from 'react-native-webview';

import { playerDocument, readPlayerMessage, type PlayerProps } from './playerDocument';

export function YouTubePlayer(props: PlayerProps) {
  const identifier = Platform.OS === 'android' ? Constants.expoConfig?.android?.package
    : Constants.expoConfig?.ios?.bundleIdentifier;
  const origin = `https://${identifier ?? 'com.aurorastream.app'}`;
  const source = useMemo(() => ({
    html: playerDocument(props.videoId, origin), baseUrl: `${origin}/`,
  }), [origin, props.videoId]);

  return (
    <WebView
      source={source}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={(request) => !request.isTopFrame ||
        request.url === 'about:blank' || request.url === `${origin}/` ||
        request.url.startsWith('https://www.youtube.com/embed/')}
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      mixedContentMode="never"
      javaScriptCanOpenWindowsAutomatically={false}
      onMessage={(event) => {
        try { readPlayerMessage(JSON.parse(event.nativeEvent.data), props); } catch { /* Ignore malformed messages. */ }
      }}
      onError={() => props.onError(0)}
      style={{ flex: 1, backgroundColor: '#000' }}
    />
  );
}
