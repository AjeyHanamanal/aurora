import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { Colors, Spacing, Typography } from '@/constants/theme';

/**
 * Minimal home placeholder until the channel grid phase.
 */
export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <BrandMark />
        <Text style={styles.title}>Aurora Stream</Text>
        <Text style={styles.tagline}>Six Channels. One Experience.</Text>
        <Text style={styles.devMessage}>Project initialized successfully</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  title: {
    ...Typography.title,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  tagline: {
    ...Typography.tagline,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  devMessage: {
    ...Typography.caption,
    color: Colors.accent,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },
});
