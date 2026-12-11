import { Image } from 'expo-image';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Colors } from '@/constants/theme';

export function ChannelAvatar({ url, name, size }: { url: string | null; name: string; size: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <View style={{
      width: size, height: size, borderRadius: size / 2, overflow: 'hidden',
      backgroundColor: Colors.sapphire, alignItems: 'center', justifyContent: 'center',
    }}>
      {url && url !== failedUrl ? (
        <Image source={url} style={{ width: '100%', height: '100%' }}
          contentFit="contain" onError={() => setFailedUrl(url)} />
      ) : (
        <Text style={{ color: Colors.textPrimary }}>{Array.from(name)[0] ?? '•'}</Text>
      )}
    </View>
  );
}
