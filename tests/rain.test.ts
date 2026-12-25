import { describe, expect, test } from 'vitest';
import { Hunter } from '../src/rules/hunter';
import { load, save, type Saved } from '../src/rules/save';
import { scentPerBreath, scentReach } from '../src/rules/senses';
import type { Print } from '../src/rules/signs';
import { Weather } from '../src/rules/weather';
import { World } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';
import { person } from './helpers';

const step = 1 / 60;
const { rain: ways, hunter: { noise } } = tuning;
const seeds = Array.from({ length: 40 }, (_, i) => i * 37 + 1);

describe('when it rains', () => {
  test('showers come most days, but it is dry far more often than wet', () => {
    let [wet, all, days, rainyDays] = [0, 0, 0, 0];
    for (const seed of seeds) {
      const weather = new Weather(seed, true);
      for (let day = 1; day < 6; day++) {
        let some = false;
        for (let h = day * 24; h < day * 24 + 24; h += 0.25) { const { rain } = weather.at(h); all++; if (rain > 0.3) { wet++; some = true; } }
        days++;
        rainyDays += Number(some);
      }
    }
    expect(wet / all).toBeGreaterThan(0.08);
    expect(wet / all).toBeLessThan(0.3);
    expect(rainyDays / days).toBeGreaterThan(0.5);
  });

  test('clouds always gather first, and the first morning is dry', () => {
    for (const seed of seeds) {
      const weather = new Weather(seed, true);
      for (let h = -20; h < 120; h += 0.1) {
        const { rain, cloud } = weather.at(h);
        if (rain > 0) expect(cloud).toBeGreaterThan(0.5);
        if (h < ways.dryUntil) expect(rain).toBe(0);
      }
    }
  });

  test('never in the stalk test', () => {
    const world = new World(3, 'stalk');
    for (let h = 0; h < 72; h++) { world.skip(1); expect(world.weather.rain).toBe(0); }
  });
});

describe('what rain changes', () => {
  test('you are heard half as far', () => {
    const walk = (rain: number, run: boolean): number => {
      const hunter = new Hunter(14, -100);
      for (let t = 0; t < 1; t += step) hunter.tick(step, { x: 1, z: 0, run, crouch: false }, rain);
      return hunter.noise;
    };
    expect([walk(0, false), walk(1, false)]).toEqual([noise.walk, noise.walk / 2]);
    expect([walk(0, true), walk(1, true)]).toEqual([noise.run, noise.run / 2]);
  });

  test('your scent reaches 40% as far', () => {
    const wind = { direction: 0, speed: 5 };
    expect(scentReach(wind)).toBe(100);
    expect(scentReach({ ...wind, rain: 1 })).toBeCloseTo(40);
    const animal = { x: 0, z: 60 };
    expect(scentPerBreath(animal, person({ x: 0, z: 0 }), wind)).toBeGreaterThan(0);
    expect(scentPerBreath(animal, person({ x: 0, z: 0 }), { ...wind, rain: 1 })).toBe(0);
  });

  test('tracks that last 12 hours are gone after 1 hour of rain, and mud after 4', () => {
    const after = (hours: number, held: number): { ground: boolean; mud: boolean } => {
      const world = new World(3, 'hunt');
      world.weather.held = held;
      const at = world.clock.total;
      const mark = (mud: boolean): Print => ({ kind: 'print', by: 'deer', x: 0, z: 0, heading: 0, at, lasts: mud ? tuning.signs.mudHours : tuning.signs.groundHours, running: false, size: 1, mud });
      const [ground, mud] = [mark(false), mark(true)];
      world.signs.list = [ground, mud];
      world.skip(hours);
      const left = (p: Print): boolean => world.clock.total - p.at < p.lasts;
      return { ground: left(ground), mud: left(mud) };
    };
    expect(after(0.8, 1)).toEqual({ ground: true, mud: true });
    expect(after(1.1, 1)).toEqual({ ground: false, mud: true });
    expect(after(4.2, 1)).toEqual({ ground: false, mud: false });
    expect(after(4.2, 0)).toEqual({ ground: true, mud: true });
  });

  test('a saved hunt opens to the same weather', () => {
    const world = new World(3, 'hunt');
    while (world.weather.rain < 0.5) world.skip(0.25);
    const again = load(JSON.parse(JSON.stringify(save(world))) as Saved);
    expect(again.weather.rain).toBe(world.weather.rain);
    expect(again.wind.rain).toBe(world.wind.rain);
    for (const w of [world, again]) w.skip(2);
    expect(again.weather.rain).toBe(world.weather.rain);
  });
});
