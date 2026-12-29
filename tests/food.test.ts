import { describe, expect, test } from 'vitest';
import { cut, Food, type FoodEvent } from '../src/rules/food';
import { Health } from '../src/rules/health';
import { camp } from '../src/rules/meadow';
import { load, save, type Saved } from '../src/rules/save';
import { idle, World, type Actions, type Event } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const { food: numbers } = tuning;
const still = { x: 0, z: 0, run: false, crouch: false };
const step = 1 / 60;
/** Plays on, and collects everything that happened. */
function play(world: World, seconds: number, actions: Partial<Actions> = {}, steps = still): Event[] {
  const seen: Event[] = [];
  for (let t = 0; t < seconds; t += step) { world.tick(step, steps, { ...idle, ...actions }); seen.push(...world.happenings.map((h) => h.what)); }
  return seen;
}
/** A hunt with nobody else about, standing where asked. */
function alone(at: { x: number; z: number } = { x: 60, z: -150 }): World {
  const world = new World(4, 'hunt');
  world.animals.splice(0, world.animals.length, world.deer);
  // Tom's notebook lies by the fire, and would be read first.
  world.story.step = 'done';
  Object.assign(world.hunter, at);
  return world;
}
const byFire = { x: camp.fire.x - 1.4, z: camp.fire.z - 1.4 };
const hours = (world: World, n: number): number => n * world.clock.hourSeconds;
const reopened = (world: World): World => load(JSON.parse(JSON.stringify(save(world))) as Saved);

describe('meat', () => {
  test('a clean shot saves all of it, and a bad one spoils some', () => {
    expect(cut(9, 1, 3)).toEqual({ good: 9, ruined: 0 });
    expect(cut(9, 1, 2)).toEqual({ good: 7, ruined: 2 });
    expect(cut(9, 1, 1)).toEqual({ good: 5, ruined: 4 });
  });

  test('bigger animals give more, and the smallest always gives a meal', () => {
    expect(cut(9, 1.2, 3).good).toBeGreaterThan(cut(9, 0.9, 3).good);
    for (const stars of [1, 2, 3] as const) expect(cut(tuning.squirrel.meals, 0.9, stars)).toEqual({ good: 1, ruined: 0 });
    const { bear, deer, rabbit, squirrel } = tuning;
    expect(bear.meals).toBeGreaterThan(deer.meals);
    expect(deer.meals).toBeGreaterThan(rabbit.meals);
    expect(rabbit.meals).toBeGreaterThan(squirrel.meals);
  });

  test('you can only carry so much, and the rest is left', () => {
    const food = new Food();
    expect(food.add(9, 1, 3, 0, 0)).toEqual({ taken: 9, ruined: 0, left: 0 });
    expect(food.add(9, 1, 3, 0, 0)).toEqual({ taken: 3, ruined: 0, left: 6 });
    expect([food.carried, food.room]).toEqual([numbers.carries, 0]);
    // Hanging it over the fire does not make room for more.
    food.tend(0);
    expect(food.room).toBe(0);
  });

  test('goes bad a day after the animal died, however late you found it', () => {
    const food = new Food();
    food.add(1, 1, 3, 10, 20);
    expect(food.tick(1, 0, 10 + numbers.rawHours - 0.1, false)).toEqual([]);
    expect(food.tick(1, 0, 10 + numbers.rawHours, false)).toEqual(['spoiled']);
    expect(food.carried).toBe(0);
    expect(food.add(9, 1, 3, 10, 40)).toEqual({ taken: 0, ruined: 9, left: 0 });
  });

  test('comes with the pelt', () => {
    const world = alone();
    const { deer, hunter } = world;
    deer.strike('heart', hunter);
    deer.hunt.sinceHit = 0;
    for (let i = 0; i < 60 * 60 && deer.life !== 'dead'; i++) world.tick(step, still);
    expect(deer.life).toBe('dead');
    Object.assign(hunter, { x: deer.x + 1, z: deer.z });
    expect(play(world, tuning.pelt.harvestSeconds + 0.2, { use: true })).toContain('harvested');
    expect(world.harvest!.stars).toBe(3);
    expect(world.harvest!.meat).toEqual({ taken: Math.round(tuning.deer.meals * deer.size), ruined: 0, left: 0 });
    expect(world.food.raw).toHaveLength(world.harvest!.meat.taken);
  });
});

describe('hunger', () => {
  test('about three meals last a whole day and night', () => {
    const used = 14.5 * numbers.awakePerHour + 9.5 * numbers.asleepPerHour;
    expect(used / numbers.meal).toBeGreaterThan(2.5);
    expect(used / numbers.meal).toBeLessThan(3.5);
  });

  test('the first morning leaves plenty of time to hunt before it matters', () => {
    const world = alone();
    expect(world.food.fed).toBe(numbers.start);
    expect((numbers.start - numbers.hungryBelow) / numbers.awakePerHour).toBeGreaterThanOrEqual(8);
    const before = world.food.fed;
    play(world, hours(world, 0.5));
    expect(before - world.food.fed).toBeCloseTo(numbers.awakePerHour / 2, 1);
  });

  test('does nothing until you are hungry, then grows bit by bit', () => {
    const food = new Food();
    const at = (fed: number): number[] => { food.fed = fed; return [food.shake, food.stumble]; };
    expect(at(100)).toEqual([1, 1]);
    expect(at(numbers.hungryBelow)).toEqual([1, 1]);
    const [shake, stumble] = at(numbers.hungryBelow / 2);
    expect(shake).toBeCloseTo((1 + numbers.shake) / 2);
    expect(stumble).toBeCloseTo((1 + numbers.stumble) / 2);
    expect(at(0)).toEqual([numbers.shake, numbers.stumble]);
  });

  test('makes the aim wander and steps louder', () => {
    const world = alone();
    world.bow.draw = 1;
    const [steady, walk] = [world.unsteady(false), { ...still, x: 1 }];
    play(world, 1, {}, walk);
    const quiet = world.hunter.noise;
    world.food.fed = 0;
    world.bow.draw = 1;
    world.hunter.moving = false;
    expect(world.unsteady(false)).toBeCloseTo(steady * numbers.shake);
    play(world, 1, {}, walk);
    expect(world.hunter.noise).toBeCloseTo(quiet * numbers.stumble);
    // Standing still is still silent.
    play(world, 2);
    expect(world.hunter.noise).toBe(0);
  });

  test('says so once when it starts, and once when nothing is left', () => {
    const food = new Food();
    food.fed = numbers.hungryBelow + 1;
    const said: FoodEvent[] = [];
    for (let t = 0; t < 20; t += 0.1) said.push(...food.tick(1, 0.1, t, false));
    expect(said).toEqual(['hungry', 'starving']);
  });

  test('wears you down with nothing left, but never kills you', () => {
    const world = alone();
    const { health } = world.hunter;
    world.food.fed = 0;
    play(world, hours(world, 1));
    expect(health.points).toBeCloseTo(tuning.health.full - numbers.weakens, 0);
    health.points = numbers.neverBelow + 0.1;
    play(world, hours(world, 0.5));
    expect(health.points).toBe(numbers.neverBelow);
    expect(world.beaten).toBe(false);
  });

  test('leaves worse wounds alone', () => {
    const health = new Health();
    health.points = 12;
    health.weaken(5, numbers.neverBelow);
    expect(health.points).toBe(12);
  });
});

describe('cooking', () => {
  test('hang it up, wait, and take it down', () => {
    const world = alone(byFire);
    const { food } = world;
    food.add(6, 1, 3, world.clock.total, world.clock.total);
    expect(world.fireJob).toBe('hang');
    expect(play(world, 0.1, { use: true })).toEqual(['hung']);
    expect([food.raw.length, food.fire!.meals, world.fireJob]).toEqual([6 - numbers.fireHolds, numbers.fireHolds, 'wait']);
    // Too soon: using the fire does nothing.
    expect(play(world, 1, { use: true })).toEqual([]);
    expect(play(world, hours(world, numbers.cookHours))).toEqual(['ready']);
    expect(food.doneness(world.clock.total)).toBe(1);
    expect(play(world, step, { use: true })).toEqual(['cooked']);
    expect([food.cooked.length, food.fire]).toEqual([numbers.fireHolds, undefined]);
  });

  test('one press does one job, however long it is held', () => {
    const world = alone(byFire);
    world.food.add(6, 1, 3, world.clock.total, world.clock.total);
    const held = play(world, hours(world, numbers.cookHours) + 2, { use: true });
    expect(held).toEqual(['hung', 'ready']);
    play(world, 0.1);
    expect(play(world, 1, { use: true })).toEqual(['cooked']);
    play(world, 0.1);
    expect(play(world, 1, { use: true })).toEqual(['hung']);
  });

  test('burns if you forget it', () => {
    const food = new Food();
    food.add(2, 1, 3, 0, 0);
    food.tend(0);
    expect(food.tick(1, 0, numbers.cookHours, false)).toEqual(['ready']);
    expect(food.tick(1, 0, numbers.burnHours, false)).toEqual(['burnt']);
    expect([food.fire, food.carried]).toEqual([undefined, 0]);
  });

  test('only works beside the fire', () => {
    const world = alone();
    world.food.add(2, 1, 3, world.clock.total, world.clock.total);
    expect(world.fireJob).toBeUndefined();
    expect(play(world, 0.5, { use: true })).toEqual([]);
  });

  test('between the fire and the shelter, one key never does both', () => {
    const { fire, shelter } = camp;
    for (let part = 0; part <= 1; part += 0.05) {
      const world = alone({ x: fire.x + (shelter.x - fire.x) * part, z: fire.z + (shelter.z - fire.z) * part });
      world.food.add(2, 1, 3, 0, world.clock.total);
      expect(world.fireJob !== undefined && world.canSleep).toBe(false);
      // Somewhere to stand for one or the other, all the way across.
      expect(world.fireJob !== undefined || world.canSleep).toBe(true);
    }
  });
});

describe('eating', () => {
  const ready = (fed: number): World => {
    const world = alone();
    world.food.fed = fed;
    world.food.cooked = [world.clock.total + 60, world.clock.total + 70];
    return world;
  };

  test('takes a few still seconds and uses the oldest meal', () => {
    const world = ready(30);
    const { food } = world;
    const oldest = food.cooked[0];
    expect(play(world, numbers.eatSeconds - 0.3, { eat: true })).toEqual([]);
    expect(play(world, 0.5, { eat: true })).toEqual(['ate']);
    expect(food.fed).toBeCloseTo(30 + numbers.meal, 0);
    expect(food.cooked).toHaveLength(1);
    expect(food.cooked).not.toContain(oldest);
  });

  test('not while walking, not when full, and never raw', () => {
    const walking = ready(30);
    expect(play(walking, 5, { eat: true }, { ...still, x: 1 })).not.toContain('ate');
    expect(play(ready(95), 5, { eat: true })).toEqual([]);
    const raw = alone();
    raw.food.fed = 30;
    raw.food.add(2, 1, 3, raw.clock.total, raw.clock.total);
    expect(play(raw, 5, { eat: true })).toEqual([]);
  });

  test('needs your hands, so the bow comes down', () => {
    const world = ready(30);
    play(world, 1, { pull: true });
    expect(world.bow.draw).toBeGreaterThan(0.5);
    expect(play(world, 1, { pull: true, eat: true })).not.toContain('loose');
    expect(world.bow.draw).toBe(0);
  });

  test('a bandage and a change of weapon lower the bow the same way', () => {
    for (const other of [{ bandage: true }, { weapon: 'rifle' as const }]) {
      const world = alone();
      world.rifle.buy();
      world.hunter.health.hurt(50);
      play(world, 1, { pull: true });
      expect(play(world, 1, { pull: true, ...other })).not.toContain('loose');
      expect(world.bow.arrows).toBe(tuning.bow.arrows);
    }
  });

  test('never fills you past full', () => {
    const food = new Food();
    food.fed = 88;
    food.cooked = [100];
    food.tick(numbers.eatSeconds, 0, 0, true);
    expect(food.fed).toBe(numbers.full);
  });
});

describe('from one day to the next', () => {
  test('a night costs some, and meat on the fire is taken down first', () => {
    const world = alone(byFire);
    const { food, clock } = world;
    food.add(3, 1, 3, clock.total, clock.total);
    play(world, 0.1, { use: true });
    const [fed, from] = [food.fed, clock.total];
    world.sleep();
    expect(food.fed).toBeCloseTo(Math.max(0, fed - (clock.total - from) * numbers.asleepPerHour), 1);
    expect([food.cooked.length, food.fire]).toEqual([3, undefined]);
    expect(food.cooked[0]).toBeCloseTo(from + numbers.cookedHours, 1);
  });

  test('being beaten loses the meat, but you wake fit to hunt', () => {
    const world = alone();
    const { food, clock } = world;
    food.fed = 3;
    food.add(3, 1, 3, clock.total, clock.total);
    food.cooked = [clock.total + 60];
    expect(world.wake().meals).toBe(4);
    expect([food.carried, food.fed, food.shake]).toEqual([0, numbers.wakeWith, 1]);
  });

  test('a save keeps the hunger, the meat and what is on the fire', () => {
    const world = alone(byFire);
    const { food, clock } = world;
    food.fed = 22;
    food.add(9, 1, 3, clock.total, clock.total);
    food.cooked = [clock.total + 50];
    play(world, 0.1, { use: true });
    const again = reopened(world);
    expect(again.food).toEqual(food);
    for (const w of [world, again]) play(w, hours(w, numbers.cookHours) + 1);
    expect(again.food).toEqual(food);
    expect(again.food.fire!.ready).toBe(true);
    // With nothing over the fire, nothing comes back over it.
    for (const w of [world, again]) play(w, step, { use: true });
    expect(reopened(again).food.fire).toBeUndefined();
  });

  test('hunts saved before there was hunger still open', () => {
    const old = JSON.parse(JSON.stringify(save(alone()))) as Saved;
    delete old.food;
    const world = load(old);
    expect([world.food.fed, world.food.carried]).toEqual([numbers.start, 0]);
  });

  test('the stalk test has no hunger', () => {
    const world = new World(4, 'stalk');
    play(world, hours(world, 3));
    expect(world.food.fed).toBe(numbers.start);
  });
});
