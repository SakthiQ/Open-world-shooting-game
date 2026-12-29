import { tuning } from '../settings/tuning';
import { clamp, mix } from './maths';

const { breath } = tuning;

/** Holding your breath steadies the aim for a few seconds. Hold it too long and you gasp. */
export class Breath {
  /** 1 with full lungs, 0 when you have to breathe. */
  left = 1;
  /** Seconds of gasping still to come. */
  gasping = 0;
  /** 0 breathing, 1 fully settled. It takes a moment to settle. */
  private settled = 0;
  private spent = false;

  /** How much of the usual wander is left. More than 1 while gasping. */
  get sway(): number {
    return mix(1, breath.steadies, this.settled) * mix(1, breath.gasp, clamp(this.gasping / breath.gaspSeconds, 0, 1));
  }
  get holding(): boolean { return this.settled > 0.05; }

  /** Says when you start to hold it, and when it runs out. */
  tick(seconds: number, hold: boolean): 'held' | 'gasped' | undefined {
    if (!hold) this.spent = false;
    this.gasping = Math.max(0, this.gasping - seconds);
    const on = hold && !this.spent && this.gasping === 0;
    const was = this.settled;
    this.settled = clamp(was + (on ? seconds : -seconds) / breath.settleSeconds, 0, 1);
    this.left = clamp(this.left + (on ? -seconds / breath.holdSeconds : seconds / breath.refillSeconds), 0, 1);
    if (on && this.left === 0) {
      // Once empty, let go and wait. Keeping the key down does not help.
      this.spent = true;
      this.gasping = breath.gaspSeconds;
      return 'gasped';
    }
    return on && was === 0 ? 'held' : undefined;
  }
}
