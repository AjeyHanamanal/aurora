import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';

import { Colors } from '@/constants/theme';

type BrandWordmarkProps = {
  /** Maximum width available for the two lines. */
  width: number;
};

/**
 * Stacked AURORA / STREAM wordmark.
 * STREAM uses an SVG metallic cyan gradient; AURORA stays a light system face
 * so wide tracking stays consistent on Android and iOS.
 */
export function BrandWordmark({ width }: BrandWordmarkProps) {
  const target = width * 0.92;
  const auroraSize = Math.round(Math.min(Math.max(target / 7.4, 28), 42));
  const streamSize = Math.round(auroraSize * 0.98);
  const auroraTrack = clampTracking(target, auroraSize, 0.58, auroraSize * 0.34);
  const streamTrack = clampTracking(target, streamSize, 0.66, streamSize * 0.3);
  const streamHeight = Math.round(streamSize * 1.35);

  return (
    <View style={[styles.wrap, { width }]} accessibilityRole="header" accessibilityLabel="Aurora Stream">
      <Text
        style={[
          styles.aurora,
          {
            fontSize: auroraSize,
            lineHeight: Math.round(auroraSize * 1.15),
            letterSpacing: auroraTrack,
          },
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        AURORA
      </Text>

      <Svg width={width} height={streamHeight}>
        <Defs>
          <LinearGradient id="streamMetal" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#F0FDFF" />
            <Stop offset="40%" stopColor={Colors.cyanGlow} />
            <Stop offset="100%" stopColor={Colors.accent} />
          </LinearGradient>
        </Defs>
        <SvgText
          fill={Colors.accent}
          stroke={Colors.accent}
          strokeWidth={5}
          opacity={0.28}
          fontSize={streamSize}
          fontWeight="800"
          letterSpacing={streamTrack}
          textAnchor="middle"
          x={width / 2}
          y={streamSize}
        >
          STREAM
        </SvgText>
        <SvgText
          fill="url(#streamMetal)"
          fontSize={streamSize}
          fontWeight="800"
          letterSpacing={streamTrack}
          textAnchor="middle"
          x={width / 2}
          y={streamSize}
        >
          STREAM
        </SvgText>
      </Svg>
    </View>
  );
}

function clampTracking(targetWidth: number, fontSize: number, charEm: number, maxTrack: number): number {
  const estimated = (targetWidth - fontSize * charEm * 6) / 5;
  return Math.max(1.5, Math.min(estimated, maxTrack));
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
  },
  aurora: {
    color: Colors.textPrimary,
    fontWeight: '200',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});
