import { describe, expect, test } from 'vitest';
import { spots } from '../src/rules/meadow';
import { chooseSpot, Memory } from '../src/rules/memory';

const west = spots.find((s) => s.name === 'West crossing')!;
const east = spots.find((s) => s.name === 'East crossing')!;
const scared = (...at: { x: number; z: number }[]): Memory => {
  const memory = new Memory();
  for (const p of at) memory.scare(p, 'sight');
  return memory;
};
const water = (memory: Memory, night: boolean) => chooseSpot('water', spots, memory, night)?.name;

describe('what one, two and three scares change', () => {
  test('one: it still comes, day and night', () => {
    expect(water(scared(west), false)).toBe('West crossing');
    expect(water(scared(west), true)).toBe('West crossing');
  });

  test('two: only at night, and the backup by day', () => {
    expect(water(scared(west, west), false)).toBe('East crossing');
    expect(water(scared(west, west), true)).toBe('West crossing');
  });

  test('three: never, and the backup day and night', () => {
    expect(water(scared(west, west, west), false)).toBe('East crossing');
    expect(water(scared(west, west, west), true)).toBe('East crossing');
  });

  test('both ruined: the calmer one, at night only', () => {
    const memory = scared(west, west, west, east, east, east);
    expect(water(memory, false)).toBeUndefined();
    expect(water(memory, true)).toBe('West crossing');
  });

  test('it always has a bed, whichever was calmer', () => {
    const [first, second] = spots.filter((s) => s.need === 'bed');
    const memory = scared(first!, first!, first!, second!, second!);
    expect(chooseSpot('bed', spots, memory, false)).toBe(second);
  });
});

describe('places', () => {
  test('scares within 40 m count as the same place', () => {
    const memory = scared({ x: 0, z: 0 }, { x: 39, z: 0 }, { x: 0, z: 41 });
    expect(memory.places.map((p) => p.scares)).toEqual([2, 1]);
  });

  test('a fourth place replaces the oldest', () => {
    const memory = scared({ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 200, z: 0 }, { x: 300, z: 0 });
    expect(memory.places.map((p) => p.x)).toEqual([100, 200, 300]);
  });
});

test('it forgets one scare per place after each three quiet days', () => {
  const memory = scared(west, west);
  memory.tick(2.9);
  expect(memory.scaresAt(west)).toBe(2);
  memory.tick(0.2);
  expect(memory.scaresAt(west)).toBe(1);
  memory.scare(east, 'sight');
  memory.tick(2.95);
  expect(memory.scaresAt(west)).toBe(1);
  memory.tick(0.1);
  expect(memory.places).toEqual([]);
});
