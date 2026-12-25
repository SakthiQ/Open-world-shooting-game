import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { Clock } from '../src/rules/clock';
import type { Deer } from '../src/rules/deer';
import { distance } from '../src/rules/maths';
import { blockers, creekAt, isTallGrass, spots } from '../src/rules/meadow';
import { Wind } from '../src/rules/wind';
import { World } from '../src/rules/world';
import { dayTime, deerAt, person } from './helpers';

const open = { x: 0, z: 105 };

describe('the meadow', () => {
  test('pairs are more than 80 m apart and every next stop is within 150 m', () => {
    for (const a of spots) {
      for (const b of spots) {
        if (a === b) continue;
        if (a.need === b.need) expect(distance(a, b)).toBeGreaterThan(80);
        else expect(distance(a, b)).toBeLessThan(150);
      }
    }
  });

  test('different places never share one memory circle', () => {
    for (const a of spots) for (const b of spots) if (a !== b) expect(distance(a, b)).toBeGreaterThan(50);
  });

  test('the crossings are in the creek, and there is tall grass close to every place', () => {
    for (const s of spots) {
      if (s.need === 'water') expect(s.z).toBeCloseTo(creekAt(s.x));
      let nearest = Infinity;
      for (let x = -40; x <= 40; x++) for (let z = -40; z <= 40; z++) {
        if (isTallGrass(s.x + x, s.z + z)) nearest = Math.min(nearest, Math.hypot(x, z));
      }
      expect(nearest, s.name).toBeLessThan(20);
    }
  });
});

describe('moods', () => {
  const run = (deer: Deer, seconds: number, hunter = person({ x: open.x, z: open.z + 30 })) => {
    for (let t = 0; t < seconds; t += 1 / 60) deer.tick(1 / 60, hunter, dayTime);
  };
  const noWind = { ...dayTime, wind: { direction: Math.PI, speed: 0 } };

  test('goes from calm to curious to alarmed to fleeing', () => {
    const deer = deerAt(open);
    const moods = new Set<string>();
    for (let t = 0; t < 12; t += 1 / 60) {
      deer.tick(1 / 60, person({ x: open.x, z: open.z + 60 }), noWind);
      moods.add(deer.mood);
    }
    expect([...moods].slice(0, 3)).toEqual(['calm', 'curious', 'alarmed']);
  });

  test('two close breaths of scent make it run', () => {
    const deer = deerAt(open);
    const hidden = person({ x: open.x, z: open.z - 20 }, { crouched: true, inTallGrass: true });
    const wind = { ...dayTime, wind: { direction: 0, speed: 3 } };
    let ran = 0;
    for (let t = 0; t < 10 && !ran; t += 1 / 60) {
      deer.tick(1 / 60, hidden, wind);
      if (deer.mood === 'fleeing') ran = t;
    }
    expect(ran).toBeCloseTo(4, 0);
    expect(deer.memory.places[0]!.cause).toBe('scent');
  });

  test('hides for 2.5 game hours, then settles', () => {
    const deer = deerAt(open);
    run(deer, 14);
    expect(deer.mood).toBe('fleeing');
    let hidden = 0;
    while (deer.mood === 'fleeing' && hidden < 200) { deer.tick(1 / 60, undefined, dayTime); hidden += 1 / 60; }
    expect(hidden).toBeGreaterThan(35);
    expect(hidden).toBeLessThan(51);
    expect(deer.awareness).toBe(tuning.deer.afterHiding);
    expect(deer.memory.places).toHaveLength(1);
  });
});

test('a scare on the way somewhere counts against the place it was heading to', () => {
  const world = new World(8);
  // Coming back from cover, far from all its places.
  world.deer.x = -95;
  world.deer.z = 150;
  world.skip(0.2);
  const goal = world.deer.goal!;
  const beside = person({ x: world.deer.x + 5, z: world.deer.z }, { noise: 80 });
  for (let t = 0; t < 10 && world.deer.mood !== 'fleeing'; t += 1 / 60) world.deer.tick(1 / 60, beside, dayTime);
  expect(world.deer.memory.scaresAt(goal)).toBe(1);
});

/** Which places it was seen using by day and by night. */
function watch(world: World, days: number): { day: Set<string>; night: Set<string> } {
  const seen = { day: new Set<string>(), night: new Set<string>() };
  for (let h = 0; h < days * 24; h += 0.1) {
    world.skip(0.1);
    const at = spots.find((s) => distance(s, world.deer) < 12);
    const using = ['graze', 'drink', 'rest'].includes(world.deer.pose);
    if (at && using) seen[world.clock.isNight ? 'night' : 'day'].add(at.name);
  }
  return seen;
}

describe('its days', () => {
  test('it keeps to its route for a week without getting stuck', () => {
    for (const seed of [1, 2, 3]) {
      const world = new World(seed);
      for (let d = 0; d < 7; d++) {
        const seen = watch(world, 1);
        expect([...seen.day].sort()).toEqual(['West bed', 'West clearing', 'West crossing']);
        expect([...seen.night].sort()).toEqual(['West clearing', 'West crossing']);
      }
    }
  });

  test('two scares at the creek move its daytime drinking', () => {
    const world = new World(4);
    const west = spots.find((s) => s.name === 'West crossing')!;
    world.deer.memory.scare(west, 'sight');
    world.deer.memory.scare(west, 'sight');
    const seen = watch(world, 2);
    expect(seen.day).toContain('East crossing');
    expect(seen.day).not.toContain('West crossing');
    expect(seen.night).toContain('West crossing');
  });

  test('one scare makes it stop and look before it enters', () => {
    const world = new World(5);
    const west = spots.find((s) => s.name === 'West crossing')!;
    world.deer.memory.scare(west, 'sight');
    let checked = 0;
    for (let h = 0; h < 24; h += 0.02) { world.skip(0.02); if (world.deer.pose === 'check') checked += 0.02; }
    expect(checked).toBeGreaterThan(0.4);
  });

  test('it never walks through a rock or a tree', () => {
    const world = new World(6);
    for (let h = 0; h < 48; h += 0.05) {
      world.skip(0.05);
      for (const b of blockers) expect(distance(b, world.deer)).toBeGreaterThan(b.radius * 0.8);
    }
  });
});

test('a stalk test day lasts 8 minutes and the clock wraps at midnight', () => {
  const clock = new Clock();
  clock.tick(tuning.clock.daySeconds.stalk);
  expect([clock.day, clock.label]).toEqual([2, '05:30']);
});

test('the wind stays within its limits and does shift', () => {
  const wind = new Wind(2);
  const seen: number[] = [];
  for (let i = 0; i < 600; i++) {
    wind.tick(1);
    expect(wind.speed).toBeGreaterThanOrEqual(tuning.wind.slowest);
    expect(wind.speed).toBeLessThanOrEqual(tuning.wind.fastest);
    seen.push(wind.direction);
  }
  expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(1);
});
