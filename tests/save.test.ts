import { describe, expect, test } from 'vitest';
import { distance } from '../src/rules/maths';
import { bearSpots, camp, dens, oldPines, spots, warrens } from '../src/rules/meadow';
import { load, save, type Saved } from '../src/rules/save';
import { idle, World } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const still = { x: 0, z: 0, run: false, crouch: false };
const step = 1 / 60;
const play = (world: World, seconds: number, steps = still, actions = idle): void => { for (let t = 0; t < seconds; t += step) world.tick(step, steps, actions); };
/** Through text and back, the way a browser keeps it. */
const reopened = (world: World): World => load(JSON.parse(JSON.stringify(save(world))) as Saved);
const everyone = (world: World): unknown => world.animals.map((a) => [a.homeNumber, a.x, a.z, a.heading, a.pose, a.mood, a.awareness, a.life, a.size, a.up, a.hits, a.memory?.places]);
const bear = (world: World) => world.animals.find((a) => a.homeNumber === 31)!;

describe('sleeping', () => {
  test('sells the pelts and wakes you rested the next morning', () => {
    const world = new World(4, 'hunt');
    world.pack.money = 2;
    world.pack.add(6.75);
    world.hunter.health.hurt(50);
    world.bow.arrows = 3;
    expect(world.sleep()).toEqual({ pelts: 1, worth: 6.75 });
    expect([world.pack.money, world.pack.carried.length, world.clock.day, world.hunter.health.points, world.bow.arrows]).toEqual([8.75, 0, 2, 100, tuning.bow.arrows]);
    expect(world.clock.hour).toBeCloseTo(tuning.clock.startHour, 1);
  });

  test('the same animals are still there, and the old bear still remembers you', () => {
    const world = new World(4, 'hunt');
    const before = [...world.animals];
    bear(world).memory!.scare(spots[0]!, 'sound');
    world.deer.memory.scare(spots[0]!, 'sight');
    world.sleep();
    expect(world.animals).toEqual(before);
    expect(bear(world).memory!.places).toHaveLength(1);
    expect(world.deer.memory.places).toHaveLength(1);
  });

  test('another animal moves in where one died, and it has never met you', () => {
    const world = new World(4, 'hunt');
    const { deer } = world;
    deer.memory.scare(spots[0]!, 'sight');
    for (const a of [deer, bear(world)]) { a.strike('spine', world.hunter); a.strike('spine', world.hunter); }
    const rabbit = world.animals.find((a) => a.homeNumber === 1)!;
    world.animals.splice(world.animals.indexOf(rabbit), 1);
    const homes = new World(4, 'hunt').animals.map((a) => a.homeNumber);
    world.sleep();
    expect(world.animals.map((a) => a.homeNumber)).toEqual(homes);
    expect(world.deer).not.toBe(deer);
    expect(world.deer.size).not.toBe(deer.size);
    expect([world.deer.memory.places.length, bear(world).memory!.places.length]).toEqual([0, 0]);
    expect(world.animals.every((a) => a.life === 'well')).toBe(true);
  });

  test('a wound it survives has mended by morning, but not its memory', () => {
    const world = new World(4, 'hunt');
    const { deer } = world;
    deer.hits.push('muscle');
    deer.bleeding = 'muscle';
    deer.hunt.sinceHit = 20;
    deer.memory.scare(spots[0]!, 'sight');
    world.sleep();
    expect(world.deer).toBe(deer);
    expect([deer.hits, deer.bleeding, deer.hunt.sinceHit, deer.memory.places.length]).toEqual([[], undefined, undefined, 1]);
    expect(world.quarry).toBeUndefined();
  });

  test('a new mother comes with a new cub', () => {
    const world = new World(4, 'hunt');
    const at = (home: number) => world.animals.find((a) => a.homeNumber === home)!;
    const [mother, cub] = [at(32), at(33)];
    mother.strike('spine', world.hunter);
    world.sleep();
    expect(at(32)).not.toBe(mother);
    expect(at(33)).not.toBe(cub);
    expect((at(33) as unknown as { mother: unknown }).mother).toBe(at(32));
    expect(distance(at(33), at(32))).toBeLessThan(15);
  });
});

describe('saving', () => {
  test('a reopened game carries on exactly as if it had never closed', { timeout: 60000 }, () => {
    const world = new World(9, 'hunt');
    // Some life first: a scare, a skunk's spray, a wound and a few arrows.
    const { hunter } = world;
    Object.assign(hunter, { x: world.deer.x + 10, z: world.deer.z });
    play(world, 6, { x: -1, z: 0, run: true, crouch: false });
    world.pack.add(3.2);
    world.pack.money = 11;
    hunter.health.hurt(35);
    hunter.sprayed = 100;
    const skunk = world.animals.find((a) => a.species.kind === 'skunk')!;
    skunk.strike('liver', hunter);
    skunk.hunt.sinceHit = 0;
    play(world, 1.5, still, { ...idle, pull: true });
    play(world, 0.5);
    Object.assign(hunter, { x: bear(world).x + 8, z: bear(world).z });
    bear(world).awareness = 95;
    play(world, 1.2);

    const again = reopened(world);
    expect(everyone(again)).toEqual(everyone(world));
    for (const w of [world, again]) { play(w, 40, { x: 0.3, z: 1, run: false, crouch: false }); w.skip(6); play(w, 5); }
    expect(everyone(again)).toEqual(everyone(world));
    expect({ ...again.hunter }).toEqual({ ...world.hunter });
    expect([again.clock.total, again.wind.direction, again.pack, again.bow, again.arrows.length]).toEqual([world.clock.total, world.wind.direction, world.pack, world.bow, world.arrows.length]);
    expect(again.signs.list.filter((s) => s.kind === 'blood').length).toBeGreaterThan(0);
    for (const w of [world, again]) w.sleep();
    expect(everyone(again)).toEqual(everyone(world));
  });

  test('keeps a dead animal, the arrow inside it, and one lying in the grass', () => {
    const world = new World(3, 'hunt');
    const { deer } = world;
    deer.strike('spine', world.hunter);
    deer.strike('spine', world.hunter);
    deer.hunt.sinceHit = 5;
    deer.hunt.diedAt = world.clock.total;
    const arrow = { x: 1, y: 1, z: 1, vx: 0, vy: 0, vz: 0, age: 1 };
    world.arrows.push({ ...arrow, state: 'inside', hit: deer }, { ...arrow, state: 'stuck' });
    const again = reopened(world);
    expect(again.arrows.map((a) => a.state)).toEqual(['inside', 'stuck']);
    expect(again.arrows[0]!.hit).toBe(again.deer);
    Object.assign(again.hunter, { x: again.deer.x, z: again.deer.z });
    expect(again.carcassNearby()).toBe(again.deer);
    play(again, tuning.pelt.harvestSeconds + 0.2, still, { ...idle, use: true });
    expect([again.pack.carried.length, again.bow.arrows]).toEqual([1, tuning.bow.arrows + 1]);
  });

  test('refuses a save that is damaged or from another version', () => {
    const good = save(new World(3, 'hunt'));
    expect(() => load({ ...good, version: 0 })).toThrow();
    expect(() => load({ ...good, animals: [] })).toThrow();
    expect(() => load({ ...good, hunter: { x: null } })).toThrow();
    expect(() => load({} as Saved)).toThrow();
  });

  test('stays small, even after many days', { timeout: 60000 }, () => {
    const world = new World(5, 'hunt');
    for (let i = 0; i < 6; i++) world.sleep();
    const size = JSON.stringify(save(world)).length;
    // A browser gives a page about 5,000,000 letters.
    expect(size).toBeLessThan(1_000_000);
  });
});

describe('camp', () => {
  const beside = { x: camp.shelter.x - 1.8, z: camp.shelter.z - 1.4 };
  const holdE = { ...idle, use: true };

  test('holding the key beside the shelter sleeps and sells, but nowhere else', () => {
    const world = new World(4, 'hunt');
    world.pack.add(9);
    play(world, tuning.camp.sleepSeconds + 0.3, still, holdE);
    expect(world.clock.day).toBe(1);
    Object.assign(world.hunter, beside);
    expect(world.canSleep).toBe(true);
    let slept = 0;
    for (let t = 0; t < tuning.camp.sleepSeconds + 0.3; t += step) { world.tick(step, still, holdE); slept += world.happenings.filter((h) => h.what === 'slept').length; }
    expect([slept, world.clock.day, world.pack.money, world.sold]).toEqual([1, 2, 9, { pelts: 1, worth: 9 }]);
  });

  test('letting go too soon does nothing', () => {
    const world = new World(4, 'hunt');
    Object.assign(world.hunter, beside);
    play(world, tuning.camp.sleepSeconds * 0.7, still, holdE);
    play(world, 1);
    expect([world.clock.day, world.settling]).toEqual([1, 0]);
  });

  test('nobody sleeps with an angry bear close by, or in the stalk test', () => {
    const world = new World(4, 'hunt');
    Object.assign(world.hunter, beside);
    Object.assign(bear(world), { x: beside.x + 20, z: beside.z, mood: 'defending' });
    expect(world.canSleep).toBe(false);
    const stalk = new World(4, 'stalk');
    Object.assign(stalk.hunter, beside);
    expect(stalk.canSleep).toBe(false);
  });

  test('is clear of every animal\'s places, and you start outside the shelter', () => {
    for (const p of [...spots, ...Object.values(bearSpots).flat(), ...warrens.flatMap((w) => [w.lawn, w.patch, w.form]), ...dens.flatMap((d) => [d.bed, d.evening, d.morning]), ...oldPines]) {
      expect(distance(p, camp.fire)).toBeGreaterThan(25);
    }
    const { hunter } = new World(4, 'hunt');
    expect(distance(hunter, camp.shelter)).toBeGreaterThan(tuning.camp.sleepWithin + 2);
  });
});
