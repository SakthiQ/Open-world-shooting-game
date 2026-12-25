export interface Point { x: number; z: number }

export const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export const smoothstep = (low: number, high: number, v: number): number => {
  const t = clamp((v - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Directions are angles where 0 faces +z and a quarter turn faces +x. */
export const directionTo = (from: Point, to: Point): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Shortest turn from one direction to another, between -PI and PI. */
export const turn = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d < -Math.PI) return d + Math.PI * 2;
  return d;
};

/** Turns towards a direction without going past it. */
export const turnTowards = (from: number, to: number, most: number): number =>
  from + clamp(turn(from, to), -most, most);

/** How strongly the nearest of some places covers a point: 1 within one distance, fading to 0 at another. */
export function covered(places: readonly Point[], x: number, z: number, inner: number, outer: number): number {
  let most = 0;
  for (const p of places) {
    if (Math.abs(p.x - x) >= outer || Math.abs(p.z - z) >= outer) continue;
    most = Math.max(most, 1 - smoothstep(inner, outer, Math.hypot(x - p.x, z - p.z)));
  }
  return most;
}

/** Repeatable random numbers, so a test always plays out the same way. */
export interface Luck { (): number; /** Starting again from this gives the same numbers from here on. */ readonly state: number }
export function randomFrom(seed: number): Luck {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.defineProperty(next, 'state', { get: () => s }) as Luck;
}

function lattice(x: number, z: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise between 0 and 1. */
export function noise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = smoothstep(0, 1, x - xi);
  const v = smoothstep(0, 1, z - zi);
  return mix(
    mix(lattice(xi, zi), lattice(xi + 1, zi), u),
    mix(lattice(xi, zi + 1), lattice(xi + 1, zi + 1), u),
    v,
  );
}
