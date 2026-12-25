import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { pierce } from '../src/rules/body';
import { sightLift } from '../src/rules/bow';
import { directionTo, distance, randomFrom, turn } from '../src/rules/maths';
import { blockers, grassAt, groundAt, oldPines, spots, trunkAt, warrens } from '../src/rules/meadow';
import { Rabbit } from '../src/rules/rabbit';
import { read } from '../src/rules/signs';
import { Squirrel } from '../src/rules/squirrel';
import { idle, World } from '../src/rules/world';
import { dayTime, person } from './helpers';

const home = oldPines[0]!;
const squirrelAt = (seed = 1): Squirrel => new Squirrel(home, randomFrom(seed));
const run = (s: Squirrel, seconds: number, hunter = undefined as ReturnType<typeof person> | undefined, each = () => {}): void => {
  for (let t = 0; t < seconds; t += 1 / 60) { s.tick(1 / 60, hunter, dayTime); each(); }
};
const still = { x: 0, z: 0, run: false, crouch: false };
/** A squirrel already up its trunk, scolding someone to the east. */
const treed = (seed = 1): { squirrel: Squirrel; hunter: ReturnType<typeof person> } => {
  const squirrel = squirrelAt(seed);
  const hunter = person({ x: home.x + 11, z: home.z });
  squirrel.awareness = 90;
  run(squirrel, 6, hunter);
  return { squirrel, hunter };
};

describe('where squirrels live', () => {
  test('each has an old pine with needles under it, away from the deer and rabbits', () => {
    expect(new Set(oldPines).size).toBe(9);
    for (const t of oldPines) {
      expect(blockers).toContain(t);
      expect(grassAt(t.x + 3, t.z)).toBeLessThan(0.15);
      for (const s of spots) expect(distance(s, t)).toBeGreaterThan(40);
      for (const w of warrens) for (const p of [w.lawn, w.patch]) expect(distance(p, t)).toBeGreaterThan(15);
    }
  });
});

describe('what a squirrel does', () => {
  test('goes back and forth between the ground and its tree, and never strays', () => {
    const squirrel = squirrelAt();
    let ups = 0;
    let was = 0;
    let onGround = 0;
    run(squirrel, 900, undefined, () => {
      if (squirrel.up > 0 && was === 0) ups++;
      was = squirrel.up;
      if (squirrel.up === 0) onGround += 1 / 60;
      expect(distance(squirrel, home)).toBeLessThan(tuning.squirrel.feedsWithin + 1.5);
    });
    expect(ups).toBeGreaterThan(3);
    expect(onGround).toBeGreaterThan(450);
  });

  test('sleeps up in its tree at night', () => {
    const squirrel = squirrelAt();
    for (let t = 0; t < 60; t += 1 / 60) squirrel.tick(1 / 60, undefined, { ...dayTime, hour: 23, night: true });
    expect(squirrel.up).toBeGreaterThan(4);
    expect(squirrel.pose).toBe('rest');
  });

  test('scared, it runs up the trunk and scolds you from your side of it', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { squirrel, hunter } = treed(seed);
      expect(squirrel.mood).toBe('fleeing');
      expect(squirrel.up).toBeCloseTo(tuning.squirrel.scoldHeight, 1);
      expect(distance(squirrel, home)).toBeCloseTo(trunkAt(home, squirrel.up), 5);
      expect(Math.abs(turn(directionTo(home, squirrel), directionTo(home, hunter)))).toBeLessThan(0.3);
      let scolds = 0;
      run(squirrel, 5, hunter, () => { scolds += squirrel.sounds.filter((s) => s === 'scold').length; });
      expect(scolds).toBeGreaterThanOrEqual(2);
    }
  });

  test('climbs out of sight if you come close, or an arrow lands by it', () => {
    const { squirrel } = treed();
    run(squirrel, 4, person({ x: home.x + 4, z: home.z }));
    expect(squirrel.up).toBeGreaterThan(5);
    const other = treed(2);
    other.squirrel.startle({ x: home.x + 1, z: home.z });
    run(other.squirrel, 4, other.hunter);
    expect(other.squirrel.up).toBeGreaterThan(5);
  });

  test('comes down again once it can no longer tell you are there', () => {
    const { squirrel } = treed();
    let down = false;
    run(squirrel, 150, undefined, () => { down ||= squirrel.up === 0; });
    expect(down).toBe(true);
    expect(squirrel.mood).toBe('calm');
  });
});

describe('its scolding', () => {
  test('makes other animals nearby look up, but does not scare them off', () => {
    const world = new World(3, 'hunt');
    const squirrel = world.animals.find((a) => a instanceof Squirrel)!;
    const [near, far] = world.animals.filter((a) => a instanceof Rabbit) as [Rabbit, Rabbit];
    // The hunter is where only the squirrel can notice them.
    Object.assign(near, { x: squirrel.x + 40, z: squirrel.z });
    world.hunter.x = squirrel.x - 9;
    world.hunter.z = squirrel.z;
    squirrel.awareness = 95;
    let told = 0;
    const moods = new Set<string>();
    for (let t = 0; t < 8; t += 1 / 60) {
      world.tick(1 / 60, still);
      told += world.happenings.filter((h) => h.what === 'warned').length;
      moods.add(near.mood);
    }
    expect(told).toBe(1);
    expect(moods).toContain('curious');
    expect(moods).not.toContain('fleeing');
    expect(far.mood).toBe('calm');
  });
});

describe('hunting a squirrel', () => {
  test('it can be hit on the trunk, and only there', () => {
    const { squirrel } = treed();
    const from = { x: squirrel.x + 3, y: 0, z: squirrel.z };
    const shot = (height: number): string | undefined => pierce(squirrel, { ...from, y: height }, { x: -1, y: 0, z: 0 }, 4)?.organ;
    expect(squirrel.cling).toBe('down');
    // Nose down, so the chest is lower than the hips.
    expect(['heart', 'lungs']).toContain(shot(-0.05 * squirrel.size));
    expect(shot(0.3)).toBeUndefined();
    expect(shot(-0.3)).toBeUndefined();
  });

  test('a hit on the trunk drops it dead at the foot of the tree', () => {
    const { squirrel, hunter } = treed();
    squirrel.strike('lungs', hunter);
    expect(squirrel.life).toBe('dead');
    run(squirrel, 2, hunter);
    expect(squirrel.up).toBe(0);
    expect(squirrel.cling).toBeUndefined();
    expect(distance(squirrel, home)).toBeLessThan(1);
  });

  test('a real arrow from ten metres away can bring it down', () => {
    const world = new World(3, 'hunt');
    const squirrel = world.animals.find((a): a is Squirrel => a instanceof Squirrel)!;
    const { hunter } = world;
    hunter.x = squirrel.home.x + 10;
    hunter.z = squirrel.home.z;
    squirrel.awareness = 95;
    for (let t = 0; t < 40 && !squirrel.hits.length; t += 1 / 60) {
      const away = distance(hunter, squirrel);
      const eye = groundAt(hunter.x, hunter.z) + tuning.hunter.standingEye - 0.06;
      const drop = (tuning.bow.gravity * away * away) / (2 * 55 * 55);
      world.tick(1 / 60, still, {
        ...idle, pull: t > 4 && t % 3 < 1.5, yaw: Math.atan2(hunter.x - squirrel.x, hunter.z - squirrel.z),
        pitch: Math.atan((groundAt(squirrel.x, squirrel.z) + squirrel.up - 0.03 + drop - eye) / away) - sightLift,
      });
    }
    expect(squirrel.hits.length).toBeGreaterThan(0);
  });

  test('its trail stops at the tree and says so', () => {
    const world = new World(3, 'hunt');
    const prints = world.signs.list.filter((s) => s.kind === 'print' && s.by === 'squirrel');
    expect(prints.length).toBeGreaterThan(50);
    for (const p of prints) expect(Math.min(...oldPines.map((t) => distance(t, p)))).toBeGreaterThan(0.349);
    expect(prints.some((p) => read(p, p.at).detail.endsWith('They stop at the tree'))).toBe(true);
    expect(read(prints[0]!, prints[0]!.at).title).toMatch(/^Bounding /);
  });

  test('a clean shot pays 45 cents for an average one', () => {
    const world = new World(3, 'hunt');
    const squirrel = world.animals.find((a) => a instanceof Squirrel)!;
    Object.assign(squirrel, { size: 1 });
    squirrel.strike('heart', world.hunter);
    for (let t = 0; t < 10; t += 0.1) world.tick(0.1, still);
    expect(squirrel.life).toBe('dead');
    world.hunter.x = squirrel.x + 1;
    world.hunter.z = squirrel.z;
    for (let t = 0; t < 4 && !world.harvest; t += 0.1) world.tick(0.1, still, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ animal: 'Squirrel', stars: 3, base: 0.3, pays: 0.45 });
  });
});
