import { describe, expect, test } from 'vitest';
import type { Animal } from '../src/rules/animal';
import { Weather } from '../src/rules/weather';
import { idle, World } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const step = 1 / 60;
const still = { x: 0, z: 0, run: false, crouch: false };
const { quiet: ways, mist } = tuning;
const calmWorld = (): { world: World; bear: Animal } => {
  const world = new World(4, 'hunt');
  world.weather.held = 0;
  const bear = world.animals.find((a) => a.homeNumber === 31)!;
  world.animals.splice(0, world.animals.length, world.deer, bear);
  Object.assign(world.deer, { x: -150, z: -80 });
  Object.assign(bear, { x: 150, z: 20 });
  return { world, bear };
};
const wait = (world: World, seconds: number, steps = still, actions = idle): void => { for (let t = 0; t < seconds; t += step) world.tick(step, steps, actions); };

describe('birdsong', () => {
  test('carries on while all is well, and while you walk', () => {
    const { world } = calmWorld();
    wait(world, 2, { ...still, x: 0.5 });
    expect(world.quiet.singing).toBe(true);
  });

  test('stops while a bear is near, and starts again some time after it has gone', () => {
    const { world, bear } = calmWorld();
    Object.assign(bear, { x: world.hunter.x + ways.bearWithin - 10, z: world.hunter.z });
    wait(world, 0.2);
    expect([world.quiet.singing, world.quiet.bear]).toEqual([false, true]);
    Object.assign(bear, { x: 150, z: 20 });
    wait(world, ways.settles - 1);
    expect(world.quiet.singing).toBe(false);
    wait(world, 1.5);
    expect([world.quiet.singing, world.quiet.bear]).toEqual([true, false]);
  });

  test('a dead bear frightens nobody', () => {
    const { world, bear } = calmWorld();
    Object.assign(bear, { x: world.hunter.x + 10, z: world.hunter.z, life: 'dead', pose: 'dead' });
    wait(world, 0.2);
    expect(world.quiet.singing).toBe(true);
  });

  test('stops when you run, when it rains, and for longer after a shot', () => {
    const running = calmWorld().world;
    wait(running, 0.5, { ...still, x: 1, run: true });
    expect(running.quiet.singing).toBe(false);
    const wet = calmWorld().world;
    wet.weather.held = 1;
    wait(wet, 0.2);
    expect(wet.quiet.singing).toBe(false);
    const { world } = calmWorld();
    world.rifle.buy();
    world.weapon = 'rifle';
    wait(world, 0.1, still, { ...idle, pull: true, pitch: 1.2 });
    expect(world.quiet.hush).toBeGreaterThan(ways.afterShot - 1);
  });
});

test('mist lies in the early morning, more on some days than others, and never at noon or night', () => {
  const thick: number[] = [];
  for (let seed = 1; seed < 40; seed++) {
    const weather = new Weather(seed, true);
    const at = (hour: number): number => { weather.tick(24 + hour); return weather.mist; };
    thick.push(at(mist.hour));
    expect([at(12), at(0), at(20)]).toEqual([0, 0, 0]);
  }
  expect(Math.min(...thick)).toBeGreaterThan(0.3);
  expect(Math.max(...thick) - Math.min(...thick)).toBeGreaterThan(0.25);
});
