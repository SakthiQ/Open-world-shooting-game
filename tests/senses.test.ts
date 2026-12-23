import { describe, expect, test } from 'vitest';
import { hearingGain, scentPerBreath, scentReach, sightGain } from '../src/rules/senses';
import { radians } from '../src/rules/maths';
import { person, untilItRuns } from './helpers';

const deer = { x: 0, z: 0 };
const ahead = (away: number, extra = {}) => person({ x: 0, z: away }, extra);
const seen = (away: number, extra = {}, night = false) => sightGain(deer, 0, ahead(away, extra), night, true);

describe('sight', () => {
  test('gives the times in the design at 30 m', () => {
    expect(untilItRuns(seen(30))).toBeCloseTo(6.5, 0);
    expect(untilItRuns(seen(30, { crouched: true }))).toBeCloseTo(15.5, 0);
    expect(untilItRuns(seen(30, { crouched: true, moving: true, inTallGrass: true }))).toBeCloseTo(48.6, 0);
  });

  test('is weaker further away and stops at 250 m', () => {
    expect([39, 99, 249, 251].map((m) => seen(m))).toEqual([15, 8, 5, 0]);
  });

  test('halves every distance at night', () => {
    expect([19, 49, 124, 126].map((m) => seen(m, {}, true))).toEqual([15, 8, 5, 0]);
  });

  test('misses someone in the 60 degree blind area behind it', () => {
    const behind = (degrees: number) =>
      sightGain(deer, 0, person({ x: 20 * Math.sin(radians(degrees)), z: 20 * Math.cos(radians(degrees)) }), false, true);
    expect(behind(180)).toBe(0);
    expect(behind(155)).toBe(0);
    expect(behind(145)).toBe(15);
  });

  test('cannot see through cover, or into tall grass when you crouch still', () => {
    expect(sightGain(deer, 0, ahead(10), false, false)).toBe(0);
    expect(seen(10, { crouched: true, inTallGrass: true })).toBe(0);
    expect(seen(10, { crouched: false, inTallGrass: true })).toBe(15);
  });

  test('creeping through tall grass beyond 40 m never adds up', () => {
    expect(untilItRuns(seen(60, { crouched: true, moving: true, inTallGrass: true }))).toBeUndefined();
  });
});

test('hearing works only inside the distance the noise carries', () => {
  expect(hearingGain(deer, ahead(24, { noise: 25 }))).toBe(20);
  expect(hearingGain(deer, ahead(26, { noise: 25 }))).toBe(0);
});

describe('smell', () => {
  const wind = { direction: 0, speed: 5 };

  test('reaches 100 m in a 5 m/s wind', () => expect(scentReach(wind)).toBe(100));

  test('blows downwind only, and is weaker in the farther half', () => {
    const hunter = { x: 0, z: 0 };
    expect(scentPerBreath({ x: 0, z: 40 }, hunter, wind)).toBe(60);
    expect(scentPerBreath({ x: 0, z: 80 }, hunter, wind)).toBe(30);
    expect(scentPerBreath({ x: 0, z: 101 }, hunter, wind)).toBe(0);
    expect(scentPerBreath({ x: 0, z: -10 }, hunter, wind)).toBe(0);
    expect(scentPerBreath({ x: 25, z: 40 }, hunter, wind)).toBe(0);
  });

  test('hangs in a 40 m circle when there is no wind', () => {
    const calm = { direction: 0, speed: 0 };
    expect(scentPerBreath({ x: 0, z: -15 }, { x: 0, z: 0 }, calm)).toBe(60);
    expect(scentPerBreath({ x: 41, z: 0 }, { x: 0, z: 0 }, calm)).toBe(0);
  });
});
