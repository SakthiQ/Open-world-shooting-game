import { tuning } from '../settings/tuning';
import type { Animal } from './animal';
import { Bear } from './bear';
import { distance, type Point } from './maths';

const { quiet } = tuning;

/** Birds sing while all is well. When they stop, something is wrong, and it may not be you. */
export class Quiet {
  /** Seconds until they dare to start again. */
  hush = 0;
  /** True while it is a bear they have gone quiet for. */
  bear = false;

  get singing(): boolean { return this.hush <= 0; }

  shot(): void { this.hush = Math.max(this.hush, quiet.afterShot); }

  tick(seconds: number, hunter: Point & { running: boolean }, animals: readonly Animal[], rain: number): void {
    this.hush = Math.max(0, this.hush - seconds);
    this.bear = animals.some((a) => a instanceof Bear && a.life !== 'dead' && distance(a, hunter) < quiet.bearWithin);
    const fled = animals.some((a) => a.mood === 'fleeing' && a.pose === 'run' && distance(a, hunter) < quiet.fleeingWithin);
    if (this.bear || fled || hunter.running || rain > quiet.rain) this.hush = Math.max(this.hush, quiet.settles);
  }
}
