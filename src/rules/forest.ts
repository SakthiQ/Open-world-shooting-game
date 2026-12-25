import { tuning } from '../settings/tuning';
import { clamp, distance, mix, noise, randomFrom, smoothstep, type Point } from './maths';
import type { Blocker, Spot, Tree, Warren } from './meadow';

const { forest } = tuning;
/** The forest is a second circle north of the meadow, and the two overlap. */
const middle: Point = { x: forest.x, z: forest.z };

/** The brook wanders from west to east through the middle of the forest. This is its middle at a given x. */
export const brookAt = (x: number): number => 318 + 12 * Math.sin(x / 34 + 1) + 4 * Math.sin(x / 15);
const brookSlope = (x: number): number => (12 / 34) * Math.cos(x / 34 + 1) + (4 / 15) * Math.cos(x / 15);
export const toBrook = (x: number, z: number): number => Math.abs(z - brookAt(x)) / Math.hypot(1, brookSlope(x));

/** Where the trees begin, from 0 in the meadow to 1 among them. */
export const underTrees = (x: number, z: number): number =>
  z < forest.begins - 12 ? 0 : smoothstep(forest.begins, forest.begins + 18, z + (noise(x / 14, z / 14) - 0.5) * 16);

const spot = (need: Spot['need'], name: string, backup: boolean, x: number, z = brookAt(x)): Spot => ({ need, name, backup, x, z });

/** Where the forest deer goes. */
export const forestSpots: readonly Spot[] = [
  spot('water', 'Brook bend', false, -25),
  spot('water', 'Upper brook', true, 66),
  spot('food', 'Fern glade', false, -48, 248),
  spot('food', 'High glade', true, 50, 392),
  spot('bed', 'West hollow', false, -98, 300),
  spot('bed', 'East hollow', true, 100, 296),
];
export const forestBearSpots: readonly Spot[] = [
  spot('food', 'Forest berries', false, -72, 374),
  spot('water', 'Lower brook', false, -78),
  spot('bed', 'North hollow', false, 18, 440),
];
export const forestWarrens: readonly Warren[] = [
  { lawn: { x: 62, z: 236 }, patch: { x: 60, z: 274 }, form: { x: 84, z: 252 } },
  { lawn: { x: -20, z: 396 }, patch: { x: -28, z: 432 }, form: { x: -46, z: 410 } },
];
/** The skunk's rock, and where it digs. */
export const forestRock: Point = { x: 116, z: 352 };
export const forestDiggings: readonly [Point, Point] = [{ x: 98, z: 374 }, { x: 90, z: 340 }];
/** Where frightened forest animals hide: rings of young firs. */
export const forestThickets: readonly Point[] = [
  { x: -124, z: 262 }, { x: -130, z: 356 }, { x: -58, z: 438 }, { x: 62, z: 440 }, { x: 118, z: 400 }, { x: 134, z: 308 }, { x: 104, z: 220 },
];
const squirrelTrees: readonly Point[] = [{ x: -66, z: 282 }, { x: 26, z: 296 }, { x: 22, z: 352 }, { x: -112, z: 334 }];

/** Trails that animals have worn. No brush, ferns or trees grow on them, so they are the quiet way through. */
const crossing = (x: number): Point => ({ x, z: brookAt(x) });
export const trails: readonly (readonly Point[])[] = [
  [{ x: 0, z: 178 }, { x: -14, z: 214 }, { x: -48, z: 248 }, { x: -42, z: 284 }, crossing(-25), { x: -10, z: 350 }, { x: 10, z: 376 }, { x: 50, z: 392 }],
  [{ x: -14, z: 214 }, { x: 22, z: 230 }, { x: 44, z: 262 }, { x: 58, z: 292 }, crossing(66), { x: 72, z: 352 }, { x: 50, z: 392 }],
  [{ x: -48, z: 248 }, { x: -78, z: 270 }, { x: -98, z: 300 }],
];
const legs = trails.flatMap((t) => t.slice(1).map((to, i) => ({ from: t[i]!, to })));
/** Metres to the nearest trail. */
export function toTrail(x: number, z: number): number {
  let near = Infinity;
  for (const { from, to } of legs) {
    // Too far off for this leg to be the nearest.
    if (Math.min(from.x, to.x) - x > near || x - Math.max(from.x, to.x) > near || Math.min(from.z, to.z) - z > near || z - Math.max(from.z, to.z) > near) continue;
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const along = clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1);
    near = Math.min(near, Math.hypot(x - from.x - dx * along, z - from.z - dz * along));
  }
  return near;
}

const openings: readonly (Point & { radius: number })[] = [
  ...[...forestSpots, ...forestBearSpots].filter((s) => s.need === 'food').map((s) => ({ x: s.x, z: s.z, radius: 15 })),
  ...[...forestSpots, ...forestBearSpots].filter((s) => s.need !== 'food').map((s) => ({ x: s.x, z: s.z, radius: 5 })),
  ...forestWarrens.flatMap((w) => [w.lawn, w.patch]).map((p) => ({ ...p, radius: 9 })),
  ...forestDiggings.map((p) => ({ ...p, radius: 7 })),
  ...forestWarrens.map((w) => ({ ...w.form, radius: 3 })),
];
/** How open the forest is here, from 0 among the trees to 1 in a glade. */
export function gladeAt(x: number, z: number): number {
  let most = 0;
  for (const o of openings) {
    if (Math.abs(o.x - x) >= o.radius + 4 || Math.abs(o.z - z) >= o.radius + 4) continue;
    most = Math.max(most, 1 - smoothstep(o.radius, o.radius + 4, Math.hypot(x - o.x, z - o.z)));
  }
  return most;
}

/** Places that are always tall enough to hide in. */
const beds: readonly (Point & { radius: number })[] = [
  ...[...forestSpots, ...forestBearSpots].filter((s) => s.need === 'bed').map((s) => ({ x: s.x, z: s.z, radius: 8 })),
  ...forestWarrens.map((w) => ({ ...w.form, radius: 6 })),
  ...forestThickets.map((t) => ({ ...t, radius: 4 })),
];

/** Ferns and grass under the trees. Tall ferns come in patches, and grow thickest around the glades. */
export function forestGrassAt(x: number, z: number): number {
  const patches = noise(x / 13 + 21, z / 13 + 4) * 0.7 + noise(x / 5 + 60, z / 5 + 2) * 0.3;
  const glade = gladeAt(x, z);
  let tall = smoothstep(0.55, 0.62, patches + 0.16 * glade * (1 - glade) * 4);
  // The feeding places stay short, so there is something to see from their edge.
  for (const s of forestSpots) if (s.need === 'food' && Math.abs(s.x - x) < 12) tall *= smoothstep(8, 12, distance({ x, z }, s));
  for (const b of beds) if (Math.abs(b.x - x) < b.radius + 4) tall = Math.max(tall, 1 - smoothstep(b.radius, b.radius + 4, distance({ x, z }, b)));
  tall *= smoothstep(1.1, 2.4, toTrail(x, z)) * smoothstep(2, 4.5, toBrook(x, z));
  // Trails are worn nearly bare.
  const worn = smoothstep(0.7, 1.6, toTrail(x, z));
  return (mix(0.1, 0.3, glade) * worn + 0.06 * noise(x / 3, z / 3) * worn + tall * (0.66 + 0.16 * noise(x / 5 + 9, z / 5))) * smoothstep(1.1, 2, toBrook(x, z));
}

/** Dry brush and dead branches that crackle underfoot, from 0 to 1. */
export function brushAt(x: number, z: number): number {
  const under = underTrees(x, z);
  if (under <= 0) return 0;
  const patches = noise(x / 8 + 90, z / 8 + 15) * 0.7 + noise(x / 3.5 + 8, z / 3.5 + 70) * 0.3;
  const dry = smoothstep(0.54, 0.6, patches);
  if (dry <= 0) return 0;
  return dry * under * (1 - gladeAt(x, z)) * smoothstep(1.3, 2.1, toTrail(x, z)) * smoothstep(2, 3.5, toBrook(x, z));
}

/** A fallen tree. It is as solid as a wall, so you go round it. */
export interface Log extends Point { heading: number; length: number; radius: number }

/** Which side of a line a point is on. */
const sideOf = (a: Point, b: Point, p: Point): number => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
const crosses = (a: Point, b: Point, c: Point, d: Point): boolean => sideOf(a, b, c) * sideOf(a, b, d) < 0 && sideOf(c, d, a) * sideOf(c, d, b) < 0;

/** Where to head for right now. If a log lies across the way, that is just past whichever end is nearer. */
export function roundLogs(from: Point, to: Point, body: number): Point {
  if (from.z < forest.begins) return to;
  for (const log of logs) {
    if (distance(from, log) > log.length / 2 + 6) continue;
    const past = (out: number): Point => ({ x: log.x + Math.sin(log.heading) * out, z: log.z + Math.cos(log.heading) * out });
    const half = log.length / 2 + log.radius + body;
    if (!crosses(from, to, past(-half - 0.1), past(half + 0.1))) continue;
    const [a, b] = [past(-half - 0.6), past(half + 0.6)];
    return distance(from, a) + distance(a, to) <= distance(from, b) + distance(b, to) ? a : b;
  }
  return to;
}

/** Every solid thing in the forest, always in the same places. */
function grow(): { blockers: Blocker[]; logs: Log[]; oldPines: Tree[]; rock: Blocker } {
  const random = randomFrom(1909);
  const blockers: Blocker[] = [];
  const logs: Log[] = [];
  const free = (p: Point, room: number, gap: number): boolean =>
    distance(p, middle) < forest.radius - 1 && Math.hypot(p.x, p.z) > tuning.meadow.size / 2 && underTrees(p.x, p.z) > 0.4
    && toTrail(p.x, p.z) > room + 1.3 && toBrook(p.x, p.z) > room + 2.2 && gladeAt(p.x, p.z) < 0.25
    && beds.every((b) => distance(p, b) > b.radius) && blockers.every((b) => distance(p, b) > b.radius + gap);

  const rock: Blocker = { ...forestRock, radius: 1.5, height: 1.6, kind: 'rock' };
  blockers.push(rock);
  const oldPines = squirrelTrees.map((p) => ({ ...p, radius: 0.35, height: 13 + random() * 3, kind: 'tree' as const }));
  blockers.push(...oldPines);
  for (const t of forestThickets) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + random() * 0.4;
      const r = 5.5 + random() * 3;
      blockers.push({ x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r, radius: 0.6, height: 2.4 + random() * 1.6, kind: 'fir' });
    }
  }
  const scatter = (count: number, room: number, gap: number, place: (p: Point) => void): void => {
    for (let left = count, tries = 0; left > 0 && tries < count * 200; tries++) {
      const p = { x: middle.x + (random() * 2 - 1) * forest.radius, z: middle.z + (random() * 2 - 1) * forest.radius };
      if (!free(p, room, gap)) continue;
      place(p);
      left--;
    }
  };
  scatter(forest.rocks, 2, 5, (p) => {
    const radius = 0.8 + random() * 1.1;
    blockers.push({ ...p, radius, height: radius * (0.9 + random() * 0.4), kind: 'rock' });
  });
  scatter(forest.logs, 3.4, 4.4, (p) => {
    const log = { ...p, heading: random() * Math.PI, length: 3.6 + random() * 2.4, radius: 0.28 + random() * 0.1 };
    logs.push(log);
    const steps = Math.ceil(log.length / 0.5);
    const at = (along: number): Point => ({ x: p.x + Math.sin(log.heading) * along, z: p.z + Math.cos(log.heading) * along });
    for (let i = 0; i <= steps; i++) {
      blockers.push({ ...at((i / steps - 0.5) * log.length), radius: log.radius, height: log.radius * 2, kind: 'log' });
    }
  });
  // Thick stands with thinner places between them.
  const thick = (p: Point): boolean => random() < 0.25 + 1.1 * noise(p.x / 24 + 5, p.z / 24 + 33);
  scatter(forest.pines, 0.4, 3.4, (p) => { if (thick(p)) blockers.push({ ...p, radius: 0.35, height: 13 + random() * 9, kind: 'pine' }); });
  scatter(forest.firs, 0.6, 2.2, (p) => { if (thick(p)) blockers.push({ ...p, radius: 0.6, height: 1.8 + random() * 2.2, kind: 'fir' }); });
  return { blockers, logs, oldPines, rock };
}

export const { blockers: forestBlockers, logs, oldPines: forestOldPines, rock: skunkRock } = grow();
