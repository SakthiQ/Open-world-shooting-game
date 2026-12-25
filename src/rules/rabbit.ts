import { tuning } from '../settings/tuning';
import type { Surroundings } from './animal';
import { Hopper } from './hopper';
import { directionTo, distance, mix, radians, turn, type Point } from './maths';
import { isTallGrass, type Warren } from './meadow';
import { species } from './species';

const { rabbit: ways } = tuning;

type Place = keyof Warren;
/** It feeds at both ends of the day and through the night, and lies up while the sun is high. */
export const placeAt = (hour: number): Place => (hour >= 9.5 && hour < 15.5 ? 'form' : hour >= 15.5 && hour < 21 ? 'patch' : 'lawn');

/** Small and harmless. It freezes when it notices you, then zigzags into tall grass. */
export class Rabbit extends Hopper {
  place: Place = 'lawn';

  private side = 1;
  private swerveLeft = 0;

  constructor(readonly home: Warren, random: () => number) {
    super(species.rabbit, home.lawn, random, ways);
  }

  protected beCalm(seconds: number, around: Surroundings): void {
    this.place = placeAt(around.hour);
    const at = this.home[this.place];
    const away = distance(this, at);
    if (this.place === 'form') {
      if (away > 0.6) { this.walk(at, seconds); return; }
      this.pose = 'rest';
      this.speed = 0;
      return;
    }
    if (away > ways.feedsWithin + 1) { this.distracted(); this.walk(at, seconds); return; }
    this.feed(at, seconds);
  }

  /** Thumps once, then presses itself flat and does not move at all. */
  protected override beAlarmed(): void {
    if (this.mood !== 'alarmed') this.sounds.push('thump');
    this.distracted();
    this.mood = 'alarmed';
    this.pose = 'hide';
    this.speed = 0;
  }

  /** Swerves from side to side, until the last few metres. */
  protected override bolt(to: Point, speed: number, seconds: number): void {
    this.swerveLeft -= seconds;
    if (this.swerveLeft <= 0) {
      this.side = -this.side;
      this.swerveLeft = mix(...ways.swerveSeconds, this.random());
    }
    const left = distance(this, to);
    const way = directionTo(this, to) + (left > 5 ? this.side * radians(ways.swerveAngle) : 0);
    const next = left > 5 ? { x: this.x + Math.sin(way) * 4, z: this.z + Math.cos(way) * 4 } : to;
    this.moveTo(next, speed, seconds, 13);
  }

  /** The best tall grass nearby, on the far side from trouble. */
  protected override coverFrom(danger: Point): Point {
    const [near, far] = ways.coverFrom;
    const away = directionTo(danger, this);
    let best: Point | undefined;
    let most = -Infinity;
    for (let r = near; r <= far; r += 5) {
      for (let a = 0; a < 24; a++) {
        const way = (a / 24) * Math.PI * 2;
        const at = { x: this.x + Math.sin(way) * r, z: this.z + Math.cos(way) * r };
        if (Math.hypot(at.x, at.z) > tuning.meadow.size / 2 - 15 || !isTallGrass(at.x, at.z)) continue;
        const score = distance(at, danger) - Math.abs(turn(away, way)) * 12 - r * 0.4;
        if (score > most) { most = score; best = at; }
      }
    }
    return best ?? super.coverFrom(danger);
  }
}
