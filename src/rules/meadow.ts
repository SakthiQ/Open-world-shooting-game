import { tuning } from '../settings/tuning';
import {
  brushAt, brookAt, forestBearSpots, forestBlockers, forestDiggings, forestGrassAt, forestOldPines, forestSpots, forestThickets, forestWarrens,
  gladeAt, skunkRock, toBrook, underTrees,
} from './forest';
import { directionTo, distance, mix, noise, randomFrom, smoothstep, type Point } from './maths';

export type Need = 'food' | 'water' | 'bed';

/** Somewhere the deer goes. Each need has a first choice and a backup. */
export interface Spot extends Point { need: Need; name: string; backup: boolean }

/** Something solid enough to hide behind. */
export interface Blocker extends Point { radius: number; height: number; kind: 'rock' | 'tree' | 'camp' | 'pine' | 'fir' | 'log' }

export { brushAt, forestSpots, forestThickets };

const half = tuning.meadow.size / 2;
const { forest } = tuning;

/** The creek wanders from west to east. This is its middle at a given x. */
export const creekAt = (x: number): number => 20 * Math.sin(x / 60) - 10;

const spot = (need: Need, name: string, backup: boolean, x: number, z = creekAt(x)): Spot =>
  ({ need, name, backup, x, z });

export const spots: readonly Spot[] = [
  spot('water', 'West crossing', false, -40),
  spot('water', 'East crossing', true, 46),
  spot('food', 'West clearing', false, -50, 45),
  spot('food', 'East clearing', true, 46, 62),
  spot('bed', 'West bed', false, -90, 4),
  spot('bed', 'East bed', true, 96, 24),
];

/** Your camp: where you start and wake, the fire, and the shelter you sleep in. */
export const camp = { start: { x: 14, z: -160 }, fire: { x: 17, z: -154.5 }, shelter: { x: 19.4, z: -151.2 } } as const;
/** How trodden down the ground is, from 0 to 1. */
export const campAt = (x: number, z: number): number =>
  1 - smoothstep(tuning.camp.radius, tuning.camp.radius + 3.5, distance({ x, z }, camp.fire));

/** Clumps of trees near the edge, where a frightened deer hides. */
export const thickets: readonly Point[] = [
  { x: -165, z: 70 }, { x: -170, z: -60 }, { x: -95, z: 160 }, { x: -80, z: -165 },
  { x: 60, z: 170 }, { x: 80, z: -160 }, { x: 170, z: 85 }, { x: 172, z: -55 },
];

/** A rabbit's home: two patches it keeps nibbled short, and tall grass where it rests. */
export interface Warren { lawn: Point; patch: Point; form: Point }
const meadowWarrens: readonly Warren[] = [
  { lawn: { x: 0, z: -105 }, patch: { x: 0, z: -59 }, form: { x: -7, z: -82 } },
  { lawn: { x: 95, z: -45 }, patch: { x: 95, z: -7 }, form: { x: 111, z: -63 } },
  { lawn: { x: -10, z: 95 }, patch: { x: -10, z: 133 }, form: { x: 14, z: 94 } },
  { lawn: { x: -110, z: 60 }, patch: { x: -110, z: 98 }, form: { x: -128, z: 44 } },
];
export const warrens: readonly Warren[] = [...meadowWarrens, ...forestWarrens];
const edges = (list: readonly Warren[]): Point[] => list.flatMap((w) => [w.lawn, w.patch]);
const meadowLawns = edges(meadowWarrens);
const forestLawns = edges(forestWarrens);
/** North of here, only the forest's own places matter. South of it, only the meadow's. */
const isNorth = (z: number): boolean => z > forest.begins;

/** Where bears go. The old bear has a second choice of everything, because it remembers. */
export const bearSpots: Record<'old' | 'mother' | 'forest', readonly Spot[]> = {
  forest: forestBearSpots,
  old: [
    spot('food', 'South berries', false, -90, -100),
    spot('food', 'West berries', true, -140, 75),
    spot('water', 'Lower creek', false, -90),
    spot('water', 'Creek mouth', true, -170),
    spot('bed', 'South-west thicket', false, -170, -60),
    spot('bed', 'North-west thicket', true, -165, 70),
  ],
  mother: [
    spot('food', 'East berries', false, 148, 42),
    spot('water', 'Upper creek', false, 150),
    spot('bed', 'North-east thicket', false, 170, 85),
  ],
};

/** How much the rabbits have nibbled the grass here, from 0 to 1. */
export const lawnAt = (x: number, z: number): number => {
  const { lawnRadius } = tuning.meadow;
  return Math.max(...(isNorth(z) ? forestLawns : meadowLawns).map((l) => 1 - smoothstep(lawnRadius, lawnRadius + 4, distance({ x, z }, l))));
};

const toCreek = (x: number, z: number): number => Math.abs(z - creekAt(x)) / Math.hypot(1, Math.cos(x / 60) / 3);

/** Metres outside the valley floor, or less than zero inside it. */
const beyond = (x: number, z: number): number =>
  Math.min(Math.hypot(x, z) - half, Math.hypot(x - forest.x, z - forest.z) - forest.radius);
/** True at least this far in from the edge of the valley floor. */
export const isInside = (p: Point, inset: number): boolean => beyond(p.x, p.z) <= -inset;
/** Brings a point back to where it can be reached. */
export function keepInside(p: Point, inset: number): void {
  if (isInside(p, inset)) return;
  const toMeadow = Math.hypot(p.x, p.z) - half <= Math.hypot(p.x - forest.x, p.z - forest.z) - forest.radius;
  const middle = toMeadow ? { x: 0, z: 0 } : forest;
  const reach = (toMeadow ? half : forest.radius) - inset;
  const out = Math.hypot(p.x - middle.x, p.z - middle.z);
  p.x = middle.x + ((p.x - middle.x) * reach) / out;
  p.z = middle.z + ((p.z - middle.z) * reach) / out;
}

/** The ground before the creek cuts into it. */
const rolling = (x: number, z: number): number => {
  const out = half + beyond(x, z);
  return 5 * noise(x / 85 + 7, z / 85 + 3) + 1.6 * noise(x / 32, z / 32 + 9)
    + 26 * smoothstep(half - 5, half + 150, out) * (0.6 + 0.8 * noise(x / 70, z / 70));
};

export const groundAt = (x: number, z: number): number =>
  rolling(x, z) - (z > 230 ? 0.8 * Math.exp(-((toBrook(x, z) / 1.9) ** 2)) : 1.15 * Math.exp(-((toCreek(x, z) / 3.2) ** 2)));

/** Standing in the creek or the brook, where no tracks last. */
export const inWater = (x: number, z: number): boolean => (z > 230 ? toBrook(x, z) < 1.3 : Math.abs(z - creekAt(x)) < 2.6);
/** The soft ground beside them. */
export const byWater = (x: number, z: number): boolean => (z > 230 ? toBrook(x, z) < 4 : Math.abs(z - creekAt(x)) < 9);

export const waterAt = (x: number): number => rolling(x, creekAt(x)) - 0.75;
export const brookWaterAt = (x: number): number => rolling(x, brookAt(x)) - 0.5;

/** How tall the grass is, from 0 in the creek to about 1.2. */
export function grassAt(x: number, z: number): number {
  const under = underTrees(x, z);
  if (under <= 0) return meadowGrassAt(x, z);
  const height = trimmed(forestGrassAt(x, z), x, z);
  return under >= 1 ? height : mix(meadowGrassAt(x, z), height, under);
}

/** Kept short by rabbits, skunks and fallen needles. */
function trimmed(grown: number, x: number, z: number): number {
  let height = grown;
  const lawn = lawnAt(x, z);
  if (lawn > 0) height = mix(height, Math.min(height, tuning.meadow.lawnGrass), lawn);
  const dug = dugAt(x, z);
  if (dug > 0) height = mix(height, Math.min(height, tuning.meadow.dugGrass), dug);
  const needles = needlesAt(x, z);
  if (needles > 0) height = mix(height, Math.min(height, tuning.meadow.needleGrass), needles);
  return height;
}

function meadowGrassAt(x: number, z: number): number {
  const patches = noise(x / 26 + 40, z / 26 + 11) * 0.7 + noise(x / 9 + 4, z / 9 + 80) * 0.3;
  let tall = smoothstep(0.4, 0.52, patches);
  for (const s of spots) {
    const d = distance({ x, z }, s);
    // Grazed short where it feeds, and left tall where it sleeps.
    if (s.need === 'food') tall *= smoothstep(8, 13, d);
    if (s.need === 'bed') tall = Math.max(tall, 1 - smoothstep(9, 15, d));
  }
  const creek = toCreek(x, z);
  tall *= smoothstep(4, 8, creek);
  let height = trimmed(0.26 + 0.12 * noise(x / 3, z / 3) + tall * (0.66 + 0.2 * noise(x / 5 + 9, z / 5)), x, z);
  const trodden = campAt(x, z);
  if (trodden > 0) height = mix(height, Math.min(height, tuning.camp.grass), trodden);
  return height * smoothstep(2.2, 3.6, creek);
}

/** The trees squirrels live in: old pines with long bare trunks. */
export interface Tree extends Point { height: number }
/** How thick an old pine is at a height, in metres from its middle to the bark. */
export const trunkAt = (tree: Tree, up: number): number => mix(0.35, 0.2, Math.min(1, up / (tree.height * 0.75)));

export const isTallGrass = (x: number, z: number): boolean => grassAt(x, z) >= tuning.meadow.tallGrass;

export const blockers: readonly Blocker[] = [...makeBlockers(), ...forestBlockers];

/** A skunk's home: a bed beside a rock where it sleeps out the day, and two places it digs for grubs. */
export interface Den { bed: Point; evening: Point; morning: Point }
const den = (rock: number | Blocker, evening: Point, morning: Point): Den => {
  const r = typeof rock === 'number' ? blockers[rock]! : rock;
  const way = directionTo(r, evening);
  const out = r.radius + 0.45;
  return { bed: { x: r.x + Math.sin(way) * out, z: r.z + Math.cos(way) * out }, evening, morning };
};
export const dens: readonly Den[] = [
  den(21, { x: 67, z: -112 }, { x: 52, z: -138 }),
  den(18, { x: -64, z: 102 }, { x: -63, z: 132 }),
  den(0, { x: -140, z: -61 }, { x: -114, z: -46 }),
  den(skunkRock, ...forestDiggings),
];
const diggings = dens.slice(0, -1).flatMap((d) => [d.evening, d.morning]);
/** How torn up the ground is, from 0 to 1. */
export function dugAt(x: number, z: number): number {
  const { dugRadius } = tuning.meadow;
  return Math.max(...(isNorth(z) ? forestDiggings : diggings).map((p) => 1 - smoothstep(dugRadius - 1.5, dugRadius + 1.5, distance({ x, z }, p))));
}

/** Picked from the lone trees, to be well apart and clear of where the deer feeds. */
const meadowPines: readonly Tree[] = [2, 6, 10, 13, 14].map((i) => blockers.filter((b) => b.kind === 'tree')[i]!);
export const oldPines: readonly Tree[] = [...meadowPines, ...forestOldPines];
/** How thickly fallen needles cover the ground, from 0 to 1. */
export function needlesAt(x: number, z: number): number {
  const { needleRadius } = tuning.meadow;
  return Math.max(...(isNorth(z) ? forestOldPines : meadowPines).map((t) => 1 - smoothstep(needleRadius - 1, needleRadius + 2, distance({ x, z }, t))));
}

function makeBlockers(): Blocker[] {
  const random = randomFrom(1908);
  const found: Blocker[] = [];
  const clear = (p: Point, gap: number): boolean =>
    toCreek(p.x, p.z) > 5 && spots.every((s) => distance(p, s) > 16)
    && found.every((b) => distance(p, b) > b.radius + gap);

  const scatter = (count: number, gap: number, make: (p: Point) => Blocker): void => {
    let left = count;
    while (left > 0) {
      const p = { x: (random() - 0.5) * 340, z: (random() - 0.5) * 340 };
      if (!clear(p, gap)) continue;
      found.push(make(p));
      left--;
    }
  };
  scatter(22, 14, (p) => {
    const radius = 0.9 + random() * 1.3;
    return { ...p, radius, height: radius * (0.95 + random() * 0.35), kind: 'rock' };
  });
  scatter(16, 12, (p) => ({ ...p, radius: 0.35, height: 9 + random() * 5, kind: 'tree' }));
  for (const t of thickets) {
    for (let i = 0; i < 9; i++) {
      // A ring with an open middle, so the deer can stand inside.
      const a = (i / 9) * Math.PI * 2 + random() * 0.4;
      const r = 5.5 + random() * 4;
      found.push({ x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r, radius: 0.35, height: 8 + random() * 5, kind: 'tree' });
    }
  }
  // Last, so everything above stays where it is.
  found.push({ ...camp.shelter, radius: 1.35, height: 1.7, kind: 'camp' }, { ...camp.fire, radius: 0.55, height: 0.3, kind: 'camp' });
  return found;
}

/** True when neither the ground nor anything solid is between two pairs of eyes. */
export function canSee(a: Point, aEye: number, b: Point, bEye: number): boolean {
  const length = distance(a, b);
  if (length < 0.5) return true;
  const from = groundAt(a.x, a.z) + aEye;
  const to = groundAt(b.x, b.z) + bEye;
  const dx = (b.x - a.x) / length;
  const dz = (b.z - a.z) / length;

  const throughTrees = Math.max(a.z, b.z) > forest.begins;
  let trees = 0;
  for (let d = 5; d < length - 1; d += 5) {
    if (throughTrees) {
      const [x, z] = [a.x + dx * d, a.z + dz * d];
      const under = underTrees(x, z);
      if (under > 0 && (trees += 5 * under * (1 - gladeAt(x, z))) > forest.seeThrough) return false;
    }
    if (groundAt(a.x + dx * d, a.z + dz * d) > from + ((to - from) * d) / length) return false;
  }
  for (const o of blockersAlong(a, dx, dz, length)) {
    const along = (o.x - a.x) * dx + (o.z - a.z) * dz;
    if (along <= 0.3 || along >= length - 0.3) continue;
    const aside = Math.abs((o.x - a.x) * dz - (o.z - a.z) * dx);
    if (aside < o.radius * 0.9 && groundAt(o.x, o.z) + o.height > from + ((to - from) * along) / length) return false;
  }
  return true;
}

/** The rocks and trees near each square of the meadow, so nobody has to check all of them. */
const square = 8;
const nearby = new Map<number, readonly Blocker[]>();
export function blockersNear(x: number, z: number): readonly Blocker[] {
  const i = Math.floor(x / square);
  const j = Math.floor(z / square);
  const key = i * 4096 + j;
  let found = nearby.get(key);
  if (!found) {
    // Far enough out to cover the widest animal, and being pushed aside.
    const middle = { x: (i + 0.5) * square, z: (j + 0.5) * square };
    found = blockers.filter((b) => Math.max(Math.abs(b.x - middle.x), Math.abs(b.z - middle.z)) < square / 2 + b.radius + 3);
    nearby.set(key, found);
  }
  return found;
}

/** Everything solid close to a line. */
function* blockersAlong(a: Point, dx: number, dz: number, length: number): Generator<Blocker> {
  let last: readonly Blocker[] | undefined;
  for (let d = 0; d < length + square / 2; d += square / 2) {
    const at = Math.min(d, length);
    const near = blockersNear(a.x + dx * at, a.z + dz * at);
    if (near !== last) yield* near;
    last = near;
  }
}

/** Moves a point out of anything solid, sliding around it rather than stopping. */
export function keepClear(p: Point, body: number, towards: Point): void {
  for (const o of blockersNear(p.x, p.z)) {
    const gap = o.radius + body;
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d >= gap) continue;
    const nx = d > 0.001 ? dx / d : 1;
    const nz = d > 0.001 ? dz / d : 0;
    const side = (towards.x - p.x) * -nz + (towards.z - p.z) * nx >= 0 ? 1 : -1;
    const slide = (gap - d) * 0.9 + 0.004;
    p.x = o.x + nx * gap - nz * side * slide;
    p.z = o.z + nz * gap + nx * side * slide;
  }
  keepInside(p, 6);
}
