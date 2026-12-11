
export const STELLAR = {
  particleCount: 120,
  silverCount: 80,
  silver: '#F0F8FF',
  gold: '#FFE59A',
  background: '#1A4BB8',
  fallEnd: 700,
  gatherEnd: 1950,
  releaseStart: 2050,
  pnsStart: 700,
  letterDuration: 500,
  mediaStart: 2200,
  mediaEnd: 2700,
  sweepStart: 2700,
  introEnd: 3000,
  dispersalEnd: 3850,
  opacitySteps: 8,
} as const;

export function createStars() {
  let seed = 5213;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  return Array.from({ length: STELLAR.particleCount }, (_, index) => {
    const angle = random() * 2 * Math.PI;
    const distance = 0.18 + random() * 0.82;
    const x = random();
    const y = random();
    return {
      gold: index % 3 === 0,
      x,
      y,
      speed: 0.052 + random() * 0.068,
      size: 0.52 + random() * 0.96,
      points: index % 5 === 0,
      phase: random() * 2 * Math.PI,
      shimmer: 1.8 + random() * 2.1,
      // Keep particles that can cross an edge during the intro in the falling field.
      attraction: random() < 0.70 && y < 0.58 ? 0.88 + random() * 0.12 : 0,
      targetX: 0.5 + Math.cos(angle) * distance * 0.09,
      targetY: 0.46 + Math.sin(angle) * distance * 0.052,
    };
  });
}

export type Star = ReturnType<typeof createStars>[number];

export function progress(time: number, start: number, end: number) {
  'worklet';
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

function smooth(value: number) {
  'worklet';
  return value * value * (3 - 2 * value);
}

export function revealProgress(time: number, start: number, end: number) {
  'worklet';
  return 1 - Math.pow(1 - progress(time, start, end), 3);
}

export function letterReveal(time: number, index: number) {
  'worklet';
  const start = STELLAR.pnsStart + index * STELLAR.letterDuration;
  return revealProgress(time, start, start + STELLAR.letterDuration);
}

export function convergenceAt(time: number) {
  'worklet';
  return smooth(progress(time, STELLAR.fallEnd, STELLAR.gatherEnd)) * (1 - smooth(progress(time, STELLAR.releaseStart, STELLAR.dispersalEnd)));
}

export function glowAt(time: number) {
  'worklet';
  const glow = 0.52 * convergenceAt(time);
  const pulse = smooth(progress(time, 1750, 1990)) * (1 - smooth(progress(time, 1990, 2480)));
  return (glow + pulse * 0.42) * (1 - smooth(progress(time, 2550, STELLAR.introEnd)));
}

export function mayAnimate(ready: boolean, focused: boolean, foreground: boolean, reduced: boolean | null, paused: boolean) {
  return ready && focused && foreground && reduced === false && !paused;
}

export function advanceStellarClock(time: number, delta: number | null) {
  'worklet';
  return time + Math.max(0, Math.min(delta ?? 0, 64));
}

type Sample = { x: number; y: number; alpha: number; sparkle: number };

export function sampleStar(star: Star, time: number, convergence: number, sample: Sample) {
  'worklet';
  const seconds = time / 1000;
  const drift = Math.sin(star.phase + seconds * (0.42 + star.speed * 4)) * 0.067
    + Math.sin(star.phase * 2 + seconds * 1.07) * 0.021;
  const x = 0.025 + star.x * 0.95 + drift;
  const y = (star.y + seconds * star.speed) % 1.04 - 0.02;
  const edge = smooth(progress(y, -0.02, 0.032)) * (1 - smooth(progress(y, 0.968, 1.02)));
  const pull = star.attraction * convergence * edge;
  sample.x = x + (star.targetX - x) * pull;
  sample.y = y + (star.targetY - y) * pull;
  const wave = 0.5 + 0.5 * Math.sin(seconds * star.shimmer + star.phase);
  sample.sparkle = wave ** 4;
  const twinkle = 0.14 + 0.38 * wave + 0.32 * sample.sparkle;
  const centerX = 1 - smooth(progress(Math.abs(sample.x - 0.5), 0.08, 0.26));
  const centerY = 1 - smooth(progress(Math.abs(sample.y - 0.46), 0.07, 0.20));
  const sideFade = smooth(progress(sample.x, -0.025, 0.035))
    * (1 - smooth(progress(sample.x, 0.965, 1.025)));
  sample.alpha = (twinkle * (1 - 0.40 * centerX * centerY) * edge + pull * 0.19) * sideFade;
}
