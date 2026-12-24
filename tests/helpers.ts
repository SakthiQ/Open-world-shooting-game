import { tuning } from '../src/settings/tuning';
import { Deer, type Surroundings } from '../src/rules/deer';
import { randomFrom, type Point } from '../src/rules/maths';
import type { Presence } from '../src/rules/senses';

export const dayTime: Surroundings = { hour: 7, night: false, wind: { direction: 0, speed: 0 }, hourSeconds: 20 };

export const person = (at: Point, extra: Partial<Presence> = {}): Presence =>
  ({ ...at, crouched: false, moving: false, inTallGrass: false, noise: 0, ...extra });

export const deerAt = (p: Point, facing = 0): Deer => {
  const deer = new Deer(p.x, p.z, randomFrom(3));
  deer.heading = deer.facing = facing;
  return deer;
};

/** Seconds until the deer runs, or undefined if it never does. */
export function untilItRuns(gainPerSecond: number): number | undefined {
  let awareness = 0;
  for (let t = 0; t < 600; t += 0.01) {
    awareness = Math.max(0, awareness + (gainPerSecond - tuning.senses.fadePerSecond) * 0.01);
    if (awareness >= tuning.deer.fleeAt) return t;
  }
  return undefined;
}
