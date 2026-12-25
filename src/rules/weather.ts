import { tuning } from '../settings/tuning';
import { noise, smoothstep } from './maths';

const { mist, rain } = tuning;

/** Showers that come and go. The same day of the same hunt always has the same weather, so a save needs none of it. */
export class Weather {
  /** 0 when dry, 1 in a full downpour. */
  rain = 0;
  /** Clouds gather before the rain and leave after it. */
  cloud = 0;
  /** Morning mist. It changes what you see, not what the animals notice. */
  mist = 0;
  /** Set to hold the rain on or off, for testing. */
  held: number | undefined;

  constructor(private readonly seed: number, private readonly changes: boolean) {}

  at(hours: number): { rain: number; cloud: number } {
    if (!this.changes) return { rain: 0, cloud: 0 };
    const spell = noise(hours / rain.spellHours + (this.seed % 997) * 7.3, 83);
    // The first morning is always dry, so the first tracks you meet are easy to read.
    return { rain: smoothstep(...rain.falls, spell) * smoothstep(rain.dryUntil, rain.dryUntil + 0.7, hours), cloud: smoothstep(...rain.gathers, spell) * smoothstep(rain.dryUntil - 1.5, rain.dryUntil, hours) };
  }

  private mistAt(hours: number): number {
    const hour = ((hours % 24) + 24) % 24;
    const today = 0.35 + 0.65 * noise(Math.floor(hours / 24) * 1.37 + (this.seed % 89), 12);
    return today * (1 - smoothstep(0, mist.lasts, Math.abs(hour - mist.hour)));
  }

  tick(hours: number): void {
    this.mist = this.mistAt(hours);
    const now = this.held === undefined ? this.at(hours) : { rain: this.held, cloud: this.held };
    this.rain = now.rain;
    this.cloud = now.cloud;
  }
}
