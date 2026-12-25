import { tuning } from '../settings/tuning';
import { mix, type Point } from './maths';

export type Organ = 'heart' | 'lungs' | 'spine' | 'liver' | 'muscle';
/** What a body is doing, for the model to act out and for arrows to meet. */
export type Pose = 'walk' | 'graze' | 'drink' | 'rest' | 'watch' | 'check' | 'stamp' | 'run' | 'hide' | 'down' | 'dead';

/** How low the deer's body sits, and how far the neck tips forward from upright. */
export const stance: Record<Pose, { low: number; neck: number }> = {
  walk: { low: 0, neck: 0.62 },
  graze: { low: 0, neck: 2.35 },
  drink: { low: 0.06, neck: 2.4 },
  rest: { low: 0.56, neck: 0.45 },
  watch: { low: 0, neck: 0.3 },
  check: { low: 0, neck: 0.45 },
  stamp: { low: 0, neck: 0.22 },
  run: { low: 0, neck: 0.85 },
  hide: { low: 0.06, neck: 0.35 },
  down: { low: 0.56, neck: 0.95 },
  dead: { low: 0.74, neck: 1.35 },
};

export interface Vec { x: number; y: number; z: number }
export interface Shape { organ: Organ; from: Vec; to: Vec; radius: number; /** Bodies are narrower than they are deep. */ narrow: number; /** Bone that stops anything too weak for this animal. */ bone?: true }

const v = (x: number, y: number, z: number): Vec => ({ x, y, z });
const neckBase = v(0, 1.06, 0.5);
const neckLength = 0.5;

/** Where the head joint is for a neck angle, standing. */
export const headAt = (neck: number): Vec =>
  v(0, neckBase.y + Math.cos(neck) * neckLength, neckBase.z + Math.sin(neck) * neckLength);

/** The deer as an arrow meets it, in metres, facing +z with its feet at zero. */
function shapes(neck: number): Shape[] {
  const head = headAt(neck);
  const nose = v(0, head.y - Math.sin(neck * 0.6) * 0.16, head.z + 0.2);
  return [
    { organ: 'heart', from: v(0, 0.8, 0.34), to: v(0, 0.86, 0.3), radius: 0.075, narrow: 0.9 },
    { organ: 'lungs', from: v(0, 0.93, 0.4), to: v(0, 0.96, 0.12), radius: 0.145, narrow: 0.95 },
    { organ: 'spine', from: v(0, 1.13, 0.5), to: v(0, 1.12, -0.55), radius: 0.045, narrow: 1 },
    { organ: 'spine', from: neckBase, to: head, radius: 0.035, narrow: 1 },
    { organ: 'spine', from: head, to: v(0, mix(head.y, nose.y, 0.4), mix(head.z, nose.z, 0.4)), radius: 0.07, narrow: 0.8 },
    { organ: 'liver', from: v(0, 0.9, 0.02), to: v(0, 0.92, -0.1), radius: 0.125, narrow: 0.95 },
    { organ: 'muscle', from: v(0, 0.94, 0.45), to: v(0, 0.97, -0.55), radius: 0.24, narrow: 0.78 },
    { organ: 'muscle', from: neckBase, to: head, radius: 0.12, narrow: 0.8 },
    { organ: 'muscle', from: head, to: nose, radius: 0.08, narrow: 0.8 },
    { organ: 'muscle', from: v(0.12, 0.8, 0.4), to: v(0.12, 0.45, 0.4), radius: 0.06, narrow: 1 },
    { organ: 'muscle', from: v(-0.12, 0.8, 0.4), to: v(-0.12, 0.45, 0.4), radius: 0.06, narrow: 1 },
    { organ: 'muscle', from: v(0.12, 0.82, -0.42), to: v(0.12, 0.5, -0.5), radius: 0.09, narrow: 1 },
    { organ: 'muscle', from: v(-0.12, 0.82, -0.42), to: v(-0.12, 0.5, -0.5), radius: 0.09, narrow: 1 },
  ];
}

/** One kind of animal's body, as arrows and the model need it. Sizes are for an animal of size 1. */
export interface Anatomy {
  stance: Record<Pose, { low: number; neck: number }>;
  shapes: (neck: number) => Shape[];
  /** The middle of the chest, standing. */
  chest: number;
  /** Nothing solid is outside this box, half its width and length and all its height. */
  box: Vec;
  /** How it rears up on its hind legs: in which pose, how far back it tips, and the hips it tips about. */
  rears?: { pose: Pose; tip: number; hips: Vec };
}
export const deerAnatomy: Anatomy = { stance, shapes, chest: 0.93, box: v(0.6, 2, 1.4) };

const small = { base: v(0, 0.17, 0.11), neck: 0.11 };

/** A rabbit, sitting hunched the way it usually does. The shapes are a little generous, because it is a tiny target. */
export const rabbitAnatomy: Anatomy = {
  stance: {
    walk: { low: 0, neck: 0.75 },
    graze: { low: 0.01, neck: 1.75 },
    drink: { low: 0.01, neck: 1.75 },
    rest: { low: 0.045, neck: 0.9 },
    watch: { low: -0.045, neck: 0.25 },
    check: { low: 0, neck: 0.5 },
    stamp: { low: 0, neck: 0.5 },
    run: { low: 0, neck: 1.05 },
    hide: { low: 0.05, neck: 1.2 },
    down: { low: 0.06, neck: 1.5 },
    dead: { low: 0.075, neck: 1.3 },
  },
  shapes: (neck) => {
    const { base } = small;
    const head = v(0, base.y + Math.cos(neck) * small.neck, base.z + Math.sin(neck) * small.neck);
    const nose = v(0, head.y - 0.02, head.z + 0.07);
    return [
      { organ: 'heart', from: v(0, 0.13, 0.09), to: v(0, 0.13, 0.06), radius: 0.032, narrow: 1 },
      { organ: 'lungs', from: v(0, 0.16, 0.09), to: v(0, 0.17, 0), radius: 0.052, narrow: 1 },
      { organ: 'spine', from: v(0, 0.235, 0.06), to: v(0, 0.24, -0.14), radius: 0.014, narrow: 1 },
      { organ: 'spine', from: head, to: v(0, mix(head.y, nose.y, 0.4), mix(head.z, nose.z, 0.4)), radius: 0.035, narrow: 1 },
      { organ: 'liver', from: v(0, 0.15, -0.03), to: v(0, 0.15, -0.06), radius: 0.045, narrow: 1 },
      { organ: 'muscle', from: v(0, 0.16, 0.09), to: v(0, 0.15, -0.13), radius: 0.1, narrow: 0.9 },
      { organ: 'muscle', from: base, to: head, radius: 0.055, narrow: 0.9 },
      { organ: 'muscle', from: head, to: nose, radius: 0.045, narrow: 0.9 },
    ];
  },
  chest: 0.16,
  box: v(0.2, 0.5, 0.45),
};

/** A squirrel, a little generous like the rabbit. Its tail is only fur, so arrows pass through it. */
export const squirrelAnatomy: Anatomy = {
  stance: {
    walk: { low: 0, neck: 0.9 },
    graze: { low: -0.02, neck: 0.8 },
    drink: { low: 0, neck: 1.7 },
    rest: { low: 0.015, neck: 1.1 },
    watch: { low: -0.03, neck: 0.4 },
    check: { low: 0, neck: 0.6 },
    stamp: { low: 0, neck: 0.15 },
    run: { low: 0, neck: 1.1 },
    hide: { low: 0.02, neck: 1.2 },
    down: { low: 0.03, neck: 1.4 },
    dead: { low: 0.035, neck: 1.2 },
  },
  shapes: (neck) => {
    const base = v(0, 0.1, 0.08);
    const head = v(0, base.y + Math.cos(neck) * 0.055, base.z + Math.sin(neck) * 0.055);
    return [
      { organ: 'heart', from: v(0, 0.07, 0.06), to: v(0, 0.07, 0.04), radius: 0.026, narrow: 1 },
      { organ: 'lungs', from: v(0, 0.08, 0.06), to: v(0, 0.085, 0), radius: 0.037, narrow: 1 },
      { organ: 'spine', from: v(0, 0.135, 0.04), to: v(0, 0.135, -0.08), radius: 0.011, narrow: 1 },
      { organ: 'spine', from: head, to: v(0, head.y, head.z + 0.015), radius: 0.028, narrow: 1 },
      { organ: 'liver', from: v(0, 0.075, -0.025), to: v(0, 0.075, -0.045), radius: 0.033, narrow: 1 },
      { organ: 'muscle', from: v(0, 0.08, 0.07), to: v(0, 0.08, -0.08), radius: 0.075, narrow: 0.95 },
      { organ: 'muscle', from: base, to: v(0, head.y - 0.005, head.z + 0.03), radius: 0.042, narrow: 1 },
    ];
  },
  chest: 0.08,
  box: v(0.15, 0.3, 0.25),
};

/** A skunk: low, broad and slow. */
export const skunkAnatomy: Anatomy = {
  stance: {
    walk: { low: 0, neck: 1.35 },
    graze: { low: 0.01, neck: 1.95 },
    drink: { low: 0.01, neck: 2 },
    rest: { low: 0.075, neck: 1.6 },
    watch: { low: 0, neck: 0.95 },
    check: { low: 0, neck: 1.1 },
    stamp: { low: 0, neck: 1.25 },
    run: { low: 0, neck: 1.35 },
    hide: { low: 0.05, neck: 1.6 },
    down: { low: 0.08, neck: 1.8 },
    dead: { low: 0.09, neck: 1.5 },
  },
  shapes: (neck) => {
    const base = v(0, 0.19, 0.14);
    const head = v(0, base.y + Math.cos(neck) * 0.11, base.z + Math.sin(neck) * 0.11);
    const nose = v(0, head.y - 0.025, head.z + 0.08);
    return [
      { organ: 'heart', from: v(0, 0.13, 0.12), to: v(0, 0.13, 0.09), radius: 0.036, narrow: 1 },
      { organ: 'lungs', from: v(0, 0.165, 0.13), to: v(0, 0.175, 0.02), radius: 0.058, narrow: 1 },
      { organ: 'spine', from: v(0, 0.255, 0.1), to: v(0, 0.265, -0.15), radius: 0.015, narrow: 1 },
      { organ: 'spine', from: head, to: v(0, mix(head.y, nose.y, 0.4), mix(head.z, nose.z, 0.4)), radius: 0.036, narrow: 1 },
      { organ: 'liver', from: v(0, 0.155, -0.03), to: v(0, 0.155, -0.06), radius: 0.05, narrow: 1 },
      { organ: 'muscle', from: v(0, 0.17, 0.13), to: v(0, 0.18, -0.15), radius: 0.11, narrow: 0.95 },
      { organ: 'muscle', from: base, to: head, radius: 0.06, narrow: 1 },
      { organ: 'muscle', from: head, to: nose, radius: 0.045, narrow: 1 },
    ];
  },
  chest: 0.165,
  box: v(0.25, 0.5, 0.5),
};

/** A black bear, standing on all fours with its head carried low. */
export const bearAnatomy: Anatomy = {
  stance: {
    walk: { low: 0, neck: 1.3 },
    graze: { low: 0, neck: 2.2 },
    drink: { low: 0.05, neck: 2.35 },
    rest: { low: 0.34, neck: 1.6 },
    watch: { low: 0, neck: 1.9 },
    check: { low: 0, neck: 0.95 },
    stamp: { low: 0, neck: 1.5 },
    run: { low: 0, neck: 1.4 },
    hide: { low: 0.08, neck: 1.2 },
    down: { low: 0.36, neck: 1.8 },
    dead: { low: 0.38, neck: 1.5 },
  },
  shapes: (neck) => {
    const base = v(0, 0.72, 0.42);
    const head = v(0, base.y + Math.cos(neck) * 0.34, base.z + Math.sin(neck) * 0.34);
    const nose = v(0, head.y - 0.07, head.z + 0.24);
    const limb = (x: number): Shape[] => [
      // The shoulder blade and upper arm, just under the hide.
      { organ: 'muscle', from: v(x * 0.2, 0.76, 0.36), to: v(x * 0.21, 0.55, 0.45), radius: 0.075, narrow: 0.8, bone: true },
      { organ: 'muscle', from: v(x * 0.18, 0.5, 0.4), to: v(x * 0.19, 0.12, 0.42), radius: 0.09, narrow: 1 },
      { organ: 'muscle', from: v(x * 0.17, 0.52, -0.42), to: v(x * 0.19, 0.12, -0.46), radius: 0.11, narrow: 1 },
    ];
    return [
      { organ: 'heart', from: v(0, 0.47, 0.3), to: v(0, 0.52, 0.24), radius: 0.075, narrow: 0.95 },
      { organ: 'lungs', from: v(0, 0.61, 0.36), to: v(0, 0.64, 0.06), radius: 0.155, narrow: 1 },
      { organ: 'spine', from: v(0, 0.86, 0.4), to: v(0, 0.87, -0.45), radius: 0.045, narrow: 1 },
      { organ: 'spine', from: base, to: head, radius: 0.04, narrow: 1 },
      { organ: 'spine', from: head, to: v(0, mix(head.y, nose.y, 0.35), mix(head.z, nose.z, 0.35)), radius: 0.085, narrow: 0.9 },
      { organ: 'liver', from: v(0, 0.6, -0.04), to: v(0, 0.6, -0.16), radius: 0.14, narrow: 1 },
      { organ: 'muscle', from: v(0, 0.63, 0.38), to: v(0, 0.64, -0.42), radius: 0.29, narrow: 0.88 },
      { organ: 'muscle', from: base, to: head, radius: 0.19, narrow: 0.9 },
      { organ: 'muscle', from: head, to: nose, radius: 0.12, narrow: 0.9 },
      ...limb(1), ...limb(-1),
    ];
  },
  chest: 0.61,
  box: v(0.6, 1.4, 1.3),
  rears: { pose: 'watch', tip: 1.15, hips: v(0, 0.5, -0.4) },
};

/** Most serious first. An arrow that passes through several counts as the worst of them. */
const worst: readonly Organ[] = ['heart', 'lungs', 'spine', 'liver', 'muscle'];
export const worseOf = (a: Organ, b: Organ): Organ => (worst.indexOf(a) <= worst.indexOf(b) ? a : b);

/** Something to hit. It has a deer's body unless it says otherwise. */
export interface Target extends Point {
  heading: number; pose: Pose; size: number; species?: { anatomy: Anatomy; sizeClass?: number };
  /** Set while it holds on to a trunk: it faces the bark, with its nose up or down. */
  cling?: 'up' | 'down' | undefined;
}

/** Shortest distance from a point to a line between two others. */
function gap(p: Vec, a: Vec, b: Vec, narrow: number): number {
  const ab = v(b.x - a.x, b.y - a.y, b.z - a.z);
  const ap = v(p.x - a.x, p.y - a.y, p.z - a.z);
  const long = ab.x ** 2 + ab.y ** 2 + ab.z ** 2;
  const t = Math.min(1, Math.max(0, (ap.x * ab.x + ap.y * ab.y + ap.z * ab.z) / long));
  return Math.hypot((ap.x - ab.x * t) / narrow, ap.y - ab.y * t, ap.z - ab.z * t);
}

/**
 * Follows an arrow through the animal. Gives what it hits and how far along,
 * or nothing if it misses. Heavy bone stops an arrow from a bow too weak for it. Heights are above the ground under the animal.
 */
export function pierce(target: Target, from: Vec, way: Vec, length: number, power: number = tuning.bow.power): { organ: Organ; at: number; bone?: true } | undefined {
  const { stance, shapes, box, rears } = target.species?.anatomy ?? deerAnatomy;
  const { low, neck } = stance[target.pose];
  const parts = shapes(neck);
  const sin = Math.sin(target.heading);
  const cos = Math.cos(target.heading);
  const reared = rears && rears.pose === target.pose ? rears : undefined;
  const weak = power < (target.species?.sizeClass ?? 0);
  const inside = (d: number): Vec => {
    const dx = from.x + way.x * d - target.x;
    const dz = from.z + way.z * d - target.z;
    if (target.cling) {
      // On a trunk its back points away from the tree, and its nose points up or down.
      const nose = target.cling === 'up' ? 1 : -1;
      const out = -(dx * sin + dz * cos);
      return v(((dx * cos - dz * sin) * nose) / target.size, out / target.size + low, ((from.y + way.y * d) * nose) / target.size);
    }
    const p = v((dx * cos - dz * sin) / target.size, (from.y + way.y * d) / target.size + low, (dx * sin + dz * cos) / target.size);
    if (!reared) return p;
    // Undo the tipping, so the same shapes serve for an animal on its hind legs.
    const { hips, tip } = reared;
    const y = p.y - hips.y;
    const z = p.z - hips.z;
    return v(p.x, hips.y + y * Math.cos(tip) - z * Math.sin(tip), hips.z + z * Math.cos(tip) + y * Math.sin(tip));
  };
  let organ: Organ | undefined;
  let entered = 0;
  // Once it is in, the arrow carries on through the body.
  for (let d = 0; d <= (organ ? entered + 1 : length); d += 0.02) {
    const p = inside(d);
    if (Math.abs(p.x) > box.x || Math.abs(p.z) > box.z || p.y > box.y) continue;
    if (weak && organ === 'muscle' && parts.some((s) => s.bone && gap(p, s.from, s.to, s.narrow) <= s.radius)) return { organ, at: entered, bone: true };
    for (const s of parts) {
      if (gap(p, s.from, s.to, s.narrow) > s.radius) continue;
      if (!organ) entered = d;
      organ = organ ? worseOf(organ, s.organ) : s.organ;
    }
  }
  return organ ? { organ, at: entered } : undefined;
}
