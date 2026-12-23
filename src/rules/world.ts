import { Clock } from './clock';
import { Deer } from './deer';
import { Hunter, type Steps } from './hunter';
import { randomFrom } from './maths';
import { spots } from './meadow';
import { Wind } from './wind';

const step = 1 / 60;

/** Everything that happens in the meadow, with no graphics. */
export class World {
  readonly clock = new Clock();
  readonly wind: Wind;
  readonly hunter = new Hunter(14, -160);
  readonly deer: Deer;
  private owed = 0;

  constructor(seed = 1) {
    const random = randomFrom(seed);
    this.wind = new Wind(1 + random() * 40);
    const home = spots.find((s) => s.need === 'food')!;
    this.deer = new Deer(home.x, home.z, random);
  }

  /** Advances by real time, in small equal steps so speed never changes the outcome. */
  tick(seconds: number, steps: Steps): void {
    this.owed += Math.min(seconds, 0.25);
    while (this.owed >= step) {
      this.owed -= step;
      this.hunter.tick(step, steps);
      this.advance(step, true);
    }
  }

  /** Jumps ahead for testing. The deer cannot notice the hunter while time is skipped. */
  skip(hours: number): void {
    const from = this.clock.day * 24 + this.clock.hour;
    while (this.clock.day * 24 + this.clock.hour < from + hours) this.advance(1 / 20, false);
  }

  private advance(seconds: number, noticed: boolean): void {
    this.clock.tick(seconds);
    this.wind.tick(seconds);
    this.deer.tick(seconds, noticed ? this.hunter : undefined, {
      hour: this.clock.hour, night: this.clock.isNight, wind: this.wind,
    });
  }
}
