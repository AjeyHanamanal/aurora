import { Link } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

const sections = [
  {
    title: 'About Us',
    icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6m0-10h.01',
    body: 'PNS Media brings together ten YouTube channels in one place. Browse live broadcasts and recent uploads, or visit each channel directly on YouTube.',
  },
  {
    title: 'Privacy Policy',
    icon: 'M12 22c5-2 8-6 8-11V5l-8-3-8 3v6c0 5 3 9 8 11Zm-3-10 2 2 4-4',
    body: 'PNS Media requests channel and video information from its server. When the YouTube player loads or you open a YouTube link, your device connects to YouTube. Google’s Privacy Policy describes how Google handles information from those interactions.',
    link: { title: 'Google Privacy Policy', href: 'https://policies.google.com/privacy' },
  },
  {
    title: 'Terms and Conditions',
    icon: 'M6 3h8l4 4v14H6V3Zm8 0v5h4M9 12h6m-6 4h6',
    body: 'PNS Media displays videos through YouTube. YouTube playback and visits to YouTube are subject to YouTube’s Terms of Service.',
    link: { title: 'YouTube Terms of Service', href: 'https://www.youtube.com/t/terms' },
  },
] as const;

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState<(typeof sections)[number] | null>(null);

  return (
    <Modal transparent visible animationType="fade" onRequestClose={selected ? () => setSelected(null) : onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{selected?.title ?? 'Settings'}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}>
              <Text style={styles.link}>Close</Text>
            </Pressable>
          </View>
          <ScrollView>
            {selected ? (
              <View style={styles.details}>
                <Text style={styles.text}>{selected.body}</Text>
                {'link' in selected && <Link href={selected.link.href} style={styles.link}>{selected.link.title}</Link>}
                <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.action}>
                  <Text style={styles.link}>Back to settings</Text>
                </Pressable>
              </View>
            ) : sections.map((section) => (
              <Pressable key={section.title} accessibilityRole="button"
                onPress={() => setSelected(section)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Svg width={22} height={22} viewBox="0 0 24 24" aria-hidden>
                  <Path d={section.icon} fill="none" stroke={Colors.accent} strokeWidth={1.8}
                    strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
                <Text style={styles.text}>{section.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(2,5,15,0.72)', padding: Spacing.md },
  sheet: { width: '100%', maxWidth: 480, maxHeight: '85%', padding: Spacing.md, backgroundColor: Colors.surface,
    borderColor: Colors.cardBorder, borderWidth: 1, borderRadius: Radii.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  title: { ...Typography.body, fontSize: 18, fontWeight: '700', color: Colors.textPrimary, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 48, paddingHorizontal: Spacing.sm,
    borderTopWidth: 1, borderTopColor: Colors.cardBorder },
  details: { gap: Spacing.sm, paddingTop: Spacing.sm },
  text: { ...Typography.body, color: Colors.textPrimary, flexShrink: 1 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.sm, alignSelf: 'flex-start' },
  link: { ...Typography.body, color: Colors.accent },
  pressed: { backgroundColor: Colors.sapphire },
});
