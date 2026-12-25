import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { Bear, Cub, type Stand } from '../src/rules/bear';
import { pierce, type Organ, type Pose } from '../src/rules/body';
import { directionTo, distance, randomFrom } from '../src/rules/maths';
import { bearSpots, blockers, spots, warrens } from '../src/rules/meadow';
import type { Presence } from '../src/rules/senses';
import { read } from '../src/rules/signs';
import { idle, World } from '../src/rules/world';
import { dayTime, person } from './helpers';

const step = 1 / 60;
const still = { x: 0, z: 0, run: false, crouch: false };
const old = (seed = 1): Bear => new Bear('old', randomFrom(seed));
const { bear: ways } = tuning;

/** What the person does each moment, given the bear and how long it has been. */
type Doing = (hunter: Presence, bear: Bear, t: number) => void;
const stand: Doing = () => {};
const move = (hunter: Presence, bear: Bear, speed: number): void => {
  const way = directionTo(hunter, bear);
  hunter.x += Math.sin(way) * speed * step;
  hunter.z += Math.cos(way) * speed * step;
};
const backAway: Doing = (h, b) => move(h, b, -tuning.hunter.walkSpeed);
const comeCloser: Doing = (h, b) => { if (distance(h, b) > 1.5) move(h, b, tuning.hunter.walkSpeed); };
const runAway: Doing = (h, b) => { h.running = true; move(h, b, -tuning.hunter.runSpeed); };

interface Told { stands: Stand[]; swipes: number; missed: number; at: Partial<Record<Stand, number>>; nearest: number }
/** Meets a bear that has just noticed someone this far in front of it. */
function meet(bear: Bear, away: number, seconds: number, doing: Doing): Told {
  const hunter: Presence = person({ x: bear.x, z: bear.z + away });
  bear.heading = bear.facing = 0;
  bear.awareness = Math.max(bear.awareness, 62);
  const told: Told = { stands: [], swipes: 0, missed: 0, at: {}, nearest: Infinity };
  for (let t = 0; t < seconds; t += step) {
    // Nobody backs away before they have seen the warning.
    if (bear.stand !== 'none' && t > 1) doing(hunter, bear, t);
    bear.tick(step, hunter, dayTime);
    if (told.stands.at(-1) !== bear.stand) { told.stands.push(bear.stand); told.at[bear.stand] ??= t; }
    told.swipes += bear.sounds.filter((s) => s === 'swipe').length;
    told.missed += bear.sounds.filter((s) => s === 'swing').length;
    told.nearest = Math.min(told.nearest, distance(bear, hunter));
  }
  return told;
}

describe('where bears live', () => {
  test('their places are clear of rocks, the deer, and where you start', () => {
    for (const s of [...bearSpots.old, ...bearSpots.mother]) {
      expect(distance(s, { x: 14, z: -160 })).toBeGreaterThan(100);
      for (const d of spots) expect(distance(s, d)).toBeGreaterThan(30);
      for (const w of warrens) expect(distance(s, w.lawn)).toBeGreaterThan(20);
      if (s.need !== 'bed') for (const b of blockers) expect(distance(s, b)).toBeGreaterThan(b.radius + 1.5);
    }
    for (const need of ['food', 'water', 'bed']) {
      const [a, b] = bearSpots.old.filter((s) => s.need === need);
      expect(distance(a!, b!)).toBeGreaterThan(80);
    }
  });

  test('over a day each one feeds, drinks and sleeps, and the cub keeps up', () => {
    const world = new World(3, 'hunt');
    const bears = world.animals.filter((a): a is Bear => a instanceof Bear);
    const cub = world.animals.find((a): a is Cub => a instanceof Cub)!;
    expect(bears).toHaveLength(3);
    const seen = bears.map(() => new Set<string>());
    for (let h = 0; h < 24; h += 0.2) {
      world.skip(0.2);
      bears.forEach((b, i) => { if (b.goal && distance(b, b.goal) < 10) seen[i]!.add(b.need); });
      expect(distance(cub, cub.mother)).toBeLessThan(12);
    }
    for (const s of seen) expect([...s].sort()).toEqual(['bed', 'food', 'water']);
  });
});

describe('keeping away from you', () => {
  test('one that notices you from a distance runs, and never fights', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const bear = old(seed);
      const hunter = person({ x: bear.x, z: bear.z + 30 });
      bear.heading = bear.facing = 0;
      const stands = new Set<string>();
      for (let t = 0; t < 25; t += step) { bear.tick(step, hunter, dayTime); stands.add(bear.stand); }
      expect(bear.mood).toBe('fleeing');
      expect(distance(bear, hunter)).toBeGreaterThan(60);
      expect([...stands]).toEqual(['none']);
    }
  });

  test('the old bear learns to avoid a place, and the mother does not', () => {
    const goes = (bear: Bear): string => {
      for (let i = 0; i < 3; i++) bear.memory?.scare(bearSpots.old[0]!, 'sight');
      bear.tick(step, undefined, dayTime);
      return bear.goal!.name;
    };
    expect(goes(old())).toBe('West berries');
    const mother = new Bear('mother', randomFrom(1));
    expect(mother.memory).toBeUndefined();
    expect(goes(mother)).toBe('East berries');
  });
});

describe('standing up to you', () => {
  test('warns first, then bluffs, and always stops short', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const told = meet(old(seed), 9, 9, stand);
      expect(told.stands.filter((s) => s !== 'none')).toEqual(['warning', 'bluff', 'faceOff']);
      expect(told.at.bluff! - told.at.warning!).toBeGreaterThanOrEqual(ways.warnSeconds - 0.02);
      expect(told.nearest).toBeGreaterThan(ways.swipeReach + 0.8);
      expect(told.swipes + told.missed).toBe(0);
    }
  });

  test('standing your ground ends the bluff', () => {
    const bear = old();
    const told = meet(bear, 9, 14, stand);
    expect(told.stands).not.toContain('charge');
    expect(bear.mood).toBe('fleeing');
  });

  test('so does backing away slowly', () => {
    for (const away of [4, 7, 10]) {
      const told = meet(old(), away, 20, backAway);
      expect(told.stands).not.toContain('charge');
      expect(told.swipes).toBe(0);
    }
  });

  test('running makes it charge, and it is faster than you', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const told = meet(old(seed), 7, 20, runAway);
      expect(told.stands).toContain('charge');
      expect(told.swipes).toBeGreaterThan(0);
    }
  });

  test('walking at it makes it charge and swipe, once if it was only cornered', () => {
    const told = meet(old(), 9, 20, comeCloser);
    expect(told.stands).toContain('charge');
    expect(told.swipes).toBe(1);
  });

  test('afterwards it leaves you alone for a while', () => {
    const bear = old();
    meet(bear, 9, 14, stand);
    bear.mood = 'curious';
    bear.pose = 'watch';
    const again = meet(bear, 9, 5, stand);
    expect(again.stands).toEqual(['none']);
  });
});

describe('a mother with a cub', () => {
  const family = (): { mother: Bear; cub: Cub } => {
    const mother = new Bear('mother', randomFrom(4));
    return { mother, cub: new Cub(mother, randomFrom(5)) };
  };

  test('stands up to you from much further off', () => {
    const { mother } = family();
    expect(meet(mother, 24, 3, stand).stands).toContain('warning');
    expect(meet(old(), 24, 3, stand).stands).not.toContain('warning');
  });

  test('also when it is the cub you are near', () => {
    const { mother, cub } = family();
    Object.assign(cub, { x: mother.x, z: mother.z + 25 });
    expect(meet(mother, 40, 1, stand).stands).toContain('warning');
  });

  test('can still be backed away from', () => {
    const { mother } = family();
    const told = meet(mother, 15, 25, backAway);
    expect(told.stands).not.toContain('charge');
  });

  test('the cub gets behind her, and arrows pass it by', () => {
    const world = new World(3, 'hunt');
    const cub = world.animals.find((a): a is Cub => a instanceof Cub)!;
    const { mother } = cub;
    world.hunter.x = mother.x + 16;
    world.hunter.z = mother.z;
    mother.awareness = 70;
    for (let t = 0; t < 2.5; t += step) world.tick(step, still);
    expect(mother.stand).toBe('warning');
    expect(distance(cub, world.hunter)).toBeGreaterThan(distance(mother, world.hunter));
    world.arrows.push({ x: cub.x + 1, y: 1000, z: cub.z, vx: -55, vy: 0, vz: 0, state: 'flying', age: 0 });
    expect(cub.spared).toBe(true);
    expect(cub.hits).toHaveLength(0);
  });
});

describe('what a swipe does to you', () => {
  test('takes 35 health, and three put you on the ground', () => {
    const world = new World(3, 'hunt');
    const bear = world.animals.find((a): a is Bear => a instanceof Bear)!;
    const { hunter } = world;
    let swiped = 0;
    let fell = false;
    for (let round = 0; round < 3; round++) {
      Object.assign(bear, { stand: 'charge', mood: 'defending', truce: 0, held: 0, reason: 'cornered', swipes: 0, swinging: -1, pose: 'stamp' });
      for (let t = 0; t < 3 && swiped === round; t += step) {
        hunter.x = bear.x + 1.5;
        hunter.z = bear.z;
        world.tick(step, still);
        swiped += world.happenings.filter((h) => h.what === 'swiped').length;
        fell ||= world.happenings.some((h) => h.what === 'collapsed');
      }
      expect(hunter.health.points).toBe(Math.max(0, 100 - 35 * (round + 1)));
    }
    expect([swiped, fell, world.beaten]).toEqual([3, true, true]);
  });

  test('misses if you dash to the side in time', () => {
    const bear = old();
    const hunter = person({ x: bear.x, z: bear.z + 2 });
    Object.assign(bear, { stand: 'charge', mood: 'defending', awareness: 90, heading: 0 });
    let landed = 0;
    let missed = 0;
    for (let t = 0; t < 1.4; t += step) {
      if (bear.swinging >= 0) hunter.x += tuning.hunter.runSpeed * step;
      bear.tick(step, hunter, dayTime);
      landed += bear.sounds.filter((s) => s === 'swipe').length;
      missed += bear.sounds.filter((s) => s === 'swing').length;
    }
    expect([landed, missed]).toEqual([0, 1]);
  });
});

describe('hitting a bear', () => {
  const { species } = old();
  const side = (height: number, along: number, power = 2, pose: Pose = 'walk'): ReturnType<typeof pierce> =>
    pierce({ x: 0, z: 0, heading: 0, pose, size: 1, species }, { x: 2, y: height, z: along }, { x: -1, y: 0, z: 0 }, 3, power);

  test('behind the front leg reaches the heart and lungs', () => {
    expect(side(0.5, 0.25)?.organ).toBe('heart');
    expect(side(0.65, 0.15)?.organ).toBe('lungs');
    expect(side(0.6, -0.12)?.organ).toBe('liver');
    expect(side(0.6, -0.5)?.organ).toBe('muscle');
    expect(side(1.4, 0)).toBeUndefined();
  });

  test('the shoulder bone stops an arrow from the wooden bow, but not from a stronger one', () => {
    expect(side(0.66, 0.4)).toMatchObject({ organ: 'muscle', bone: true });
    expect(side(0.66, 0.4, 3)?.bone).toBeUndefined();
    expect(side(0.66, 0.4, 3)?.organ).toBe('lungs');
  });

  test('up on its hind legs, its chest is high', () => {
    const front = (height: number): string | undefined =>
      pierce({ x: 0, z: 0, heading: 0, pose: 'watch', size: 1, species }, { x: 0, y: height, z: 3 }, { x: 0, y: 0, z: -1 }, 4)?.organ;
    expect(['heart', 'lungs']).toContain(front(1.15));
    expect(front(2.6)).toBeUndefined();
  });

  test('shot from a distance it runs, and falls where the design says', () => {
    const ran = (organ: Organ, seed: number): number => {
      const bear = old(seed);
      bear.strike(organ, { x: bear.x, z: bear.z - 25 });
      let far = 0;
      let last = { x: bear.x, z: bear.z };
      for (let t = 0; t < 60 && bear.life !== 'dead'; t += step) {
        bear.tick(step, person({ x: last.x + 200, z: last.z }), dayTime);
        far += distance(last, bear);
        last = { x: bear.x, z: bear.z };
      }
      expect(bear.life).toBe('dead');
      return far;
    };
    for (let s = 1; s < 8; s++) {
      expect(ran('heart', s)).toBeLessThan(50);
      expect(ran('lungs', s)).toBeLessThan(120);
    }
  });

  test('followed while wounded, it turns, warns, and can still be calmed', () => {
    const wounded = (): Bear => {
      const bear = old(2);
      bear.strike('liver', { x: bear.x, z: bear.z - 25 });
      Object.assign(bear, { runLeft: 0, pose: 'rest' });
      return bear;
    };
    const calm = meet(wounded(), 18, 14, stand);
    expect(calm.stands).toContain('warning');
    expect(calm.stands).not.toContain('charge');
    const rash = meet(wounded(), 18, 20, comeCloser);
    expect(rash.stands).toContain('charge');
  });

  test('hit during a bluff, it charges at once', () => {
    const bear = old(3);
    const hunter = person({ x: bear.x, z: bear.z + 9 });
    bear.heading = bear.facing = 0;
    bear.awareness = 62;
    for (let t = 0; t < 12 && bear.stand !== 'faceOff'; t += step) bear.tick(step, hunter, dayTime);
    bear.strike('muscle', hunter);
    expect(bear.stand).toBe('charge');
  });

  test('a dying bear cannot fight for ever', () => {
    const bear = old(3);
    const hunter = person({ x: bear.x, z: bear.z + 8 });
    bear.strike('heart', hunter);
    let t = 0;
    for (; t < 20 && bear.life !== 'dead'; t += step) bear.tick(step, hunter, dayTime);
    expect(bear.life).toBe('dead');
    expect(t).toBeLessThan(13);
  });

  test('its tracks say what it is, a cub\'s say its mother is near, and a clean shot pays $15 for an average one', () => {
    const world = new World(3, 'hunt');
    const prints = world.signs.list.filter((s) => s.kind === 'print' && s.by === 'bear');
    const details = prints.map((p) => read(p, p.at).detail);
    expect(details.some((d) => /big bear|huge bear/.test(d))).toBe(true);
    expect(details.some((d) => d.startsWith('A cub. Its mother is close by'))).toBe(true);
    const bear = world.animals.find((a): a is Bear => a instanceof Bear)!;
    Object.assign(bear, { size: 1 });
    bear.strike('heart', { x: bear.x, z: bear.z - 30 });
    for (let t = 0; t < 20 && bear.life !== 'dead'; t += 0.1) world.tick(0.1, still);
    world.hunter.x = bear.x + 1.5;
    world.hunter.z = bear.z;
    for (let t = 0; t < 4 && !world.harvest; t += 0.1) world.tick(0.1, still, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ animal: 'Black bear', stars: 3, base: 10, pays: 15 });
    expect(world.pack.carriedWorth).toBe(15);
  });
});
