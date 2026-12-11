import { useId } from 'react';
import { View } from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  Polygon,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import { Colors } from '@/constants/theme';

type AuroraLogoProps = {
  /** Rendered width and height in density-independent pixels. */
  size?: number;
  accessibilityLabel?: string;
};

const VIEW = 200;

/** Right-pointing play triangle. Bounding box is centered in the view. */
const OUTER: readonly (readonly [number, number])[] = [
  [34, 28],
  [34, 172],
  [174, 100],
];

const CX = OUTER.reduce((sum, point) => sum + point[0], 0) / OUTER.length;
const CY = OUTER.reduce((sum, point) => sum + point[1], 0) / OUTER.length;

function trianglePoints(scale: number): string {
  return OUTER.map(([x, y]) => {
    const px = CX + (x - CX) * scale;
    const py = CY + (y - CY) * scale;
    return `${px.toFixed(2)},${py.toFixed(2)}`;
  }).join(' ');
}

/**
 * Scalable triangular play mark. Nested rounded outlines use metallic
 * silver and blue strokes with an electric cyan core. Vector only —
 * no network asset.
 */
export function AuroraLogo({
  size = 128,
  accessibilityLabel = 'PNS Media',
}: AuroraLogoProps) {
  const id = useId();
  const outer = `${id}-outer`;
  const metal = `${id}-metal`;
  const play = `${id}-play`;
  const glow = `${id}-glow`;
  return (
    <View accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width={size} height={size} viewBox={`0 0 ${VIEW} ${VIEW}`}>
        <Defs>
          <LinearGradient id={outer} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#F8FAFC" />
            <Stop offset="38%" stopColor={Colors.metallicSilver} />
            <Stop offset="70%" stopColor={Colors.metallicBlue} />
            <Stop offset="100%" stopColor={Colors.royalBlue} />
          </LinearGradient>
          <LinearGradient id={metal} x1="100%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={Colors.cyanGlow} />
            <Stop offset="48%" stopColor="#F8FAFC" />
            <Stop offset="100%" stopColor={Colors.metallicBlue} />
          </LinearGradient>
          <LinearGradient id={play} x1="0%" y1="0%" x2="80%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="45%" stopColor={Colors.cyanGlow} />
            <Stop offset="100%" stopColor={Colors.accent} />
          </LinearGradient>
          <RadialGradient id={glow} cx="46%" cy="50%" rx="38%" ry="38%">
            <Stop offset="0%" stopColor={Colors.cyanGlow} stopOpacity={0.72} />
            <Stop offset="45%" stopColor={Colors.accent} stopOpacity={0.22} />
            <Stop offset="100%" stopColor={Colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Polygon points={trianglePoints(1.08)} fill={`url(#${glow})`} />

        <Polygon
          points={trianglePoints(1)}
          fill="none"
          stroke={`url(#${outer})`}
          strokeWidth={7}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Polygon
          points={trianglePoints(0.76)}
          fill="none"
          stroke={`url(#${metal})`}
          strokeWidth={4.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Polygon
          points={trianglePoints(0.56)}
          fill="rgba(103, 232, 249, 0.08)"
          stroke={Colors.cyanGlow}
          strokeWidth={2.6}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.95}
        />

        <Polygon points={trianglePoints(0.34)} fill={`url(#${play})`} />
        <Polygon
          points={trianglePoints(0.34)}
          fill="none"
          stroke="#E0F2FE"
          strokeWidth={1.4}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.85}
        />
      </Svg>
    </View>
  );
}
