import { describe, expect, test } from 'vitest';
import { tuning } from '../src/settings/tuning';
import { Health } from '../src/rules/health';
import { Pack } from '../src/rules/pack';
import { idle, World } from '../src/rules/world';

const still = { x: 0, z: 0, run: false, crouch: false };
const step = 1 / 60;

describe('your health', () => {
  test('starts at 100, and three swipes finish it', () => {
    const health = new Health();
    expect(health.points).toBe(100);
    health.hurt(35);
    expect(health.points).toBe(65);
    health.hurt(35);
    expect(health.gone).toBe(false);
    health.hurt(35);
    expect(health.points).toBe(0);
    expect(health.gone).toBe(true);
  });

  test('a bandage restores 30 after three seconds, and never more than full', () => {
    const health = new Health();
    health.hurt(35);
    let on = 0;
    for (let t = 0; t < 2.9; t += step) on += Number(health.tick(step, true));
    expect([on, health.points]).toEqual([0, 65]);
    for (let t = 0; t < 0.2; t += step) on += Number(health.tick(step, true));
    expect([on, health.points, health.bandages]).toEqual([1, 95, 2]);
    for (let t = 0; t < 3.2; t += step) health.tick(step, true);
    expect(health.points).toBe(100);
  });

  test('bandages are not wasted, and run out', () => {
    const health = new Health();
    for (let t = 0; t < 10; t += step) health.tick(step, true);
    expect(health.bandages).toBe(3);
    health.hurt(95);
    for (let t = 0; t < 20; t += step) health.tick(step, true);
    expect([health.bandages, health.points]).toEqual([0, 95]);
    expect(health.canWrap).toBe(false);
  });

  test('you cannot bandage while walking, or draw the bow while bandaging', () => {
    const world = new World(1, 'hunt');
    const { hunter, bow } = world;
    hunter.health.hurt(50);
    for (let t = 0; t < 4; t += step) world.tick(step, { ...still, z: 1 }, { ...idle, bandage: true });
    expect(hunter.health.points).toBe(50);
    for (let t = 0; t < 1; t += step) world.tick(step, still);
    let told = 0;
    for (let t = 0; t < 3.1; t += step) {
      world.tick(step, still, { ...idle, bandage: true, pull: true });
      if (hunter.health.wrapping > 0) expect(bow.draw).toBe(0);
      told += world.happenings.filter((h) => h.what === 'bandaged').length;
    }
    expect([told, hunter.health.points]).toEqual([1, 80]);
  });
});

describe('what you carry', () => {
  test('pelts only become money once you bring them back', () => {
    const pack = new Pack();
    pack.add(6.75);
    pack.add(0.45);
    expect([pack.money, pack.carriedWorth]).toEqual([0, 7.2]);
    pack.bringBack();
    expect([pack.money, pack.carriedWorth]).toEqual([7.2, 0]);
    pack.add(10);
    expect(pack.lose()).toEqual({ pelts: 1, worth: 10 });
    expect([pack.money, pack.carriedWorth]).toEqual([7.2, 0]);
  });
});

describe('losing all your health', () => {
  test('stops the day, then you wake safe the next morning without that day\'s pelts', () => {
    const pack = new Pack();
    pack.money = 5;
    const world = new World(2, 'hunt', pack);
    const { hunter, bow } = world;
    pack.add(3);
    Object.assign(hunter, { x: 60, z: 90 });
    bow.arrows = 1;
    world.beaten = true;
    const before = world.clock.total;
    world.tick(0.25, { ...still, z: 1 });
    expect(world.clock.total).toBe(before);

    hunter.health.hurt(100);
    expect(world.wake()).toEqual({ pelts: 1, worth: 3, meals: 0 });
    expect(world.clock.day).toBe(2);
    expect(world.clock.hour).toBeCloseTo(tuning.clock.startHour, 1);
    expect([hunter.x, hunter.z, hunter.health.points, hunter.health.bandages]).toEqual([14, -160, 100, 3]);
    expect([bow.arrows, pack.money, pack.carried.length]).toEqual([10, 5, 0]);
    world.tick(0.25, still);
    expect(world.beaten).toBe(false);
  });

  test('the animals still remember you afterwards', () => {
    const world = new World(2, 'hunt');
    const { deer } = world;
    deer.awareness = 90;
    for (let t = 0; t < 1; t += step) world.tick(step, still);
    expect(deer.memory.places).toHaveLength(1);
    world.wake();
    expect(deer.memory.places).toHaveLength(1);
  });
});
