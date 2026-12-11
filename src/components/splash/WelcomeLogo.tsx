
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useId } from 'react';
import { Platform, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming,
} from 'react-native-reanimated';
import Svg, { ClipPath, Defs, LinearGradient, Path, Rect, RadialGradient, Stop } from 'react-native-svg';

const artwork = require('@/assets/images/pns-logo-transparent.png');
const AnimatedPath = Animated.createAnimatedComponent(Path);
const frameWidth = 658;
const frameHeight = frameWidth;
const inset = 45;
const artworkWidth = frameWidth - 2 * inset;
const artworkHeight = artworkWidth * 434 / 600;
const left = 15;
const top = 15;
const right = frameWidth - left;
const bottom = frameHeight - top;
const radius = 94;
const legX = right - left - 2 * radius;
const legY = bottom - top - 2 * radius;
const arc = Math.PI * radius / 2;
const perimeter = 2 * (legX + legY) + 4 * arc;

function borderPoint(progress: number) {
  'worklet';
  let d = (progress % 1) * perimeter;
  // Walk clockwise from the tangent at the upper-right corner.
  for (let corner = 0; corner < 4; corner++) {
    const cx = corner < 2 ? right - radius : left + radius;
    const cy = corner === 0 || corner === 3 ? top + radius : bottom - radius;
    const angle = (corner - 1) * Math.PI / 2;
    if (d < arc) {
      const turn = angle + d / radius;
      return { x: cx + radius * Math.cos(turn), y: cy + radius * Math.sin(turn) };
    }
    d -= arc;
    const length = corner % 2 === 0 ? legY : legX;
    if (d < length) {
      const tangent = angle + Math.PI / 2;
      return { x: cx + radius * Math.cos(tangent) - d * Math.sin(tangent),
        y: cy + radius * Math.sin(tangent) + d * Math.cos(tangent) };
    }
    d -= length;
  }
  return { x: right - radius, y: top };
}

export function WelcomeLogo({ width }: { width: number }) {
  const id = 'welcome-glass-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ratio = width / frameWidth;
  const progress = useSharedValue(0);

  useFocusEffect(useCallback(() => {
    progress.set(0);
    progress.set(withTiming(1, {
      duration: 3200,
      easing: Easing.inOut(Easing.sin),
      reduceMotion: Platform.OS === 'web' ? ReduceMotion.Never : ReduceMotion.System,
    }));
    return () => cancelAnimation(progress);
  }, [progress]));

  const star = useAnimatedProps(() => {
    const { x, y } = borderPoint(progress.get());
    return {
      d: 'M' + x + ',' + (y - 14) +
        'Q' + (x + 3) + ',' + (y - 3) + ' ' + (x + 14) + ',' + y +
        'Q' + (x + 3) + ',' + (y + 3) + ' ' + x + ',' + (y + 14) +
        'Q' + (x - 3) + ',' + (y + 3) + ' ' + (x - 14) + ',' + y +
        'Q' + (x - 3) + ',' + (y - 3) + ' ' + x + ',' + (y - 14) + 'Z',
    };
  });

  return (
    <View accessibilityRole="image" accessibilityLabel="PNS Media logo"
      style={{ width, height: frameHeight * ratio }}>
      <Svg width={width} height={frameHeight * ratio} viewBox={'0 0 ' + frameWidth + ' ' + frameHeight}
        style={{ position: 'absolute', top: 0, left: 0 }}>
        <Defs>
          <LinearGradient id={id + '-glass'} x1="0%" y1="0%" x2="95%" y2="100%">
            <Stop offset="0" stopColor="#253F78" />
            <Stop offset="0.3" stopColor="#08276D" />
            <Stop offset="0.65" stopColor="#041343" />
            <Stop offset="1" stopColor="#0756C8" />
          </LinearGradient>
          <RadialGradient id={id + '-blue'} cx="93%" cy="12%" rx="90%" ry="85%">
            <Stop offset="0" stopColor="#1775FF" stopOpacity={0.68} />
            <Stop offset="1" stopColor="#004BDB" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={10} y={13} width={638} height={638} rx={99} fill="#03133A" fillOpacity={0.55} />
        <Rect x={left} y={top} width={right - left} height={bottom - top} rx={radius}
          fill={'url(#' + id + '-glass)'} />
        <Rect x={left} y={top} width={right - left} height={bottom - top} rx={radius}
          fill={'url(#' + id + '-blue)'} />
      </Svg>
      <Image source={artwork} contentFit="contain" style={{
        position: 'absolute',
        left: inset * ratio,
        top: (frameHeight - artworkHeight) / 2 * ratio,
        width: artworkWidth * ratio,
        height: artworkHeight * ratio,
      }} />
      <View pointerEvents="none" aria-hidden style={{ position: 'absolute', top: 0, left: 0 }}>
        <Svg width={width} height={frameHeight * ratio} viewBox={'0 0 ' + frameWidth + ' ' + frameHeight}>
          <Defs>
            <ClipPath id={id}>
              <Rect x={27} y={27} width={604} height={604} rx={82} />
            </ClipPath>
            <LinearGradient id={id + '-sheen'} x1="20%" y1="0%" x2="75%" y2="100%">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.44} />
              <Stop offset="0.55" stopColor="#A9EFFF" stopOpacity={0.19} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </LinearGradient>
            <LinearGradient id={id + '-edge'} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0" stopColor="#EAFBFF" stopOpacity={0.95} />
              <Stop offset="0.35" stopColor="#7EDCFF" stopOpacity={0.55} />
              <Stop offset="0.65" stopColor="#DDF7FF" stopOpacity={0.85} />
              <Stop offset="1" stopColor="#70B9FF" stopOpacity={0.55} />
            </LinearGradient>
            <RadialGradient id={id + '-star'}>
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.72" stopColor="#FFF1A5" />
              <Stop offset="1" stopColor="#FFE285" />
            </RadialGradient>
          </Defs>
          <Path d="M27 27H631V105C458 101 215 169 27 400Z"
            fill={'url(#' + id + '-sheen)'} clipPath={'url(#' + id + ')'} />
          <Path d="M27 609C205 582 411 520 631 456V631H27Z"
            fill="#65AEFF" fillOpacity={0.11} clipPath={'url(#' + id + ')'} />
          <Rect x={left} y={top} width={right - left} height={bottom - top} rx={radius}
            fill="none" stroke="#B2D4F2" strokeOpacity={0.55} strokeWidth={10} />
          <Rect x={left} y={top} width={right - left} height={bottom - top} rx={radius}
            fill="none" stroke={'url(#' + id + '-edge)'} strokeWidth={3} />
          <Rect x={26} y={26} width={606} height={606} rx={83}
            fill="none" stroke={'url(#' + id + '-edge)'} strokeOpacity={0.7} strokeWidth={5} />
          <AnimatedPath animatedProps={star} fill={'url(#' + id + '-star)'} />
        </Svg>
      </View>
    </View>
  );
}
