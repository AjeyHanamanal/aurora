
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  advanceStellarClock,
  convergenceAt,
  createStars,
  glowAt,
  letterReveal,
  mayAnimate,
  progress,
  revealProgress,
  sampleStar,
  STELLAR,
} from '../src/components/splash/stellarMotion.ts';

const stars = createStars();

function position(star, time) {
  const sample = {};
  sampleStar(star, time, convergenceAt(time), sample);
  return sample;
}

test('creates the same distributed pool of 80 silver and 40 gold stars every launch', () => {
  assert.deepEqual(stars, createStars());
  assert.equal(stars.length, STELLAR.particleCount);
  assert.equal(stars.filter((star) => !star.gold).length, STELLAR.silverCount);
  assert.equal(new Set(stars.map((star) => star.phase)).size, stars.length);
  assert.ok(stars.some((star) => star.points));
  assert.ok(stars.some((star) => !star.points));
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    assert.ok(stars.filter((star) => Math.floor(star.x * 2) + 2 * Math.floor(star.y * 2) === quadrant).length > 20);
  }
});

test('advances by elapsed time at either frame rate and ignores inactive frame gaps', () => {
  const advance = (frames) => Array.from({ length: frames }).reduce(
    (time) => advanceStellarClock(time, 1000 / frames), 0,
  );
  assert.ok(Math.abs(advance(60) - advance(30)) < 1e-6);
  assert.equal(advanceStellarClock(800, null), 800);
  assert.equal(advanceStellarClock(800, 5000), 864);
  const star = stars.find(({ y, attraction }) => y > 0.25 && y < 0.65 && attraction === 0);
  assert.ok(position(star, 700).y > position(star, 0).y);
  assert.notEqual(position(star, 0).alpha, position(star, 700).alpha);
});

test('fades a recycled particle out at the bottom and back in at the top', () => {
  const star = { ...stars[0], y: 0.8, speed: 0.05, attraction: 0 };
  const wrap = (1.04 - star.y) * 1000 / star.speed;
  assert.ok(position(star, wrap - 1).y > 1);
  assert.ok(position(star, wrap + 1).y < 0);
  assert.ok(position(star, wrap - 1).alpha < 0.001);
  assert.ok(position(star, wrap + 1).alpha < 0.001);
  assert.ok(position(star, wrap + 1100).alpha > 0.1);
});

test('converges smoothly, keeps background stars falling and settles the light by three seconds', () => {
  const pulled = stars.find(({ y, attraction }) => y < 0.4 && attraction > 0);
  const ambient = stars.find(({ y, attraction }) => y < 0.4 && attraction === 0);
  assert.equal(convergenceAt(STELLAR.fallEnd), 0);
  assert.ok(convergenceAt(STELLAR.fallEnd + 1) < 0.001);
  assert.equal(convergenceAt(STELLAR.gatherEnd), 1);
  const distance = ({ x, y }) => Math.hypot(x - 0.5, y - 0.46);
  assert.ok(distance(position(pulled, 1950)) < distance(position(pulled, 700)));
  assert.ok(position(ambient, 1950).y > position(ambient, 700).y);
  assert.ok(glowAt(1990) > glowAt(1300));
  assert.equal(glowAt(STELLAR.introEnd), 0);
  assert.equal(convergenceAt(STELLAR.dispersalEnd), 0);
});

test('writes P, N and S in place before revealing MEDIA and sweeping once', () => {
  assert.deepEqual([0, 1, 2].map((i) => letterReveal(700, i)), [0, 0, 0]);
  assert.deepEqual([0, 1, 2].map((i) => letterReveal(1200, i)), [1, 0, 0]);
  assert.deepEqual([0, 1, 2].map((i) => letterReveal(1700, i)), [1, 1, 0]);
  assert.deepEqual([0, 1, 2].map((i) => letterReveal(2200, i)), [1, 1, 1]);
  assert.ok(letterReveal(950, 0) > 0 && letterReveal(950, 0) < 1);
  assert.equal(revealProgress(2200, STELLAR.mediaStart, STELLAR.mediaEnd), 0);
  assert.equal(revealProgress(2700, STELLAR.mediaStart, STELLAR.mediaEnd), 1);
  assert.equal(progress(2700, STELLAR.sweepStart, STELLAR.introEnd), 0);
  assert.equal(progress(3000, STELLAR.sweepStart, STELLAR.introEnd), 1);
});

test('every ambient star has its own downward motion and glitter phase', () => {
  for (const star of stars) {
    const before = position(star, 5000);
    const after = position(star, 5100);
    assert.ok([5500, 6000, 7200].some((time) => Math.abs(position(star, time).x - before.x) > 0.001));
    const downward = (after.y - before.y + 1.04) % 1.04;
    assert.ok(Math.abs(downward - star.speed * 0.1) < 1e-8);
    assert.ok([5230, 5770, 6410].some((time) => position(star, time).alpha !== before.alpha));
  }
});

test('runs frames only when focused, foregrounded, ready and motion is permitted', () => {
  assert.equal(mayAnimate(true, true, true, false, false, false), true);
  assert.equal(mayAnimate(true, true, true, true, false), false);
  assert.equal(mayAnimate(true, true, true, null, false), false);
  assert.equal(mayAnimate(true, false, true, false, false), false);
  assert.equal(mayAnimate(true, true, false, false, false), false);
  assert.equal(mayAnimate(false, true, true, false, false), false);
});
