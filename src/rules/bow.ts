import { tuning } from '../settings/tuning';
import type { Animal } from './animal';
import { clamp, type Point } from './maths';
import { blockersNear, groundAt, inWater, type Blocker } from './meadow';
import type { Air } from './senses';

const { bow } = tuning;

export interface Arrow { x: number; y: number; z: number; vx: number; vy: number; vz: number; state: 'flying' | 'stuck' | 'inside'; age: number; /** Which animal it is inside. */ hit?: Animal; /** Fired from the rifle, so nobody picks it up again. */ bullet?: true }

/** How far up the arrow leaves, so it crosses the aiming point at the sighted distance. */
export const sightLift = Math.atan((bow.gravity * bow.sightedAt) / (2 * bow.speed ** 2));

export class Bow {
  arrows: number = bow.arrows;
  /** 0 at rest, 1 at full draw. */
  draw = 0;
  /** Seconds held at full draw. */
  held = 0;
  private nock = 0;
  private pulling = false;
  private lowered = false;

  get ready(): boolean { return this.arrows > 0 && this.nock <= 0; }

  /** Returns the arrow's speed at the moment it is let go. */
  tick(seconds: number, pull: boolean, lower: boolean): number | undefined {
    this.nock = Math.max(0, this.nock - seconds);
    if (lower && this.pulling) this.lowered = true;
    // Busy hands lower the bow too, even though they are no longer pulling.
    if (!pull && !lower) this.lowered = false;

    if (pull && !this.lowered && this.ready) {
      this.pulling = true;
      this.draw = clamp(this.draw + seconds / bow.drawSeconds, 0, 1);
      this.held = this.draw >= 1 ? this.held + seconds : 0;
      return undefined;
    }
    const drawn = this.draw;
    const loose = this.pulling && !this.lowered && drawn >= bow.leastDraw;
    this.pulling = false;
    this.held = 0;
    if (!loose) { this.draw = Math.max(0, drawn - seconds * 3); return undefined; }
    this.draw = 0;
    this.arrows--;
    this.nock = bow.nockSeconds;
    return bow.speed * (0.45 + 0.55 * drawn);
  }

  /** How much the aim wanders, in radians. Tired arms and moving feet both show. */
  unsteady(moving: boolean, crouched: boolean): number {
    const tired = Math.max(0, this.held - bow.steadySeconds) * 0.004;
    return this.draw * ((moving ? 0.014 : 0.0035) * (crouched ? 0.65 : 1) + Math.min(0.02, tired));
  }
}

/** Moves an arrow through the air for one small step. */
export function fly(a: Arrow, seconds: number, wind: Air): void {
  const rx = a.vx - Math.sin(wind.direction) * wind.speed;
  const rz = a.vz - Math.cos(wind.direction) * wind.speed;
  const slow = (a.bullet ? tuning.rifle.drag : bow.drag) * Math.hypot(rx, a.vy, rz);
  const vy = a.vy;
  a.vx -= slow * rx * seconds;
  a.vy -= (bow.gravity + slow * a.vy) * seconds;
  a.vz -= slow * rz * seconds;
  a.x += a.vx * seconds;
  a.y += ((vy + a.vy) / 2) * seconds;
  a.z += a.vz * seconds;
  a.age += seconds;
}

export type Surface = 'rock' | 'wood' | 'water' | 'dirt';
/** What a landed arrow or bullet has hit. */
export function surfaceAt(a: Arrow): Surface {
  const inTheWay = blockerAt(a, a.y);
  if (inTheWay) return inTheWay.kind === 'rock' ? 'rock' : 'wood';
  return inWater(a.x, a.z) ? 'water' : 'dirt';
}

/** True once the arrow has met the ground, a rock or a tree. */
export const hasLanded = (a: Arrow): boolean => a.y <= groundAt(a.x, a.z) || insideSomething(a, a.y);

const insideSomething = (p: Point, y: number): boolean => Boolean(blockerAt(p, y));
const blockerAt = (p: Point, y: number): Blocker | undefined =>
  blockersNear(p.x, p.z).find((b) => Math.abs(p.x - b.x) < b.radius && Math.abs(p.z - b.z) < b.radius
    && Math.hypot(p.x - b.x, p.z - b.z) < b.radius && y < groundAt(b.x, b.z) + b.height);
