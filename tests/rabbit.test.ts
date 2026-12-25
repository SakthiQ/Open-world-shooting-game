import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { pierce, type Organ, type Pose } from '../src/rules/body';
import { sightLift } from '../src/rules/bow';
import { directionTo, distance, randomFrom, turn } from '../src/rules/maths';
import { blockers, grassAt, groundAt, isTallGrass, spots, warrens } from '../src/rules/meadow';
import { Rabbit } from '../src/rules/rabbit';
import { read } from '../src/rules/signs';
import { idle, World } from '../src/rules/world';
import { dayTime, person } from './helpers';

const home = warrens[0]!;
const rabbitAt = (seed = 1): Rabbit => new Rabbit(home, randomFrom(seed));
const run = (rabbit: Rabbit, seconds: number, hunter = undefined as ReturnType<typeof person> | undefined, each = () => {}): void => {
  for (let t = 0; t < seconds; t += 1 / 60) { rabbit.tick(1 / 60, hunter, dayTime); each(); }
};
const still = { x: 0, z: 0, run: false, crouch: false };

describe('where rabbits live', () => {
  test('they feed on short grass and rest in tall grass, clear of rocks and the deer', () => {
    for (const { lawn, patch, form } of warrens) {
      for (const p of [lawn, patch]) {
        expect(grassAt(p.x, p.z)).toBeLessThan(0.15);
        for (const s of spots) expect(distance(p, s)).toBeGreaterThan(25);
        for (const b of blockers) expect(distance(p, b)).toBeGreaterThan(b.radius + 4);
      }
      expect(isTallGrass(form.x, form.z)).toBe(true);
    }
  });

  test('over a day each one uses all three of its places', () => {
    const world = new World(3, 'hunt');
    const rabbits = world.animals.filter((a) => a instanceof Rabbit);
    expect(rabbits).toHaveLength(warrens.length);
    const seen = rabbits.map(() => new Set<string>());
    for (let h = 0; h < 24; h += 0.2) {
      world.skip(0.2);
      rabbits.forEach((r, i) => { if (distance(r, r.home[r.place]) < 6) seen[i]!.add(r.place); });
    }
    for (const s of seen) expect([...s].sort()).toEqual(['form', 'lawn', 'patch']);
  });
});

describe('what a rabbit does', () => {
  test('feeds in short hops with pauses between', () => {
    const rabbit = rabbitAt();
    let hops = 0;
    let moving = false;
    let paused = 0;
    run(rabbit, 60, undefined, () => {
      if (rabbit.speed > 0 && !moving) hops++;
      moving = rabbit.speed > 0;
      if (!moving) paused += 1 / 60;
    });
    expect(hops).toBeGreaterThan(8);
    expect(paused).toBeGreaterThan(30);
    expect(distance(rabbit, home.lawn)).toBeLessThan(tuning.rabbit.feedsWithin + 1);
  });

  test('freezes when it notices you, thumps, then runs', () => {
    const rabbit = rabbitAt();
    rabbit.facing = rabbit.heading = 0;
    const seen: string[] = [];
    let moved = 0;
    let thumps = 0;
    let last = { x: rabbit.x, z: rabbit.z };
    run(rabbit, 18, person({ x: rabbit.x, z: rabbit.z + 20 }), () => {
      if (seen.at(-1) !== rabbit.mood) seen.push(rabbit.mood);
      if (rabbit.mood === 'curious' || rabbit.mood === 'alarmed') moved += distance(last, rabbit);
      thumps += rabbit.sounds.filter((s) => s === 'thump').length;
      last = { x: rabbit.x, z: rabbit.z };
    });
    expect(seen).toEqual(['calm', 'curious', 'alarmed', 'fleeing']);
    expect(moved).toBe(0);
    expect(thumps).toBe(1);
  });

  test('zigzags away from you into tall grass, and comes back later', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rabbit = rabbitAt(seed);
      const from = { x: rabbit.x, z: rabbit.z - 8 };
      rabbit.awareness = 90;
      let turns = 0;
      let was = 0;
      run(rabbit, 12, person(from, { crouched: true, inTallGrass: true }), () => {
        if (rabbit.pose !== 'run') return;
        const now = Math.sign(turn(directionTo(from, rabbit), rabbit.heading));
        if (was && now !== was) turns++;
        was = now;
      });
      expect(turns).toBeGreaterThan(1);
      expect(isTallGrass(rabbit.x, rabbit.z)).toBe(true);
      expect(distance(rabbit, from)).toBeGreaterThan(18);
      run(rabbit, 120);
      expect(rabbit.mood).toBe('calm');
      expect(distance(rabbit, home.lawn)).toBeLessThan(8);
    }
  });

  test('notices you from much closer than a deer does, and never remembers you', () => {
    const rabbit = rabbitAt();
    rabbit.facing = rabbit.heading = 0;
    run(rabbit, 0.1, person({ x: rabbit.x, z: rabbit.z + 110 }));
    expect(rabbit.feels.sight).toBe(0);
    expect(rabbit.memory).toBeUndefined();
  });
});

describe('hunting a rabbit', () => {
  const side = (height: number, along: number, pose: Pose = 'graze') =>
    pierce({ x: 0, z: 0, heading: 0, pose, size: 1, species: rabbitAt().species }, { x: 2, y: height, z: along }, { x: -1, y: 0, z: 0 }, 3)?.organ;

  test('it is a small target with everything inside it', () => {
    expect(side(0.12, 0.075)).toBe('heart');
    expect(side(0.17, 0.02)).toBe('lungs');
    expect(side(0.14, -0.06)).toBe('liver');
    expect(side(0.12, -0.16)).toBe('muscle');
    expect(side(0.4, 0)).toBeUndefined();
    expect(side(0.15, 0.5)).toBeUndefined();
  });

  test('hits bring it down much sooner than a deer', () => {
    const ran = (organ: Organ, seed: number): number => {
      const rabbit = rabbitAt(seed);
      rabbit.strike(organ, { x: rabbit.x, z: rabbit.z - 10 });
      let far = 0;
      let last = { x: rabbit.x, z: rabbit.z };
      run(rabbit, 70, undefined, () => { far += distance(last, rabbit); last = { x: rabbit.x, z: rabbit.z }; });
      expect(rabbit.life).toBe('dead');
      return far;
    };
    for (let s = 1; s < 8; s++) {
      expect(ran('heart', s)).toBeLessThan(13);
      expect(ran('lungs', s)).toBeLessThan(30);
      expect(ran('liver', s)).toBeLessThan(45);
    }
  });

  test('its tracks and droppings say what it is', () => {
    const world = new World(3, 'hunt');
    const mine = world.signs.list.filter((s) => s.kind !== 'blood' && s.by === 'rabbit');
    const print = mine.find((s) => s.kind === 'print' && !s.running)!;
    const dropping = mine.find((s) => s.kind === 'dropping')!;
    expect(read(print, print.at).title).toMatch(/^Hopping /);
    expect(read(print, print.at).detail).toMatch(/rabbit\. Minutes old/);
    expect(read(dropping, dropping.at).detail).toBe('Rabbit. Minutes old');
  });

  test('a clean shot pays 75 cents for an average one, and it goes in your pocket', () => {
    const world = new World(3, 'hunt');
    const rabbit = world.animals.find((a) => a instanceof Rabbit)!;
    Object.assign(rabbit, { size: 1 });
    rabbit.strike('heart', world.hunter);
    for (let t = 0; t < 10; t += 0.1) world.tick(0.1, still);
    world.hunter.x = rabbit.x + 1;
    world.hunter.z = rabbit.z;
    for (let t = 0; t < 3 && !world.harvest; t += 0.1) world.tick(0.1, still, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ animal: 'Rabbit', stars: 3, base: 0.5, pays: 0.75 });
    expect(world.animals).not.toContain(rabbit);
    expect(world.quarry).toBeUndefined();
  });
});

/** Walks towards the nearest rabbit, and shoots once it is close. Gives how near it got and what it hit. */
function stalk(seed: number, careful: boolean): { nearest: number; hits: number } {
  const world = new World(seed, 'hunt');
  const { hunter } = world;
  const rabbit = world.animals.find((a): a is Rabbit => a instanceof Rabbit)!;
  // Comes from downwind when careful.
  const side = careful ? world.wind.direction : world.wind.direction + Math.PI;
  hunter.x = rabbit.x + Math.sin(side) * 45;
  hunter.z = rabbit.z + Math.cos(side) * 45;
  let nearest = Infinity;
  for (let t = 0, pulled = 0; t < 240 && !rabbit.hits.length; t += 1 / 60) {
    const away = distance(hunter, rabbit);
    if (rabbit.mood !== 'fleeing') nearest = Math.min(nearest, away);
    else break;
    const inRange = away < 11;
    pulled = inRange ? pulled + 1 / 60 : 0;
    const go = !inRange && (!careful || rabbit.awareness < 25);
    const eye = groundAt(hunter.x, hunter.z) + (careful ? tuning.hunter.crouchedEye : tuning.hunter.standingEye) - 0.06;
    const drop = (tuning.bow.gravity * away * away) / (2 * 55 * 55);
    const dx = rabbit.x + Math.sin(rabbit.heading) * 0.03 - hunter.x;
    const dz = rabbit.z + Math.cos(rabbit.heading) * 0.03 - hunter.z;
    world.tick(1 / 60, { x: go ? dx / away : 0, z: go ? dz / away : 0, run: false, crouch: careful }, {
      ...idle, pull: inRange && pulled % 2.4 < 1.3, yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan((groundAt(rabbit.x, rabbit.z) + 0.15 + drop - eye) / away) - sightLift,
    });
  }
  return { nearest, hits: rabbit.hits.length };
}

describe('playing it', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  test('someone who creeps up from downwind usually gets a shot and hits', { timeout: 60000 }, () => {
    const tries = seeds.map((s) => stalk(s, true));
    expect(tries.filter((t) => t.nearest < 11).length).toBeGreaterThanOrEqual(7);
    expect(tries.filter((t) => t.hits > 0).length).toBeGreaterThanOrEqual(6);
  });

  test('someone who walks straight up with the wind behind them scares it first', { timeout: 60000 }, () => {
    expect(seeds.map((s) => stalk(s, false)).filter((t) => t.nearest < 11).length).toBeLessThanOrEqual(2);
  });
});
