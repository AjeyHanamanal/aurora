import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

type SplashBackgroundProps = {
  /** Extra opacity multiplier for fade-in (0–1). */
  opacity?: number;
};

type StarSpec = {
  x: number;
  y: number;
  r: number;
  opacity: number;
};

/** Deterministic star field. Upper sky is denser; nothing is random at runtime. */
const STARS: readonly StarSpec[] = [
  { x: 0.08, y: 0.06, r: 1.15, opacity: 0.7 },
  { x: 0.18, y: 0.11, r: 0.7, opacity: 0.4 },
  { x: 0.31, y: 0.07, r: 0.85, opacity: 0.5 },
  { x: 0.46, y: 0.09, r: 0.55, opacity: 0.38 },
  { x: 0.62, y: 0.05, r: 1.2, opacity: 0.62 },
  { x: 0.74, y: 0.12, r: 0.65, opacity: 0.36 },
  { x: 0.88, y: 0.08, r: 1.05, opacity: 0.58 },
  { x: 0.95, y: 0.18, r: 0.7, opacity: 0.32 },
  { x: 0.12, y: 0.2, r: 0.6, opacity: 0.3 },
  { x: 0.27, y: 0.18, r: 0.9, opacity: 0.42 },
  { x: 0.55, y: 0.16, r: 0.5, opacity: 0.28 },
  { x: 0.81, y: 0.22, r: 0.8, opacity: 0.34 },
  { x: 0.06, y: 0.34, r: 0.75, opacity: 0.26 },
  { x: 0.22, y: 0.4, r: 0.5, opacity: 0.2 },
  { x: 0.92, y: 0.36, r: 0.85, opacity: 0.28 },
  { x: 0.7, y: 0.32, r: 0.45, opacity: 0.22 },
  { x: 0.15, y: 0.58, r: 0.55, opacity: 0.16 },
  { x: 0.84, y: 0.64, r: 0.6, opacity: 0.14 },
  { x: 0.4, y: 0.72, r: 0.4, opacity: 0.12 },
  { x: 0.58, y: 0.84, r: 0.45, opacity: 0.1 },
  { x: 0.1, y: 0.78, r: 0.5, opacity: 0.12 },
  { x: 0.93, y: 0.8, r: 0.55, opacity: 0.14 },
];

/**
 * Full-screen sapphire to midnight to near-black field, with a soft
 * radial bloom behind the logo and small glowing stars.
 */
export function SplashBackground({ opacity = 1 }: SplashBackgroundProps) {
  const { width, height } = useWindowDimensions();
  const bloomRadius = Math.max(width, height) * 0.46;

  return (
    <View style={[styles.root, { opacity }]} pointerEvents="none">
      <LinearGradient
        colors={[Colors.sapphire, Colors.midnight, Colors.background, Colors.nearBlack]}
        locations={[0, 0.38, 0.7, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="splashLogoBloom" cx="50%" cy="40%" rx="46%" ry="30%">
            <Stop offset="0%" stopColor={Colors.accent} stopOpacity={0.22} />
            <Stop offset="32%" stopColor={Colors.royalBlue} stopOpacity={0.2} />
            <Stop offset="68%" stopColor={Colors.sapphire} stopOpacity={0.05} />
            <Stop offset="100%" stopColor={Colors.nearBlack} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Circle cx={width * 0.5} cy={height * 0.4} r={bloomRadius} fill="url(#splashLogoBloom)" />

        {STARS.map((star) => {
          const cx = width * star.x;
          const cy = height * star.y;
          return (
            <Circle
              key={`halo-${star.x}-${star.y}`}
              cx={cx}
              cy={cy}
              r={star.r * 3.2}
              fill={Colors.accent}
              opacity={star.opacity * 0.22}
            />
          );
        })}

        {STARS.map((star) => (
          <Circle
            key={`star-${star.x}-${star.y}`}
            cx={width * star.x}
            cy={height * star.y}
            r={star.r}
            fill={star.opacity > 0.5 ? '#F8FAFC' : Colors.cyanGlow}
            opacity={star.opacity}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
  },
});
