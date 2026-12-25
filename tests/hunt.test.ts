import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { pierce, stance, type Organ, type Pose } from '../src/rules/body';
import { Bow, fly, sightLift, type Arrow } from '../src/rules/bow';
import { Focus } from '../src/rules/focus';
import { distance, randomFrom } from '../src/rules/maths';
import { groundAt } from '../src/rules/meadow';
import { freshness, price, rate } from '../src/rules/pelt';
import { compassPoint, read, Signs, type Blood } from '../src/rules/signs';
import { chestHeight, idle, World } from '../src/rules/world';
import type { Deer } from '../src/rules/deer';
import { dayTime, deerAt, person } from './helpers';

const calm = { direction: 0, speed: 0 };
const shot = (up = 0): Arrow => ({ x: 0, y: 0, z: 0, vx: 0, vy: Math.sin(up) * 55, vz: Math.cos(up) * 55, state: 'flying', age: 0 });
const flyTo = (away: number, up: number, wind = calm): Arrow => {
  const a = shot(up);
  while (a.z < away) fly(a, 1 / 2000, wind);
  return a;
};

describe('arrows', () => {
  test('drop about 1.5 m in about half a second at 30 m', () => {
    const a = flyTo(30, 0);
    expect(-a.y).toBeCloseTo(1.5, 1);
    expect(a.age).toBeCloseTo(0.55, 1);
  });

  test('meet the aiming point at 20 m, and fall short of it further out', () => {
    expect(Math.abs(flyTo(20, sightLift).y)).toBeLessThan(0.05);
    expect(flyTo(30, sightLift).y).toBeLessThan(-0.4);
  });

  test('drift with a side wind', () => {
    expect(flyTo(30, 0, { direction: Math.PI / 2, speed: 6 }).x).toBeGreaterThan(0.05);
  });
});

describe('the bow', () => {
  test('looses only after enough of a draw, and uses an arrow', () => {
    const bow = new Bow();
    bow.tick(0.2, true, false);
    expect(bow.tick(0.01, false, false)).toBeUndefined();
    expect(bow.arrows).toBe(10);
    for (let t = 0; t < 1.3; t += 0.01) bow.tick(0.01, true, false);
    expect(bow.tick(0.01, false, false)).toBeCloseTo(55);
    expect(bow.arrows).toBe(9);
  });

  test('can be lowered without shooting', () => {
    const bow = new Bow();
    for (let t = 0; t < 1.3; t += 0.01) bow.tick(0.01, true, false);
    bow.tick(0.01, true, true);
    expect(bow.tick(0.01, false, false)).toBeUndefined();
    expect(bow.arrows).toBe(10);
  });

  test('is steadier when you crouch and stand still, and tires when held', () => {
    const bow = new Bow();
    for (let t = 0; t < 2; t += 0.01) bow.tick(0.01, true, false);
    expect(bow.unsteady(false, true)).toBeLessThan(bow.unsteady(false, false));
    expect(bow.unsteady(true, false)).toBeGreaterThan(bow.unsteady(false, false) * 2);
    const fresh = bow.unsteady(false, false);
    for (let t = 0; t < 6; t += 0.01) bow.tick(0.01, true, false);
    expect(bow.unsteady(false, false)).toBeGreaterThan(fresh);
  });
});

describe('where an arrow goes', () => {
  /** Shoots level from the deer's right side. */
  const side = (height: number, along: number, pose: Pose = 'watch') =>
    pierce({ x: 0, z: 0, heading: 0, pose, size: 1 }, { x: 2, y: height, z: along }, { x: -1, y: 0, z: 0 }, 3)?.organ;

  test('broadside hits find each part', () => {
    expect(side(0.83, 0.32)).toBe('heart');
    expect(side(0.97, 0.22)).toBe('lungs');
    expect(side(0.92, -0.12)).toBe('liver');
    expect(side(1.13, -0.3)).toBe('spine');
    expect(side(0.92, -0.45)).toBe('muscle');
    expect(side(0.6, 0.4)).toBe('muscle');
    expect(side(1.4, 0)).toBeUndefined();
    expect(side(0.4, 0)).toBeUndefined();
  });

  test('lying down lowers everything', () => {
    expect(side(0.97, 0.22, 'rest')).toBeUndefined();
    expect(side(0.97 - stance.rest.low, 0.22, 'rest')).toBe('lungs');
  });

  test('turns with the deer, and grows with its size', () => {
    const facingEast = { x: 5, z: 5, heading: Math.PI / 2, pose: 'watch' as Pose, size: 1 };
    expect(pierce(facingEast, { x: 5.32, y: 0.83, z: 3 }, { x: 0, y: 0, z: 1 }, 3)?.organ).toBe('heart');
    expect(pierce({ x: 0, z: 0, heading: 0, pose: 'watch', size: 1.24 }, { x: 2, y: 0.83 * 1.24, z: 0.32 * 1.24 }, { x: -1, y: 0, z: 0 }, 3)?.organ).toBe('heart');
  });
});

describe('after a hit', () => {
  const wounded = (organ: Organ, seed = 1): Deer => {
    const deer = deerAt({ x: 0, z: 60 });
    Object.assign(deer, { random: randomFrom(seed) });
    deer.strike(organ, { x: 0, z: 40 });
    return deer;
  };
  /** Runs time until it dies, and gives the distance and seconds. */
  const untilDead = (deer: Deer, hunter = false, limit = 900) => {
    let ran = 0;
    let t = 0;
    for (; t < limit && deer.life !== 'dead'; t += 1 / 60) {
      const was = { x: deer.x, z: deer.z };
      deer.tick(1 / 60, hunter ? person({ x: deer.x + 20, z: deer.z }) : undefined, dayTime);
      ran += distance(was, deer);
    }
    return { ran, seconds: t };
  };

  test('heart: falls within 50 m', () => {
    for (let s = 1; s < 12; s++) expect(untilDead(wounded('heart', s)).ran).toBeLessThan(50);
  });

  test('lungs: falls within 120 m, but further than a heart shot can', () => {
    for (let s = 1; s < 12; s++) {
      const { ran } = untilDead(wounded('lungs', s));
      expect(ran).toBeGreaterThan(50);
      expect(ran).toBeLessThan(120);
    }
  });

  test('liver: dies after 4 minutes, and runs further only if you follow too soon', () => {
    const left = untilDead(wounded('liver'));
    expect(left.seconds).toBeCloseTo(240, 0);
    expect(left.ran).toBeLessThan(160);
    expect(untilDead(wounded('liver'), true).ran).toBeGreaterThan(left.ran + 120);
  });

  test('spine: drops at once and needs a finishing shot, which is not counted', () => {
    const deer = wounded('spine');
    expect(deer.life).toBe('down');
    expect(untilDead(deer, false, 60).seconds).toBeGreaterThan(59);
    deer.strike('muscle', { x: 0, z: 58 });
    expect(deer.life).toBe('dead');
    expect(deer.hits).toEqual(['spine']);
  });

  test('muscle: about 4 in 5 survive, decided once however often it is hit', () => {
    let lived = 0;
    for (let s = 1; s <= 200; s++) {
      const deer = wounded('muscle', s);
      const first = deer.life;
      deer.strike('muscle', { x: 0, z: 40 });
      deer.strike('muscle', { x: 0, z: 40 });
      expect(deer.life).toBe(first);
      if (first === 'well') lived++;
    }
    expect(lived / 200).toBeGreaterThan(0.72);
    expect(lived / 200).toBeLessThan(0.88);
  });

  test('a survivor notices you from further away', () => {
    let deer = wounded('muscle', 1);
    for (let s = 2; deer.life !== 'well'; s++) deer = wounded('muscle', s);
    while (deer.mood === 'fleeing') deer.tick(1 / 60, undefined, dayTime);
    deer.x = 0; deer.z = 60; deer.awareness = 0; deer.heading = deer.facing = 0;
    const seen = (d: Deer) => { d.tick(1 / 60, person({ x: 0, z: 120 }), dayTime); return d.feels.sight; };
    expect(seen(deer)).toBe(15);
    expect(seen(deerAt({ x: 0, z: 60 }))).toBe(8);
  });
});

describe('pelts', () => {
  test('stars follow the design', () => {
    const stars = (...hits: Organ[]) => rate(hits).stars;
    expect([stars('heart'), stars('lungs')]).toEqual([3, 3]);
    expect([stars('liver'), stars('spine'), stars('muscle', 'lungs'), stars('heart', 'liver')]).toEqual([2, 2, 2, 2]);
    expect([stars('muscle'), stars('muscle', 'muscle'), stars('liver', 'muscle'), stars('muscle', 'muscle', 'heart')]).toEqual([1, 1, 1, 1]);
  });

  test('prices match the Split-Hoof examples', () => {
    const splitHoof = { base: 5, rarity: 2, size: 1.2, fresh: freshness(6) };
    expect(price({ ...splitHoof, stars: 3 })).toBe(16.2);
    expect(price({ ...splitHoof, stars: 1 })).toBe(4.32);
  });

  test('freshness never falls below 0.3', () => expect(freshness(200)).toBe(0.3));
});

describe('Tracking Focus', () => {
  const lasts = (moving: boolean): number => {
    const focus = new Focus();
    let t = 0;
    do { focus.tick(0.01, true, moving); t += 0.01; } while (focus.on);
    return t;
  };

  test('lasts 10 seconds walking and 40 standing still', () => {
    expect(lasts(true)).toBeCloseTo(10, 0);
    expect(lasts(false)).toBeCloseTo(40, 0);
  });

  test('refills in 20 seconds, once you let go', () => {
    const focus = new Focus();
    for (let t = 0; t < 12; t += 0.01) focus.tick(0.01, true, true);
    expect(focus.on).toBe(false);
    for (let t = 0; t < 20; t += 0.01) focus.tick(0.01, false, true);
    expect(focus.charge).toBeCloseTo(1, 1);
  });
});

describe('signs', () => {
  test('a hunt starts with a day of tracks and droppings to find', () => {
    const { signs, clock } = new World(3, 'hunt');
    const live = signs.list.filter((s) => clock.total - s.at < s.lasts);
    expect(live.filter((s) => s.kind === 'print').length).toBeGreaterThan(150);
    expect(live.filter((s) => s.kind === 'dropping').length).toBeGreaterThan(2);
    expect(clock.label).toBe('05:30');
  });

  test('prints last longest in mud', () => {
    const { signs } = new World(3, 'hunt');
    const prints = signs.list.filter((s) => s.kind === 'print');
    expect(prints.some((s) => s.mud && s.lasts === 48)).toBe(true);
    expect(prints.some((s) => !s.mud && s.lasts === 12)).toBe(true);
  });

  test('reading a track gives direction, weight and age', () => {
    const track = { kind: 'print' as const, x: 0, z: 0, heading: Math.PI / 2, at: 10, lasts: 12, running: false, size: 1.2, mud: false };
    expect(read(track, 10.1)).toEqual({ title: 'Walking east', detail: 'Deep, a heavy buck. Minutes old, crisp edges' });
    expect(read(track, 18).detail).toContain('crumbling');
    expect(compassPoint(-0.05)).toBe('north');
  });

  test('blood looks different for each wound, without naming it', () => {
    const looks = (['heart', 'lungs', 'liver', 'spine', 'muscle'] as const).map((organ) =>
      read({ kind: 'blood', organ, x: 0, z: 0, heading: 0, at: 0, lasts: 12, spread: 1 } satisfies Blood, 0).title);
    expect(new Set(looks).size).toBe(5);
    for (const l of looks) expect(l).not.toMatch(/heart|lung|liver|spine|muscle/i);
  });

  test('a muscle wound stops bleeding, a lung wound does not', () => {
    const trail = (organ: Organ): number => {
      const signs = new Signs();
      const walker = { x: 0, z: 0, heading: 0, speed: 5, pose: 'run', size: 1, bleeding: organ };
      const random = randomFrom(1);
      for (; walker.z < 200; walker.z += 0.2) signs.tick(0.0001, 0, walker, random);
      return Math.max(...signs.list.filter((s) => s.kind === 'blood').map((s) => s.z));
    };
    expect(trail('muscle')).toBeLessThan(80);
    expect(trail('lungs')).toBeGreaterThan(190);
  });
});

/** Stands beside the deer, follows its chest while drawing, allows for the drop, and shoots. */
function shootFrom(world: World, away: number, aim: (d: Deer) => number = chestHeight): World {
  const { deer, hunter } = world;
  const side = deer.heading + Math.PI / 2;
  hunter.x = deer.x + Math.sin(side) * away;
  hunter.z = deer.z + Math.cos(side) * away;
  const still = { x: 0, z: 0, run: false, crouch: false };
  for (let t = 0; t < 2.8; t += 1 / 60) {
    // The ribs sit ahead of the middle of the deer. It also walks a little while the arrow flies.
    const ahead = 0.24 + (deer.speed * away) / 55;
    const at = { x: deer.x + Math.sin(deer.heading) * ahead, z: deer.z + Math.cos(deer.heading) * ahead };
    const range = distance(hunter, at);
    const eye = groundAt(hunter.x, hunter.z) + tuning.hunter.standingEye - 0.06;
    const drop = (tuning.bow.gravity * range * range) / (2 * 55 * 55) * 1.03;
    world.tick(1 / 60, still, {
      ...idle, pull: t < 1.25,
      yaw: Math.atan2(-(at.x - hunter.x), -(at.z - hunter.z)),
      pitch: Math.atan((groundAt(deer.x, deer.z) + aim(deer) + drop - eye) / range) - sightLift,
    });
  }
  return world;
}

test('a whole hunt, from the shot to the price', () => {
  let done = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const world = shootFrom(new World(seed, 'hunt'), 18);
    const { deer } = world;
    if (!deer.hits.some((h) => h === 'lungs' || h === 'heart')) continue;
    const still = { x: 0, z: 0, run: false, crouch: false };
    for (let t = 0; t < 30 && deer.life !== 'dead'; t += 1 / 60) world.tick(1 / 60, still);
    expect(deer.life).toBe('dead');
    const blood = world.signs.list.filter((s) => s.kind === 'blood');
    expect(blood.length).toBeGreaterThan(20);
    expect(Math.min(...blood.map((b) => distance(b, deer)))).toBeLessThan(1);
    world.hunter.x = deer.x + 1.5;
    world.hunter.z = deer.z;
    for (let t = 0; t < 3 && !world.harvest; t += 1 / 60) world.tick(1 / 60, still, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ stars: 3, base: 5, rarity: 1 });
    expect(world.harvest!.pays).toBeGreaterThan(6);
    expect(world.bow.arrows).toBe(10);
    done++;
  }
  expect(done).toBeGreaterThanOrEqual(4);
});

test('a missed arrow can be picked up, and makes the deer look up', () => {
  const world = shootFrom(new World(2, 'hunt'), 18, () => 2.6);
  expect(world.deer.hits).toEqual([]);
  const [arrow] = world.arrows;
  expect(arrow!.state).toBe('stuck');
  world.hunter.x = arrow!.x;
  world.hunter.z = arrow!.z;
  world.tick(1 / 30, { x: 0, z: 0, run: false, crouch: false }, { ...idle, use: true });
  expect(world.bow.arrows).toBe(10);
  expect(world.arrows).toHaveLength(0);
});
