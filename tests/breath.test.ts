import { describe, expect, test } from 'vitest';
import { Breath } from '../src/rules/breath';
import { blockers, creekAt, groundAt } from '../src/rules/meadow';
import { idle, World, type Actions, type Event, type Impact } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const { breath: numbers } = tuning;
const still = { x: 0, z: 0, run: false, crouch: false };
const step = 1 / 60;
const hold = (breath: Breath, seconds: number, on = true): (string | undefined)[] => {
  const said: (string | undefined)[] = [];
  for (let t = 0; t < seconds; t += step) said.push(breath.tick(step, on));
  return said.filter(Boolean);
};
function world(): World {
  const w = new World(4, 'hunt');
  w.animals.splice(0, w.animals.length, w.deer);
  Object.assign(w.deer, { x: -150, z: 150 });
  Object.assign(w.hunter, { x: 60, z: -120 });
  return w;
}
function play(w: World, seconds: number, actions: Partial<Actions> = {}, steps = still): Event[] {
  const seen: Event[] = [];
  for (let t = 0; t < seconds; t += step) { w.tick(step, steps, { ...idle, ...actions }); seen.push(...w.happenings.map((h) => h.what)); }
  return seen;
}

describe('holding your breath', () => {
  test('steadies the aim after a moment, and breathing out brings the wander back', () => {
    const breath = new Breath();
    expect(breath.sway).toBe(1);
    expect(hold(breath, numbers.settleSeconds + 0.1)).toEqual(['held']);
    expect(breath.sway).toBeCloseTo(numbers.steadies);
    hold(breath, numbers.settleSeconds + 0.1, false);
    expect(breath.sway).toBe(1);
  });

  test('runs out with a gasp, which makes the aim worse for a while', () => {
    const breath = new Breath();
    expect(hold(breath, numbers.holdSeconds + 0.2)).toEqual(['held', 'gasped']);
    hold(breath, numbers.settleSeconds);
    expect(breath.sway).toBeGreaterThan(1.3);
    // Keeping the key down never helps again.
    expect(hold(breath, 20)).toEqual([]);
    expect(breath.sway).toBe(1);
  });

  test('letting go early costs nothing, and it fills up again', () => {
    const breath = new Breath();
    hold(breath, numbers.holdSeconds * 0.6);
    expect(breath.left).toBeCloseTo(0.4, 1);
    expect(hold(breath, numbers.refillSeconds, false)).toEqual([]);
    expect([breath.left, breath.gasping]).toEqual([1, 0]);
  });

  test('works with a drawn bow and through the scope, and not otherwise', () => {
    const w = world();
    expect(play(w, 1, { breathe: true })).toEqual([]);
    expect(play(w, 1, { breathe: true, pull: true })).toContain('held');
    const [held, free] = [w.unsteady(false), w.bow.unsteady(false, false)];
    expect(held).toBeCloseTo(free * numbers.steadies);

    const r = world();
    r.rifle.buy();
    play(r, 0.1, { weapon: 'rifle' });
    expect(play(r, 1, { breathe: true })).toEqual([]);
    expect(play(r, 1, { breathe: true, aim: true })).toEqual(['held']);
    expect(r.unsteady(true)).toBeLessThan(r.rifle.unsteady(false, false, true) * 0.3);
  });

  test('not while running', () => {
    const w = world();
    expect(play(w, 1, { breathe: true, pull: true }, { ...still, x: 1, run: true })).not.toContain('held');
  });
});

describe('where a shot lands', () => {
  /** Shoots at a place from a few metres south of it. */
  function shoot(target: { x: number; y: number; z: number }, weapon: 'bow' | 'rifle', from = 6): Impact {
    const w = world();
    w.wind.speed = 0;
    w.rifle.buy();
    Object.assign(w.hunter, { x: target.x, z: target.z - from });
    const eye = groundAt(w.hunter.x, w.hunter.z) + tuning.hunter.standingEye;
    const look = { yaw: Math.PI, pitch: Math.atan2(target.y - eye, from) };
    if (weapon === 'rifle') play(w, 0.1, { weapon });
    for (let t = 0; t < 4; t += step) {
      const pull = weapon === 'rifle' ? t > 0.2 : t < 1.3;
      w.tick(step, still, { ...idle, ...look, pull });
      const landed = w.happenings.find((h) => h.what === 'landed');
      if (landed) return landed.at!;
    }
    throw new Error('It never landed');
  }
  const open = blockers.filter((b) => Math.abs(b.x) < 150 && Math.abs(b.z) < 150 && b.height > 0.8);

  test('says what it hit, for arrows and for bullets', () => {
    const rock = open.find((b) => b.kind === 'rock')!;
    const tree = open.find((b) => b.kind === 'tree')!;
    const at = (b: { x: number; z: number }, up: number) => ({ x: b.x, y: groundAt(b.x, b.z) + up, z: b.z });
    for (const weapon of ['bow', 'rifle'] as const) {
      const bullet = weapon === 'rifle';
      expect(shoot(at(rock, 0.4), weapon)).toMatchObject({ on: 'rock', bullet });
      expect(shoot(at(tree, 0.6), weapon)).toMatchObject({ on: 'wood', bullet });
      expect(shoot(at({ x: 60, z: -110 }, 0), weapon)).toMatchObject({ on: 'dirt', bullet });
      expect(shoot(at({ x: 20, z: creekAt(20) }, 0), weapon)).toMatchObject({ on: 'water', bullet });
    }
  });

  test('is where the shot really ended', () => {
    const impact = shoot({ x: 60, y: groundAt(60, -110), z: -110 }, 'rifle');
    expect(Math.hypot(impact.x - 60, impact.z + 110)).toBeLessThan(1);
    expect(impact.y).toBeCloseTo(groundAt(impact.x, impact.z), 1);
  });
});
