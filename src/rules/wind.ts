import { tuning } from '../settings/tuning';
import { mix, noise } from './maths';

export class Wind {
  private time: number;
  /** The direction the air is moving towards. */
  direction = 0;
  /** Metres per second. */
  speed = 0;
  /** How hard it is raining, from 0 to 1. */
  rain = 0;

  constructor(seed = 0) {
    this.time = seed * 1000;
    this.tick(0);
  }

  tick(seconds: number): void {
    this.time += seconds;
    const t = this.time / tuning.wind.shiftSeconds;
    this.direction = (noise(t * 0.55, 17) * 2.2 + noise(t * 2, 31) * 0.16) * Math.PI * 2;
    this.speed = mix(tuning.wind.slowest, tuning.wind.fastest, noise(t, 53) * 0.75 + noise(t * 4, 71) * 0.25);
  }
}
