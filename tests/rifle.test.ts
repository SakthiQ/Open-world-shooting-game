import { describe, expect, test } from 'vitest';
import type { Animal } from '../src/rules/animal';
import { distance } from '../src/rules/maths';
import { blockers, canSee, groundAt } from '../src/rules/meadow';
import { rate } from '../src/rules/pelt';
import { Rifle, rifleLift } from '../src/rules/rifle';
import { load, save, type Saved } from '../src/rules/save';
import type { Kind } from '../src/rules/species';
import { chestHeight, idle, World, type Actions } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const { rifle: ways } = tuning;
const step = 1 / 60;
const still = { x: 0, z: 0, run: false, crouch: false };
const armed = (seed = 4): World => { const w = new World(seed, 'hunt'); w.rifle.buy(); w.weapon = 'rifle'; return w; };
const of = (w: World, kind: Kind): Animal => w.animals.find((a) => a.species.kind === kind && !a.spared)!;
const run = (w: World, seconds: number, a: Partial<Actions> = {}): string[] => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += step) { w.tick(step, still, { ...idle, ...a }); seen.push(...w.happenings.map((h) => h.what)); }
  return seen;
};
/** Stands broadside to an animal in the open, and points at its chest. */
function aimAt(w: World, target: Animal, away: number, ahead = 0.24): { yaw: number; pitch: number } {
  // A lane with nothing at all in the way, even close to the ground.
  const z = Array.from({ length: 60 }, (_, i) => 40 + i * 2).find((at) => canSee({ x: away, z: at }, 1.2, { x: 0, z: at }, 0.45)
    && blockers.every((b) => Math.abs(b.z - at) > b.radius + 1 || b.x < -2 || b.x > away + 2))!;
  Object.assign(target, { x: 0, z, heading: 0, facing: 0, pose: 'graze', awareness: 0, up: 0 });
  Object.assign(w.hunter, { x: away, z: z + ahead * target.size });
  const eye = groundAt(w.hunter.x, w.hunter.z) + tuning.hunter.standingEye - 0.06;
  return { yaw: Math.PI / 2, pitch: Math.atan((groundAt(0, z) + chestHeight(target) - eye) / away) };
}

describe('working the rifle', () => {
  test('fires once for each pull, then needs the bolt', () => {
    const rifle = new Rifle();
    expect(rifle.tick(step, true, false, false)).toBe('empty');
    rifle.buy();
    expect([rifle.loaded, rifle.spare]).toEqual([ways.holds, ways.comesWith - ways.holds]);
    rifle.tick(step, false, false, false);
    const shots = (seconds: number, trigger: (t: number) => boolean): number => {
      let n = 0;
      for (let t = 0; t < seconds; t += step) n += Number(rifle.tick(step, trigger(t), false, false) === 'fired');
      return n;
    };
    expect(shots(4, () => true)).toBe(1);
    // Pulling as fast as you like is still held back by the bolt.
    expect(shots(ways.boltSeconds * 2 + 0.2, (t) => Math.floor(t * 10) % 2 === 0)).toBeLessThanOrEqual(3);
  });

  test('loads one cartridge at a time, only while you hold the key, and never too many', () => {
    const rifle = new Rifle();
    rifle.buy();
    rifle.loaded = 0;
    const hold = (seconds: number): void => { for (let t = 0; t < seconds; t += step) rifle.tick(step, false, false, true); };
    hold(ways.loadSeconds * 0.8);
    rifle.tick(step, false, false, false);
    expect(rifle.loaded).toBe(0);
    hold(ways.loadSeconds + 0.05);
    expect([rifle.loaded, rifle.spare]).toEqual([1, 4]);
    rifle.spare = 20;
    hold(10);
    expect([rifle.loaded, rifle.spare]).toEqual([5, 16]);
  });

  test('is steadiest crouched, still and unhurried', () => {
    const rifle = new Rifle();
    rifle.buy();
    const hasty = rifle.unsteady(false, false, true);
    for (let t = 0; t < 2; t += step) rifle.tick(step, false, true, false);
    const [standing, crouched, moving, hip] = [rifle.unsteady(false, false, true), rifle.unsteady(false, true, true), rifle.unsteady(true, false, true), rifle.unsteady(false, false, false)];
    expect(crouched).toBeLessThan(standing);
    expect(standing).toBeLessThan(hasty);
    expect(hasty).toBeLessThan(moving);
    expect(moving).toBeLessThan(hip);
    // Crouched, the wander stays inside a deer's chest at the rifle's full range.
    expect(crouched * 150).toBeLessThan(0.12);
  });

  test('changing weapon puts the other away, and you cannot take out a rifle you do not own', () => {
    const world = new World(4, 'hunt');
    run(world, 0.1, { weapon: 'rifle' });
    expect(world.weapon).toBe('bow');
    world.rifle.buy();
    expect(run(world, 0.1, { weapon: 'rifle' })).toContain('swapped');
    run(world, 2, { pull: true });
    expect([world.bow.draw, world.bow.arrows, world.rifle.loaded]).toEqual([0, tuning.bow.arrows, ways.holds - 1]);
  });
});

describe('the bullet', () => {
  test('flies flat and fast: about 0.2 s and 0.2 m of drop over 150 m', () => {
    const drop = 0.5 * tuning.bow.gravity * (150 / ways.speed) ** 2;
    expect(drop).toBeCloseTo(0.17, 1);
    // Sighted at 100 metres, it is never more than a hand's width off out to 150.
    for (let d = 10; d <= 150; d += 10) expect(Math.abs(d * Math.tan(rifleLift) - 0.5 * tuning.bow.gravity * (d / ways.speed) ** 2)).toBeLessThan(0.1);
  });

  test.each([30, 80, 140])('a careful shot from %i metres goes through the chest', (away) => {
    const world = armed();
    const { deer } = world;
    world.animals.splice(0, world.animals.length, deer);
    const aim = aimAt(world, deer, away);
    world.tick(step, still, { ...idle, pull: true, aim: true, ...aim });
    run(world, 0.4, aim);
    expect(['heart', 'lungs']).toContain(deer.hits[0]);
    expect(world.arrows).toHaveLength(0);
  });

  test('a tree stops it, however thin', () => {
    const tree = blockers.find((b) => b.kind === 'tree' && Math.abs(b.x) < 120 && Math.abs(b.z) < 120)!;
    const shoot = (aside: number): Animal => {
      const world = armed();
      const { deer } = world;
      world.animals.splice(0, world.animals.length, deer);
      Object.assign(deer, { x: tree.x - 3, z: tree.z + aside, heading: 0, facing: 0, pose: 'graze', awareness: 0 });
      Object.assign(world.hunter, { x: tree.x + 12, z: deer.z + 0.24 * deer.size });
      const eye = groundAt(world.hunter.x, world.hunter.z) + tuning.hunter.standingEye - 0.06;
      const aim = { yaw: Math.PI / 2, pitch: Math.atan((groundAt(deer.x, deer.z) + chestHeight(deer) - eye) / 15) };
      world.tick(step, still, { ...idle, pull: true, aim: true, ...aim });
      run(world, 0.2, aim);
      return deer;
    };
    expect(shoot(-0.24).hits).toEqual([]);
    expect(shoot(-2.5).hits).toHaveLength(1);
  });

  test('gets through a bear\'s shoulder bone, which stops an arrow', () => {
    const world = armed();
    const bear = of(world, 'bear');
    world.animals.splice(0, world.animals.length, bear);
    const aim = aimAt(world, bear, 25, 0.38);
    world.tick(step, still, { ...idle, pull: true, aim: true, ...aim });
    expect(run(world, 0.2, aim)).not.toContain('bone');
    expect(bear.hits).toHaveLength(1);
    expect(bear.hits[0]).not.toBe('muscle');
  });
});

describe('the noise', () => {
  test('everything within 300 metres runs, and from there to 600 it only looks up', () => {
    const world = armed(6);
    Object.assign(world.hunter, { x: 0, z: 60 });
    for (const a of world.animals) a.awareness = 0;
    const [near, far] = [world.animals.filter((a) => distance(a, world.hunter) < 295 && !a.spared), world.animals.filter((a) => distance(a, world.hunter) > 305 && distance(a, world.hunter) < 595)];
    expect(far.length).toBeGreaterThan(0);
    world.tick(step, still, { ...idle, pull: true, pitch: 1.2 });
    run(world, 0.2);
    for (const a of near) expect(a.awareness, a.species.kind).toBeGreaterThan(80);
    expect(near.filter((a) => a.mood === 'fleeing').length).toBeGreaterThan(near.length * 0.7);
    for (const a of far) { expect(a.awareness).toBeGreaterThan(30); expect(a.mood).not.toBe('fleeing'); }
  });

  test('the deer remembers the shot as a sound, and arrows stay as quiet as before', () => {
    const world = armed(6);
    const { deer } = world;
    deer.awareness = 0;
    Object.assign(world.hunter, { x: deer.x + 90, z: deer.z });
    world.tick(step, still, { ...idle, pull: true, pitch: 1.2 });
    run(world, 0.2);
    expect(deer.memory.places[0]?.cause).toBe('sound');
    const quiet = new World(6, 'hunt');
    quiet.deer.awareness = 0;
    Object.assign(quiet.hunter, { x: quiet.deer.x + 90, z: quiet.deer.z });
    run(quiet, 1.5, { pull: true, pitch: 1.2 });
    run(quiet, 0.2);
    expect(quiet.deer.mood).not.toBe('fleeing');
  });
});

describe('pelts and money', () => {
  test('it tears small pelts, and spares deer and bears', () => {
    expect(rate(['heart'], { shot: true, tooStrong: 1 })).toEqual({ stars: 3, why: 'One clean shot through the heart.' });
    expect(rate(['heart'], { shot: true, tooStrong: 2 }).stars).toBe(2);
    expect(rate(['heart'], { shot: true, tooStrong: 3 }).stars).toBe(1);
    expect(rate(['muscle'], { shot: true, tooStrong: 2 }).stars).toBe(1);
    expect(rate(['lungs']).why).toBe('One clean arrow through the lungs.');
  });

  test('a rabbit shot with the rifle loses a star on the card', () => {
    const world = armed();
    const rabbit = of(world, 'rabbit');
    world.animals.splice(0, world.animals.length, world.deer, rabbit);
    Object.assign(world.deer, { x: -150, z: -100 });
    const aim = aimAt(world, rabbit, 20, 0.02);
    world.tick(step, still, { ...idle, pull: true, aim: true, ...aim });
    run(world, 0.3, aim);
    expect(rabbit.hits.length).toBe(1);
    while (rabbit.life !== 'dead') { rabbit.strike('spine', world.hunter); rabbit.hits.length = 1; }
    rabbit.hits[0] = 'heart';
    Object.assign(world.hunter, { x: rabbit.x, z: rabbit.z });
    run(world, tuning.pelt.harvestSeconds + 0.2, { use: true });
    expect(world.harvest?.stars).toBe(2);
    expect(world.harvest?.why).toContain('too strong');
  });

  test('the trader sells it once you can pay, and cartridges only after that', () => {
    const world = new World(4, 'hunt');
    world.pack.money = 34.99;
    expect([world.buy('rifle'), world.buy('cartridges'), world.pack.money]).toEqual([false, false, 34.99]);
    world.pack.money = 36;
    expect([world.buy('rifle'), world.buy('rifle'), world.buy('cartridges')]).toEqual([true, false, true]);
    expect([world.pack.money, world.rifle.loaded, world.rifle.spare]).toEqual([0.5, 5, 15]);
  });

  test('you keep it when a bear beats you, and in a saved hunt. Older hunts open without it', () => {
    const world = armed();
    world.rifle.loaded = 2;
    world.wake();
    expect([world.rifle.owned, world.rifle.loaded, world.weapon]).toEqual([true, 2, 'rifle']);
    const saved = JSON.parse(JSON.stringify(save(world))) as Saved;
    const again = load(saved);
    expect([again.rifle.owned, again.rifle.loaded, again.rifle.spare, again.weapon]).toEqual([true, 2, 5, 'rifle']);
    delete saved.rifle;
    delete saved.weapon;
    expect([load(saved).rifle.owned, load(saved).weapon]).toEqual([false, 'bow']);
  });
});
