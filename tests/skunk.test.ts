import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { pierce } from '../src/rules/body';
import { directionTo, distance, randomFrom, turn } from '../src/rules/maths';
import { blockers, dens, grassAt, spots, warrens } from '../src/rules/meadow';
import { scentPerBreath } from '../src/rules/senses';
import { read } from '../src/rules/signs';
import { placeAt, Skunk } from '../src/rules/skunk';
import { idle, World } from '../src/rules/world';
import { dayTime, person } from './helpers';

const home = dens[0]!;
const skunkAt = (seed = 1): Skunk => new Skunk(home, randomFrom(seed));
type Person = ReturnType<typeof person>;
const step = 1 / 60;
const run = (s: Skunk, seconds: number, hunter?: Person, each: (t: number) => void = () => {}): void => {
  for (let t = 0; t < seconds; t += step) { s.tick(step, hunter, dayTime); each(t); }
};
const still = { x: 0, z: 0, run: false, crouch: false };
/** Stands this far in front of a skunk that has already noticed. */
const facing = (away: number, seed = 1): { skunk: Skunk; hunter: Person } => {
  const skunk = skunkAt(seed);
  skunk.awareness = 50;
  return { skunk, hunter: person({ x: skunk.x, z: skunk.z + away }) };
};

describe('where skunks live', () => {
  test('they dig in torn-up ground and sleep beside a rock', () => {
    for (const { bed, evening, morning } of dens) {
      for (const p of [evening, morning]) {
        expect(grassAt(p.x, p.z)).toBeLessThan(0.1);
        for (const s of spots) expect(distance(s, p)).toBeGreaterThan(25);
        for (const w of warrens) expect(distance(w.lawn, p)).toBeGreaterThan(18);
        for (const b of blockers) expect(distance(b, p)).toBeGreaterThan(b.radius + 4);
      }
      expect(blockers.some((b) => b.kind === 'rock' && distance(b, bed) < b.radius + 0.5)).toBe(true);
    }
    expect([placeAt(6), placeAt(12), placeAt(18), placeAt(2)]).toEqual(['morning', 'bed', 'evening', 'morning']);
  });

  test('over a day each one digs in both places and sleeps in its bed', () => {
    const world = new World(3, 'hunt');
    const skunks = world.animals.filter((a): a is Skunk => a instanceof Skunk);
    expect(skunks).toHaveLength(4);
    const seen = skunks.map(() => new Set<string>());
    for (let h = 0; h < 24; h += 0.25) {
      world.skip(0.25);
      skunks.forEach((s, i) => { if (distance(s, s.home[s.place]) < 5) seen[i]!.add(s.place); });
    }
    for (const s of seen) expect([...s].sort()).toEqual(['bed', 'evening', 'morning']);
  });
});

describe('its warnings', () => {
  test('seeing you never makes it run', () => {
    const skunk = skunkAt();
    skunk.heading = skunk.facing = 0;
    const moods = new Set<string>();
    run(skunk, 60, person({ x: skunk.x, z: skunk.z + 12 }, { noise: 25 }), () => moods.add(skunk.mood));
    expect(moods).toContain('curious');
    expect(moods).not.toContain('fleeing');
    expect(moods).not.toContain('alarmed');
  });

  test('stamps, then lifts its tail, then sprays, with time to leave after each', () => {
    const { skunk, hunter } = facing(3);
    const began: Partial<Record<number, number>> = {};
    let sprayed = 0;
    let stamps = 0;
    run(skunk, 12, hunter, (t) => {
      began[skunk.stage] ??= t;
      stamps += skunk.sounds.filter((s) => s === 'stamp').length;
      if (!sprayed && skunk.sounds.includes('spray')) sprayed = t;
    });
    expect(stamps).toBeGreaterThanOrEqual(3);
    expect(began[2]! - began[1]!).toBeGreaterThanOrEqual(tuning.skunk.stampSeconds - 0.02);
    expect(began[3]! - began[2]!).toBeGreaterThanOrEqual(tuning.skunk.tailSeconds - 0.02);
    expect(sprayed - began[3]!).toBeGreaterThanOrEqual(tuning.skunk.aimSeconds - 0.02);
  });

  test('turns its back before it sprays', () => {
    const { skunk, hunter } = facing(3);
    let back = 0;
    run(skunk, 12, hunter, () => { if (skunk.sounds.includes('spray')) back = Math.abs(turn(skunk.heading, directionTo(skunk, hunter))); });
    expect(back).toBeGreaterThan(2.8);
  });

  test('backing away at a crouch is always quick enough, even from right beside it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { skunk, hunter } = facing(1.5, seed);
      let caught = false;
      let warned = 0;
      run(skunk, 25, hunter, () => {
        if (skunk.stage > 0) warned += step;
        // A second to react, then slowly straight back.
        if (warned > 1) hunter.z += tuning.hunter.crouchSpeed * step;
        caught ||= skunk.sounds.includes('spray') && skunk.reaches(hunter);
      });
      expect(caught).toBe(false);
      expect(skunk.stage).toBe(0);
    }
  });

  test('standing further off only gets you stamped at, and it settles once you leave', () => {
    const { skunk, hunter } = facing(7);
    run(skunk, 10, hunter);
    expect(skunk.stage).toBe(1);
    hunter.z += 5;
    run(skunk, 3, hunter);
    expect(skunk.stage).toBe(0);
    expect(skunk.mood).not.toBe('defending');
  });

  test('cannot spray twice in a row', () => {
    const { skunk, hunter } = facing(2);
    let sprays = 0;
    run(skunk, 80, hunter, () => {
      hunter.x = skunk.x; hunter.z = skunk.z + 2;
      sprays += skunk.sounds.filter((s) => s === 'spray').length;
    });
    expect(sprays).toBe(1);
  });
});

describe('being sprayed', () => {
  const sprayed = (): World => {
    const world = new World(3, 'hunt');
    const skunk = world.animals.find((a): a is Skunk => a instanceof Skunk)!;
    skunk.awareness = 60;
    const seen: string[] = [];
    for (let t = 0; t < 12 && !world.hunter.sprayed; t += step) {
      world.hunter.x = skunk.x + 2;
      world.hunter.z = skunk.z;
      world.tick(step, still);
      seen.push(...world.happenings.map((h) => h.what));
    }
    expect(seen).toContain('sprayed');
    return world;
  };

  test('makes your scent carry three times as far, fading over four minutes', () => {
    const world = sprayed();
    const { hunter } = world;
    expect(hunter.stink).toBeCloseTo(3, 1);
    const wind = { direction: 0, speed: 0 };
    expect(scentPerBreath({ x: 0, z: 100 }, { x: 0, z: 0 }, wind)).toBe(0);
    expect(scentPerBreath({ x: 0, z: 100 }, { x: 0, z: 0, stink: hunter.stink }, wind)).toBeGreaterThan(0);
    hunter.x = 14; hunter.z = -175;
    for (let t = 0; t < 120; t += 0.1) hunter.tick(0.1, still);
    expect(hunter.stink).toBeCloseTo(2, 1);
    for (let t = 0; t < 121; t += 0.1) hunter.tick(0.1, still);
    expect(hunter.stink).toBe(1);
  });

  test('misses anyone who has stepped out of reach', () => {
    const skunk = skunkAt();
    expect(skunk.reaches({ x: skunk.x + 4, z: skunk.z })).toBe(true);
    expect(skunk.reaches({ x: skunk.x + 5, z: skunk.z })).toBe(false);
  });
});

describe('hunting a skunk', () => {
  test('it has a body to hit', () => {
    const side = (height: number, along: number): string | undefined =>
      pierce({ x: 0, z: 0, heading: 0, pose: 'walk', size: 1, species: skunkAt().species }, { x: 2, y: height, z: along }, { x: -1, y: 0, z: 0 }, 3)?.organ;
    expect(side(0.12, 0.105)).toBe('heart');
    expect(side(0.17, 0.05)).toBe('lungs');
    expect(side(0.15, -0.09)).toBe('liver');
    expect(side(0.15, -0.2)).toBe('muscle');
    expect(side(0.5, 0)).toBeUndefined();
  });

  test('wounded, it only waddles off, and falls close by', () => {
    for (let seed = 1; seed < 6; seed++) {
      const skunk = skunkAt(seed);
      const from = { x: skunk.x, z: skunk.z };
      skunk.strike('lungs', { x: skunk.x, z: skunk.z - 12 });
      let top = 0;
      run(skunk, 60, undefined, () => { top = Math.max(top, skunk.speed); });
      expect(skunk.life).toBe('dead');
      expect(top).toBeLessThanOrEqual(tuning.skunk.fleeSpeed);
      expect(distance(from, skunk)).toBeLessThan(32);
    }
  });

  test('its tracks say what it is, and a clean shot pays 90 cents for an average one', () => {
    const world = new World(3, 'hunt');
    const print = world.signs.list.find((s) => s.kind === 'print' && s.by === 'skunk' && !s.running)!;
    expect(read(print, print.at).title).toMatch(/^Waddling /);
    const skunk = world.animals.find((a) => a instanceof Skunk)!;
    Object.assign(skunk, { size: 1 });
    skunk.strike('heart', world.hunter);
    for (let t = 0; t < 15; t += 0.1) world.tick(0.1, still);
    world.hunter.x = skunk.x + 1;
    world.hunter.z = skunk.z;
    for (let t = 0; t < 4 && !world.harvest; t += 0.1) world.tick(0.1, still, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ animal: 'Skunk', stars: 3, base: 0.6, pays: 0.9 });
  });
});
