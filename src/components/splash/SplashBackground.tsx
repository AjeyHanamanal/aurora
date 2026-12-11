
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedProps, useDerivedValue } from 'react-native-reanimated';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { convergenceAt, createStars, glowAt, sampleStar, STELLAR } from './stellarMotion';

const stars = createStars();
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const batches = Array.from({ length: 2 * STELLAR.opacitySteps }, (_, index) => index);

function atPixel(value: number) {
  'worklet';
  return Math.round(value * 10) / 10;
}

function makePaths(width: number, height: number, time: number, intro: number) {
  'worklet';
  const paths: string[] = [];
  for (let index = 0; index < 2 * STELLAR.opacitySteps; index++) paths.push('');
  const sample = { x: 0, y: 0, alpha: 0, sparkle: 0 };
  const attraction = convergenceAt(intro);
  const scale = Math.max(0.78, Math.min(1.35, Math.min(width, height) / 370));

  for (const star of stars) {
    sampleStar(star, time, attraction, sample);
    const level = Math.min(STELLAR.opacitySteps, Math.round(sample.alpha * 10));
    if (level === 0) continue;
    const batch = (star.gold ? STELLAR.opacitySteps : 0) + level - 1;
    const x = atPixel(sample.x * width);
    const y = atPixel(sample.y * height);
    const r = atPixel(star.size * scale);
    if (star.points) {
      const ray = atPixel(r * (2.2 + 2.5 * sample.sparkle));
      const core = atPixel(r * 0.48);
      paths[batch] += 'M' + x + ',' + atPixel(y - ray) +
        'L' + atPixel(x + core) + ',' + atPixel(y - core) +
        'L' + atPixel(x + ray) + ',' + y +
        'L' + atPixel(x + core) + ',' + atPixel(y + core) +
        'L' + x + ',' + atPixel(y + ray) +
        'L' + atPixel(x - core) + ',' + atPixel(y + core) +
        'L' + atPixel(x - ray) + ',' + y +
        'L' + atPixel(x - core) + ',' + atPixel(y - core) + 'Z';
    } else {
      paths[batch] += 'M' + atPixel(x - r) + ',' + y +
        'a' + r + ',' + r + ' 0 1 0 ' + 2 * r + ',0a' + r + ',' + r + ' 0 1 0 ' + -2 * r + ',0Z';
    }
  }

  return paths;
}

function StarBatch({ index, paths }: { index: number; paths: SharedValue<string[]> }) {
  const animatedProps = useAnimatedProps(() => ({ d: paths.get()[index] }));
  return (<AnimatedPath animatedProps={animatedProps}
    fill={index < STELLAR.opacitySteps ? STELLAR.silver : STELLAR.gold}
    opacity={(index % STELLAR.opacitySteps + 1) / 10}
  />);
}

interface SplashBackgroundProps {
  width: number;
  height: number;
  elapsed: SharedValue<number>;
  introTime: SharedValue<number>;
  still: boolean;
}

export function SplashBackground({ width, height, elapsed, introTime, still }: SplashBackgroundProps) {
  const glowId = 'stellar-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paths = useDerivedValue(() => makePaths(width, height, still ? 0 : elapsed.get(), still ? 0 : introTime.get()));
  const glow = useAnimatedProps(() => ({ opacity: still ? 0 : glowAt(introTime.get()) }));

  return (
    <View pointerEvents="none" aria-hidden accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {width > 0 && height > 0 && (
        <Svg width="100%" height="100%" viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={glowId} cx="50%" cy="46%" rx="37%" ry="36%">
              <Stop offset="0" stopColor="#FFF2C5" stopOpacity={0.77} />
              <Stop offset="0.24" stopColor="#C9E5FF" stopOpacity={0.42} />
              <Stop offset="0.60" stopColor="#81B8FF" stopOpacity={0.20} />
              <Stop offset="1" stopColor="#81B8FF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <AnimatedRect width={width} height={height} fill={'url(#' + glowId + ')'} animatedProps={glow} />
          {batches.map((index) => <StarBatch key={index} index={index} paths={paths} />)}
        </Svg>
      )}
    </View>
  );
}
