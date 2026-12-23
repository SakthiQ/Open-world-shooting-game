import { tuning } from '../settings/tuning';
import { distance, type Point } from './maths';
import type { Need, Spot } from './meadow';

export type Cause = 'sight' | 'sound' | 'scent';

/** Somewhere the animal was scared. */
export interface ScaryPlace extends Point { scares: number; cause: Cause }

/** The heart of the game: what an animal remembers about you. */
export class Memory {
  /** Oldest first. */
  places: ScaryPlace[] = [];
  private quietDays = 0;

  scare(at: Point, cause: Cause): void {
    this.quietDays = 0;
    const known = this.placeAt(at);
    if (known) {
      known.scares = Math.min(tuning.memory.mostScares, known.scares + 1);
      known.cause = cause;
      return;
    }
    this.places.push({ x: at.x, z: at.z, scares: 1, cause });
    if (this.places.length > tuning.memory.places) this.places.shift();
  }

  /** Each place loses one scare after every three days without a new scare anywhere. */
  tick(days: number): void {
    if (this.places.length === 0) return;
    this.quietDays += days;
    while (this.quietDays >= tuning.memory.quietDaysToForget) {
      this.quietDays -= tuning.memory.quietDaysToForget;
      for (const p of this.places) p.scares--;
      this.places = this.places.filter((p) => p.scares > 0);
    }
  }

  /** The scariest remembered place that covers this point. */
  placeAt(at: Point): ScaryPlace | undefined {
    return this.places
      .filter((p) => distance(p, at) <= tuning.memory.placeRadius)
      .sort((a, b) => b.scares - a.scares)[0];
  }

  scaresAt(at: Point): number { return this.placeAt(at)?.scares ?? 0; }
}

/**
 * Where the animal goes for something it needs. Returns nothing when no place
 * feels safe enough right now, and the animal goes without.
 */
export function chooseSpot(need: Need, spots: readonly Spot[], memory: Memory, night: boolean): Spot | undefined {
  const options = spots.filter((s) => s.need === need).sort((a, b) => Number(a.backup) - Number(b.backup));
  const calmest = [...options].sort((a, b) => memory.scaresAt(a) - memory.scaresAt(b))[0];
  // It always rests somewhere, whatever happened there.
  if (need === 'bed') return calmest;

  const safe = options.find((s) => {
    const scares = memory.scaresAt(s);
    return scares < 2 || (scares === 2 && night);
  });
  // Both ruined, and stage 1 has no other region to move to.
  return safe ?? (night ? calmest : undefined);
}
