import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Colors } from '@/constants/theme';

type LoadingRingProps = {
  size?: number;
  /** When true, show a static arc and skip rotation. */
  reduceMotion?: boolean;
};

const STROKE = 3.25;
const TICKS = 12;

/**
 * Neon cyan arc on a dark circular track.
 * Rotation is a native-driver transform and is stopped on unmount.
 */
export function LoadingRing({ size = 68, reduceMotion = false }: LoadingRingProps) {
  const [rotation] = useState(() => new Animated.Value(0));
  const center = size / 2;
  const radius = size * 0.34;
  const circumference = 2 * Math.PI * radius;
  const arcLength = circumference * 0.26;

  useEffect(() => {
    if (reduceMotion) {
      rotation.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    loop.start();

    return () => {
      loop.stop();
      rotation.stopAnimation();
    };
  }, [reduceMotion, rotation]);

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View
      style={[styles.wrap, { width: size, height: size }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
    >
      <View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: size * 0.86,
            height: size * 0.86,
            borderRadius: size,
          },
        ]}
      />

      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius + 8}
          stroke={Colors.accent}
          strokeWidth={1}
          fill="none"
          opacity={0.22}
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={Colors.splashTrack}
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={center}
          cy={center}
          r={radius - 7}
          stroke={Colors.cardBorder}
          strokeWidth={1}
          fill="none"
          opacity={0.55}
          strokeDasharray="1.5 5"
        />
        {Array.from({ length: TICKS }, (_, index) => {
          const angle = (index / TICKS) * Math.PI * 2 - Math.PI / 2;
          const orbit = radius + 8;
          const major = index % 3 === 0;
          return (
            <Circle
              key={index}
              cx={center + Math.cos(angle) * orbit}
              cy={center + Math.sin(angle) * orbit}
              r={major ? 1.5 : 0.85}
              fill={Colors.cyanGlow}
              opacity={major ? 0.75 : 0.35}
            />
          );
        })}
      </Svg>

      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin }] }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={Colors.cyanGlow}
            strokeWidth={STROKE + 2.5}
            fill="none"
            strokeDasharray={`${arcLength} ${circumference - arcLength}`}
            strokeLinecap="round"
            opacity={0.28}
            transform={`rotate(-90 ${center} ${center})`}
          />
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={Colors.cyanGlow}
            strokeWidth={STROKE}
            fill="none"
            strokeDasharray={`${arcLength} ${circumference - arcLength}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    backgroundColor: 'rgba(34, 211, 238, 0.05)',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 3,
  },
});
