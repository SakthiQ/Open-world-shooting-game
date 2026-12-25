import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import type { Organ } from '../src/rules/body';
import { Deer } from '../src/rules/deer';
import { distance, randomFrom } from '../src/rules/maths';
import { groundAt } from '../src/rules/meadow';
import type { Print } from '../src/rules/signs';
import { chestHeight, idle, World } from '../src/rules/world';

const still = { x: 0, z: 0, run: false, crouch: false };
const wait = (world: World, seconds: number, actions = idle): void => {
  for (let t = 0; t < seconds; t += 1 / 60) world.tick(1 / 60, still, actions);
};
/** A world with a second deer, far from the first. */
const withTwo = (seed = 2): { world: World; first: Deer; second: Deer } => {
  const world = new World(seed, 'hunt');
  const second = new Deer(90, 110, randomFrom(77), 1.1);
  world.animals.push(second);
  return { world, first: world.deer, second };
};
/** Sends an arrow straight through an animal's chest from one metre away. */
const shoot = (world: World, at: Deer): void => {
  const side = at.heading + Math.PI / 2;
  const middle = { x: at.x + Math.sin(at.heading) * 0.24, z: at.z + Math.cos(at.heading) * 0.24 };
  world.arrows.push({
    x: middle.x + Math.sin(side), y: groundAt(at.x, at.z) + chestHeight(at), z: middle.z + Math.cos(side),
    vx: -Math.sin(side) * 55, vy: 0, vz: -Math.cos(side) * 55, state: 'flying', age: 0,
  });
};
const standBy = (world: World, animal: Deer): void => { world.hunter.x = animal.x + 1; world.hunter.z = animal.z; };

describe('more than one animal', () => {
  test('adding one never changes what the others do', () => {
    const alone = new World(2, 'hunt');
    const { world } = withTwo();
    alone.skip(20);
    world.skip(20);
    expect([world.deer.x, world.deer.z, world.deer.pose]).toEqual([alone.deer.x, alone.deer.z, alone.deer.pose]);
  });

  test('each leaves its own line of tracks', () => {
    const { world, second } = withTwo();
    const before = world.signs.list.length;
    world.skip(1);
    const fresh = world.signs.list.slice(before).filter((s): s is Print => s.kind === 'print' && s.by === 'deer' && s.z < 180);
    const byFirst = fresh.filter((s) => s.size === world.deer.size);
    const bySecond = fresh.filter((s) => s.size === second.size);
    expect(byFirst.length).toBeGreaterThan(0);
    expect(bySecond.length).toBeGreaterThan(20);
    expect(byFirst.length + bySecond.length).toBe(fresh.length);
  });

  test('scaring one leaves the other calm', () => {
    const { world, first, second } = withTwo();
    // In front of it, where it can see. Right behind it is a blind spot.
    world.hunter.x = second.x + Math.sin(second.facing) * 20;
    world.hunter.z = second.z + Math.cos(second.facing) * 20;
    wait(world, 9);
    expect(second.mood).toBe('fleeing');
    expect(first.mood).toBe('calm');
    expect(first.memory.places).toHaveLength(0);
  });

  test('an arrow hurts only the one it meets', () => {
    const { world, first, second } = withTwo();
    shoot(world, second);
    wait(world, 0.1);
    expect(second.hits).toEqual(['lungs']);
    expect(first.hits).toEqual([]);
    expect(world.quarry).toBe(second);
  });

  test('an arrow stops in the nearer of two in a line', () => {
    const { world, first, second } = withTwo();
    // Side by side, with the first one nearer to the arrow.
    Object.assign(second, { heading: 0, x: first.x - 0.8, z: first.z });
    first.heading = 0;
    shoot(world, first);
    wait(world, 0.05);
    expect([first.hits.length, second.hits.length]).toEqual([1, 0]);
  });

  test('each pelt is taken and priced on its own', () => {
    const { world, first, second } = withTwo();
    const strike = (deer: Deer, ...organs: Organ[]): void => organs.forEach((o) => deer.strike(o, world.hunter));
    strike(first, 'spine', 'muscle');
    strike(second, 'heart');
    for (const deer of [first, second]) for (let t = 0; t < 30 && deer.life !== 'dead'; t += 0.1) wait(world, 0.1);

    standBy(world, second);
    expect(world.carcassNearby()).toBe(second);
    wait(world, tuning.pelt.harvestSeconds + 0.1, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ animal: 'Whitetail deer', stars: 3, size: 1.1 });
    expect(world.carcassNearby()).toBeUndefined();

    standBy(world, first);
    wait(world, tuning.pelt.harvestSeconds + 0.1, { ...idle, use: true });
    expect(world.harvest).toMatchObject({ stars: 2 });
    expect(distance(first, second)).toBeGreaterThan(5);
  });

  test('a wounded animal counts as lost after fifteen minutes, once', () => {
    const world = new World(2, 'hunt');
    world.deer.hunt.sinceHit = tuning.hurt.lostAfter - 0.5;
    let told = 0;
    for (let t = 0; t < 2; t += 1 / 60) { world.tick(1 / 60, still); told += world.happenings.filter((h) => h.what === 'lost').length; }
    expect(told).toBe(1);
  });

  test('the stalk test holds only the deer', () => {
    const world = new World(1, 'stalk');
    expect(world.animals).toEqual([world.deer]);
  });
});
