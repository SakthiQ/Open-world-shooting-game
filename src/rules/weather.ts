import { tuning } from '../settings/tuning';
import { noise, smoothstep } from './maths';

const { rain } = tuning;

/** Showers that come and go. The same day of the same hunt always has the same weather, so a save needs none of it. */
export class Weather {
  /** 0 when dry, 1 in a full downpour. */
  rain = 0;
  /** Clouds gather before the rain and leave after it. */
  cloud = 0;
  /** Set to hold the rain on or off, for testing. */
  held: number | undefined;

  constructor(private readonly seed: number, private readonly changes: boolean) {}

  at(hours: number): { rain: number; cloud: number } {
    if (!this.changes) return { rain: 0, cloud: 0 };
    const spell = noise(hours / rain.spellHours + (this.seed % 997) * 7.3, 83);
    // The first morning is always dry, so the first tracks you meet are easy to read.
    return { rain: smoothstep(...rain.falls, spell) * smoothstep(rain.dryUntil, rain.dryUntil + 0.7, hours), cloud: smoothstep(...rain.gathers, spell) * smoothstep(rain.dryUntil - 1.5, rain.dryUntil, hours) };
  }

  tick(hours: number): void {
    const now = this.held === undefined ? this.at(hours) : { rain: this.held, cloud: this.held };
    this.rain = now.rain;
    this.cloud = now.cloud;
  }
}
