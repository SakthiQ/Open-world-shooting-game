import { describe, expect, test } from 'vitest';
import { directionTo, distance } from '../src/rules/maths';
import { spots } from '../src/rules/meadow';
import { World } from '../src/rules/world';

/** Simulated players, to prove the stage can do what its play test asks. */
interface Player { until: number; keepGoing: (w: World) => boolean; aim: (w: World) => { x: number; z: number }; crouchWithin: number; stop: (w: World) => boolean }

function play(seed: number, p: Player): number | undefined {
  const world = new World(seed);
  for (let t = 0; t < p.until; t += 1 / 60) {
    const a = directionTo(world.hunter, p.aim(world));
    const go = p.keepGoing(world);
    world.tick(1 / 60, {
      x: go ? Math.sin(a) : 0, z: go ? Math.cos(a) : 0, run: false,
      crouch: distance(world.hunter, world.deer) < p.crouchWithin,
    });
    if (p.stop(world)) return t;
  }
  return undefined;
}

describe('a play session', () => {
  test('someone who keeps chasing the deer changes its habits within 12 minutes', { timeout: 60000 }, () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const changed = play(seed, {
        until: 720,
        aim: (w) => w.deer,
        keepGoing: (w) => w.deer.mood !== 'fleeing' && w.deer.awareness < 45,
        crouchWithin: 90,
        stop: (w) => spots.some((s) => !s.backup && w.deer.memory.scaresAt(s) >= 2),
      });
      expect(changed, `seed ${seed}`).toBeDefined();
    }
  });

  test('someone patient, who stays downwind and freezes when it looks up, gets within 10 m', { timeout: 60000 }, () => {
    const reached = [1, 13, 14, 15].filter((seed) => play(seed, {
      until: 720,
      aim: ({ deer, hunter, wind }) => {
        const downwind = Math.max(0, distance(hunter, deer) - 12) * 0.7;
        return { x: deer.x + Math.sin(wind.direction) * downwind, z: deer.z + Math.cos(wind.direction) * downwind };
      },
      keepGoing: ({ deer }) => deer.mood === 'calm' && deer.awareness < 22,
      crouchWithin: 170,
      stop: ({ deer, hunter }) => deer.mood !== 'fleeing' && distance(hunter, deer) <= 10,
    }) !== undefined);
    expect(reached.length).toBeGreaterThanOrEqual(3);
  });
});
