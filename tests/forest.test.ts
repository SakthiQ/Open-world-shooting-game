import { describe, expect, test } from 'vitest';
import { Bear } from '../src/rules/bear';
import { fly, type Arrow } from '../src/rules/bow';
import { brookAt, forestBearSpots, forestBlockers, forestOldPines, forestSpots, forestWarrens, logs, roundLogs, toTrail, trails, underTrees } from '../src/rules/forest';
import { Hunter } from '../src/rules/hunter';
import { distance, mix, type Point } from '../src/rules/maths';
import { blockers, brushAt, canSee, grassAt, groundAt, inWater, isInside, isTallGrass, keepClear, keepInside, thickets } from '../src/rules/meadow';
import { homes } from '../src/rules/residents';
import { Roamer } from '../src/rules/roamer';
import { load, save, type Saved } from '../src/rules/save';
import { World } from '../src/rules/world';
import { tuning } from '../src/settings/tuning';

const step = 1 / 60;
const { forest, hunter: { noise } } = tuning;
const still = { x: 0, z: 0, run: false, crouch: false };
const along = (path: readonly Point[], every = 0.5): Point[] => path.slice(1).flatMap((to, i) => {
  const from = path[i]!;
  const n = Math.ceil(distance(from, to) / every);
  return Array.from({ length: n }, (_, k) => ({ x: mix(from.x, to.x, k / n), z: mix(from.z, to.z, k / n) }));
});
/** Every few metres of the forest floor. */
const floor: Point[] = [];
for (let x = -150; x <= 150; x += 3) for (let z = 205; z <= 465; z += 3) if (isInside({ x, z }, 6)) floor.push({ x, z });
const find = (kind: (p: Point) => boolean): Point => floor.find((p) => kind(p) && blockers.every((b) => distance(b, p) > b.radius + 5))!;

describe('the way through', () => {
  test('every trail is open, quiet and free of brush, from the meadow to the far glade', () => {
    for (const p of trails.flatMap((t) => along(t))) {
      expect(isInside(p, 6)).toBe(true);
      expect(brushAt(p.x, p.z)).toBe(0);
      for (const b of forestBlockers) if (Math.abs(b.x - p.x) < 4 && Math.abs(b.z - p.z) < 4) expect(distance(b, p)).toBeGreaterThan(b.radius + 0.6);
    }
  });

  test('you can walk from the meadow to the High glade with nothing in the way', () => {
    const path = along(trails[0]!, 3);
    const hunter = new Hunter(0, 150);
    let i = 0;
    for (let t = 0; t < 240 && i < path.length; t += step) {
      const to = path[i]!;
      const d = distance(hunter, to);
      if (d < 1) i++;
      hunter.tick(step, { x: (to.x - hunter.x) / d, z: (to.z - hunter.z) / d, run: false, crouch: false });
    }
    expect(i).toBe(path.length);
  });

  test('nobody gets stuck against a log, whichever way they come at it', () => {
    for (const log of logs) for (let a = 0; a < 16; a++) for (const body of [0.35, 0.55]) {
      const way = (a / 16) * Math.PI * 2;
      const p = { x: log.x - Math.sin(way) * 5, z: log.z - Math.cos(way) * 5 };
      const to = { x: log.x + Math.sin(way) * 5, z: log.z + Math.cos(way) * 5 };
      if (!isInside(p, 8) || !isInside(to, 8) || blockers.some((b) => distance(b, to) < b.radius + body + 0.3)) continue;
      let t = 0;
      for (; t < 12 && distance(p, to) > 0.4; t += step) {
        const aim = roundLogs(p, to, body);
        const d = distance(p, aim);
        p.x += ((aim.x - p.x) / d) * 3 * step;
        p.z += ((aim.z - p.z) / d) * 3 * step;
        keepClear(p, body, aim);
      }
      expect(t, `log ${log.x}, ${log.z}, from ${a}`).toBeLessThan(12);
    }
  });

  test('the edge keeps you in the valley, in both halves and where they meet', () => {
    for (const p of [{ x: 0, z: 900 }, { x: 400, z: 310 }, { x: -300, z: -20 }, { x: 160, z: 190 }, { x: -160, z: 190 }]) {
      keepInside(p, 6);
      expect(isInside(p, 5.99)).toBe(true);
    }
    const middle = { x: 0, z: 192 };
    keepInside(middle, 6);
    expect(middle).toEqual({ x: 0, z: 192 });
  });
});

describe('what grows there', () => {
  test('has thick trees, fallen logs, and room to move between them', () => {
    const count = (kind: string): number => forestBlockers.filter((b) => b.kind === kind).length;
    expect(count('pine')).toBeGreaterThan(400);
    expect(count('fir')).toBeGreaterThan(200);
    expect(logs).toHaveLength(forest.logs);
    const share = (what: (p: Point) => boolean): number => floor.filter(what).length / floor.length;
    // Enough brush to matter and enough quiet ground to avoid it, with ferns to hide in.
    expect(share((p) => brushAt(p.x, p.z) > 0.5)).toBeGreaterThan(0.2);
    expect(share((p) => brushAt(p.x, p.z) > 0.5)).toBeLessThan(0.4);
    expect(share((p) => isTallGrass(p.x, p.z))).toBeGreaterThan(0.15);
    expect(share((p) => isTallGrass(p.x, p.z))).toBeLessThan(0.4);
  });

  test('leaves the meadow as it was', () => {
    for (let x = -170; x <= 170; x += 10) for (let z = -170; z <= 170; z += 10) expect([underTrees(x, z), brushAt(x, z)]).toEqual([0, 0]);
    for (const b of forestBlockers) expect(Math.hypot(b.x, b.z)).toBeGreaterThan(tuning.meadow.size / 2 - 2);
  });

  test('a brook runs through it, with nothing standing in the water', () => {
    for (let x = -120; x <= 120; x += 5) {
      const z = brookAt(x);
      expect(inWater(x, z)).toBe(true);
      expect(groundAt(x, z)).toBeLessThan(groundAt(x, z + 7));
      for (const b of forestBlockers) expect(distance(b, { x, z })).toBeGreaterThan(b.radius + 1);
    }
  });
});

describe('noise and sight', () => {
  const brush = find((p) => [0, 1, 2, 3, 4, 5].every((d) => brushAt(p.x + d, p.z) > 0.9));
  const bare = find((p) => [0, 1, 2, 3, 4, 5].every((d) => brushAt(p.x + d, p.z) === 0) && !isTallGrass(p.x, p.z));
  /** The loudest steady noise, and how many branches crack, over a few metres. */
  const walk = (from: Point, how: { run: boolean; crouch: boolean }): { loudest: number; steady: number; cracks: number } => {
    const hunter = new Hunter(from.x, from.z);
    let [loudest, steady, cracks] = [0, 0, 0];
    while (hunter.x < from.x + 4.6) {
      hunter.tick(step, { x: 1, z: 0, ...how });
      loudest = Math.max(loudest, hunter.noise);
      if (hunter.moving && hunter.cracking === 0) steady = Math.max(steady, hunter.noise);
      cracks += Number(hunter.cracked);
    }
    return { loudest, steady, cracks };
  };

  test('dry brush doubles your footsteps', () => {
    expect(walk(bare, { run: false, crouch: false })).toEqual({ loudest: noise.walk, steady: noise.walk, cracks: 0 });
    expect(walk(brush, { run: false, crouch: false }).steady).toBe(noise.walk * 2);
    expect(walk(brush, { run: false, crouch: true }).steady).toBe(noise.crouch * 2);
    expect(walk(brush, { run: true, crouch: false }).steady).toBe(noise.run * 2);
  });

  test('walking through brush cracks a branch, and creeping does not', () => {
    const upright = walk(brush, { run: false, crouch: false });
    expect(upright.cracks).toBeGreaterThan(0);
    expect(upright.loudest).toBe(forest.crackHeard);
    expect(walk(brush, { run: false, crouch: true })).toEqual({ loudest: noise.crouch * 2, steady: noise.crouch * 2, cracks: 0 });
  });

  test('the world says when a branch cracks', () => {
    const world = new World(3, 'hunt');
    Object.assign(world.hunter, brush);
    let heard = 0;
    for (let t = 0; t < 3; t += step) { world.tick(step, { ...still, x: 1 }); heard += world.happenings.filter((h) => h.what === 'cracked').length; }
    expect(heard).toBeGreaterThan(0);
  });

  test('trees cut off long views, but not across a glade', () => {
    let [seen, tried] = [0, 0];
    for (const a of floor) for (const [dx, dz] of [[100, 0], [0, 100]] as const) {
      const b = { x: a.x + dx, z: a.z + dz };
      if ((a.x + a.z) % 5 !== 0 || !isInside(b, 6)) continue;
      tried++;
      seen += Number(canSee(a, 1.7, b, 1.7));
    }
    expect(tried).toBeGreaterThan(100);
    expect(seen / tried).toBeLessThan(0.05);
    const glade = forestSpots.find((s) => s.name === 'Fern glade')!;
    expect(canSee({ x: glade.x - 11, z: glade.z }, 1.7, { x: glade.x + 11, z: glade.z }, 1.7)).toBe(true);
  });

  test('a log stops an arrow and hides nobody standing', () => {
    const log = logs[0]!;
    const side = log.heading + Math.PI / 2;
    const at = (d: number): Point => ({ x: log.x + Math.sin(side) * d, z: log.z + Math.cos(side) * d });
    expect(canSee(at(-2), 1.7, at(2), 1.7)).toBe(true);
    const from = at(-2);
    const world = new World(3, 'hunt');
    const arrow: Arrow = { ...from, y: groundAt(log.x, log.z) + 0.3, vx: Math.sin(side) * 50, vy: 0, vz: Math.cos(side) * 50, state: 'flying', age: 0 };
    world.arrows.push(arrow);
    fly(arrow, 0, world.wind);
    for (let t = 0; t < 0.3; t += step) world.tick(step, still);
    expect(arrow.state).toBe('stuck');
    expect(distance(arrow, from)).toBeLessThan(2.5);
  });
});

describe('who lives there', () => {
  test('a deer, a bear, rabbits, squirrels and a skunk, all well apart', () => {
    const kinds = new World(3, 'hunt').animals.filter((a) => a.z > 190).map((a) => a.species.kind).sort();
    expect(kinds).toEqual(['bear', 'deer', 'rabbit', 'rabbit', 'skunk', 'squirrel', 'squirrel', 'squirrel', 'squirrel']);
    for (const berries of forestBearSpots.filter((s) => s.need === 'food')) for (const w of forestWarrens) expect(distance(berries, w.lawn)).toBeGreaterThan(20);
    for (const t of forestOldPines) expect(blockers).toContain(t);
  });

  test('over a day the deer and the bear feed, drink and sleep, and everyone stays among the trees', { timeout: 60000 }, () => {
    const world = new World(6, 'hunt');
    const here = world.animals.filter((a) => a.z > 190);
    const large = here.filter((a): a is Roamer => a instanceof Roamer);
    const seen = large.map(() => new Set<string>());
    for (let h = 0; h < 24; h += 0.2) {
      world.skip(0.2);
      large.forEach((a, i) => { if (a.goal && distance(a, a.goal) < 10) seen[i]!.add(a.need); });
      for (const a of here) expect(a.z).toBeGreaterThan(195);
    }
    expect(large).toHaveLength(2);
    for (const s of seen) expect([...s].sort()).toEqual(['bed', 'food', 'water']);
  });

  test('frightened, each large animal reaches cover without getting stuck on a log or tree', { timeout: 60000 }, () => {
    for (let seed = 1; seed <= 8; seed++) {
      const world = new World(seed, 'hunt');
      world.skip(seed * 2.5);
      for (const animal of world.animals.filter((a) => a instanceof Roamer && a.z > 190)) {
        const from = { x: animal.x + Math.sin(seed * 1.3) * 25, z: animal.z + Math.cos(seed * 1.3) * 25 };
        Object.assign(world.hunter, from);
        keepInside(world.hunter, 6);
        animal.awareness = 100;
        for (let t = 0; t < 45; t += step) world.tick(step, still);
        expect(animal.pose, `${animal.species.kind}, seed ${seed}`).not.toBe('run');
        expect(animal.z).toBeGreaterThan(190);
      }
    }
  });

  test('the meadow animals still hide in the meadow, and the forest bear keeps no grudge', () => {
    const { animals } = new World(3, 'hunt');
    expect(animals[0]!.covers).toBe(thickets);
    const bear = animals.find((a): a is Bear => a instanceof Bear && a.z > 190)!;
    expect(bear.memory).toBeUndefined();
  });

  test('a hunt saved before the forest was there still opens, and the forest fills overnight', () => {
    const old = JSON.parse(JSON.stringify(save(new World(3, 'hunt')))) as Saved;
    old.animals = old.animals.filter((a) => (a.fields.z as number) < 190);
    old.arrows = [];
    const world = load(old);
    expect(world.animals.length).toBeLessThan(homes.length);
    world.sleep();
    expect(world.animals.map((a) => a.homeNumber)).toEqual(homes);
  });
});

test('the ground is walkable everywhere: no brush, fern or tree is out of reach of quiet ground', () => {
  for (const p of floor) if (brushAt(p.x, p.z) > 0.5) expect(toTrail(p.x, p.z)).toBeGreaterThan(1.3);
  expect(grassAt(0, 300)).toBeGreaterThan(0);
});
