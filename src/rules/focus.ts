import { tuning } from '../settings/tuning';
import { clamp } from './maths';

/** Tracking Focus: brings out nearby signs, but tires quickly while you walk. */
export class Focus {
  charge = 1;
  on = false;
  private spent = false;

  tick(seconds: number, held: boolean, moving: boolean): void {
    const { movingSeconds, stillSeconds, refillSeconds } = tuning.focus;
    if (!held) this.spent = false;
    this.on = held && !this.spent && this.charge > 0;
    this.charge = clamp(this.charge + seconds * (this.on ? -1 / (moving ? movingSeconds : stillSeconds) : 1 / refillSeconds), 0, 1);
    // Once empty, let go and wait. Holding the key does not flicker it.
    if (this.on && this.charge <= 0) { this.spent = true; this.on = false; }
  }
}
