import { useId } from 'react';
import { View } from 'react-native';
import Animated, { type SharedValue, useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useClientReady } from '@/hooks/useClientReady';

import { letterReveal, progress, revealProgress, STELLAR } from './stellarMotion';

const DESIGN_WIDTH = 220;
const DESIGN_HEIGHT = 103;

// Outlines from Roboto Bold and Black, licensed under Apache 2.0.
// Source and attribution are recorded in assets/licenses/Roboto.txt.
const pns = [
  { x: 48.149, y: 44, d: 'M9.868,-11.773L9.868,0 2.983,0 2.983,-33.414 16.019,-33.414C18.528,-33.414 20.735,-32.955 22.639,-32.037 24.544,-31.119 26.009,-29.815 27.034,-28.124 28.059,-26.434 28.572,-24.51 28.572,-22.353 28.572,-19.078 27.451,-16.497 25.21,-14.607 22.968,-12.718 19.866,-11.773 15.904,-11.773z M9.868,-17.35L16.019,-17.35C17.839,-17.35 19.228,-17.778 20.184,-18.635 21.14,-19.492 21.618,-20.715 21.618,-22.307 21.618,-23.944 21.136,-25.267 20.172,-26.277 19.208,-27.287 17.877,-27.807 16.179,-27.837L9.868,-27.837z' },
  { x: 93.465, y: 44, d: 'M30.155,0L23.271,0 9.868,-21.985 9.868,0 2.983,0 2.983,-33.414 9.868,-33.414 23.293,-11.383 23.293,-33.414 30.155,-33.414z' },
  { x: 141.65, y: 44, d: 'M20.31,-8.767C20.31,-10.067 19.851,-11.065 18.933,-11.761 18.015,-12.458 16.363,-13.192 13.976,-13.965 11.589,-14.737 9.7,-15.498 8.308,-16.248 4.513,-18.298 2.616,-21.06 2.616,-24.533 2.616,-26.338 3.125,-27.948 4.142,-29.364 5.16,-30.779 6.621,-31.884 8.526,-32.68 10.43,-33.475 12.569,-33.873 14.94,-33.873 17.327,-33.873 19.453,-33.441 21.32,-32.576 23.186,-31.712 24.636,-30.492 25.669,-28.916 26.701,-27.34 27.218,-25.55 27.218,-23.546L20.333,-23.546C20.333,-25.076 19.851,-26.265 18.887,-27.115 17.923,-27.964 16.569,-28.388 14.825,-28.388 13.142,-28.388 11.834,-28.032 10.901,-27.321 9.968,-26.61 9.501,-25.673 9.501,-24.51 9.501,-23.424 10.048,-22.513 11.142,-21.779 12.236,-21.044 13.846,-20.356 15.973,-19.713 19.889,-18.535 22.743,-17.074 24.533,-15.33 26.323,-13.586 27.218,-11.413 27.218,-8.813 27.218,-5.921 26.124,-3.653 23.936,-2.008 21.748,-0.363 18.803,0.459 15.101,0.459 12.53,0.459 10.189,-0.011 8.078,-0.952 5.967,-1.893 4.357,-3.182 3.247,-4.819 2.138,-6.456 1.583,-8.354 1.583,-10.511L8.491,-10.511C8.491,-6.824 10.694,-4.98 15.101,-4.98 16.738,-4.98 18.015,-5.313 18.933,-5.978 19.851,-6.644 20.31,-7.573 20.31,-8.767z' },
];

const media = [
  { x: 21.418, y: 89, d: 'M11.431,-29.148L17.938,-8.869 24.424,-29.148 33.673,-29.148 33.673,0 26.626,0 26.626,-6.807 27.307,-20.74 20.26,0 15.615,0 8.548,-20.76 9.229,-6.807 9.229,0 2.202,0 2.202,-29.148z' },
  { x: 69.653, y: 89, d: 'M20.28,-12.372L9.229,-12.372 9.229,-5.405 22.282,-5.405 22.282,0 2.202,0 2.202,-29.148 22.322,-29.148 22.322,-23.723 9.229,-23.723 9.229,-17.577 20.28,-17.577z' },
  { x: 104.895, y: 89, d: 'M2.202,0L2.202,-29.148 11.591,-29.148C14.167,-29.148 16.483,-28.565 18.538,-27.397 20.593,-26.229 22.198,-24.581 23.353,-22.452 24.507,-20.323 25.091,-17.938 25.104,-15.295L25.104,-13.954C25.104,-11.284 24.541,-8.892 23.413,-6.777 22.285,-4.661 20.697,-3.006 18.648,-1.812 16.6,-0.617 14.314,-0.013 11.792,0z M9.229,-23.723L9.229,-5.405 11.671,-5.405C13.687,-5.405 15.235,-6.123 16.316,-7.557 17.397,-8.992 17.938,-11.124 17.938,-13.954L17.938,-15.215C17.938,-18.031 17.397,-20.153 16.316,-21.581 15.235,-23.009 13.66,-23.723 11.591,-23.723z' },
  { x: 143.701, y: 89, d: 'M9.689,0L2.683,0 2.683,-29.148 9.689,-29.148z' },
  { x: 168.373, y: 89, d: 'M18.758,-5.445L9.129,-5.445 7.447,0 -0.06,0 10.63,-29.148 17.237,-29.148 28.007,0 20.46,0z M10.811,-10.871L17.077,-10.871 13.934,-20.98z' },
];

const AnimatedGroup = Animated.createAnimatedComponent(G);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const mediaTransform = 'translate(21.45 16.355) scale(0.805)';

export function BrandWordmark({ width, elapsed }: {
  width: number;
  elapsed: SharedValue<number>;
}) {
  const ready = useClientReady();
  const clipId = 'media-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradientId = clipId + '-light';
  const mediaReveal = useAnimatedProps(() => ({
    opacity: revealProgress(elapsed.get(), STELLAR.mediaStart, STELLAR.mediaEnd),
  }));
  const scale = useAnimatedStyle(() => ({
    transform: [{ scale: 0.9 + 0.1 * revealProgress(elapsed.get(), STELLAR.pnsStart, STELLAR.mediaEnd) }],
  }));
  const sweep = useAnimatedProps(() => {
    const position = progress(elapsed.get(), STELLAR.sweepStart, STELLAR.introEnd);
    return {
      x: -40 + position * 260,
      opacity: 0.54 * Math.sin(position * Math.PI),
    };
  });
  if (!ready || width <= 0) return null;
  const artWidth = Math.min(DESIGN_WIDTH, width * 0.65);
  const mediaPaths = media.map(({ x, y, d }) => <Path key={x} d={d} transform={'translate(' + x + ' ' + y + ')'} />);

  return (
    <View style={{ width, alignItems: 'center' }} accessibilityRole="header" accessibilityLabel="PNS Media">
      <Animated.View style={scale}>
        <Svg width={artWidth} height={artWidth * DESIGN_HEIGHT / DESIGN_WIDTH} viewBox="0 0 220 103">
          <Defs>
            <ClipPath id={clipId}>
              {media.map(({ x, y, d }) => (
                <Path key={x} d={d} transform={mediaTransform + ' translate(' + x + ' ' + y + ')'} />
              ))}
            </ClipPath>
            <LinearGradient id={gradientId} x1="0%" y1="65%" x2="100%" y2="35%">
              <Stop offset="0" stopColor="#FFE59A" stopOpacity={0} />
              <Stop offset="0.48" stopColor="#FFF6CE" />
              <Stop offset="1" stopColor="#FFE59A" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {pns.map((letter, index) => (
            <WritingLetter key={letter.x} letter={letter} index={index}
              clipId={clipId + '-letter-' + index} elapsed={elapsed} />
          ))}
          <AnimatedGroup animatedProps={mediaReveal}>
            <G fill="#FFE500" transform={mediaTransform}>{mediaPaths}</G>
            <AnimatedRect y={53} width={44} height={39} animatedProps={sweep}
              fill={'url(#' + gradientId + ')'} clipPath={'url(#' + clipId + ')'} />
          </AnimatedGroup>
        </Svg>
      </Animated.View>
    </View>
  );
}

function WritingLetter({ letter, index, clipId, elapsed }: {
  letter: (typeof pns)[number];
  index: number;
  clipId: string;
  elapsed: SharedValue<number>;
}) {
  const reveal = useAnimatedProps(() => ({
    width: 34 * (letterReveal(elapsed.get(), index)),
  }));

  return (
    <G>
      <Defs>
        <ClipPath id={clipId}>
          <AnimatedRect x={letter.x} y={8} height={38} animatedProps={reveal} />
        </ClipPath>
      </Defs>
      <G clipPath={'url(#' + clipId + ')'}>
        <Path fill="#FFFFFF" d={letter.d} transform={'translate(' + letter.x + ' ' + letter.y + ')'} />
      </G>
    </G>
  );
}
