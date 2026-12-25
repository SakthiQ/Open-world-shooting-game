import { tuning } from '../settings/tuning';
import { Animal, type Surroundings } from './animal';
import { directionTo, distance, mix, radians, turn, type Point } from './maths';
import { isTallGrass, type Warren } from './meadow';
import { species } from './species';

const { rabbit: ways } = tuning;

type Place = keyof Warren;
/** It feeds at both ends of the day and through the night, and lies up while the sun is high. */
export const placeAt = (hour: number): Place => (hour >= 9.5 && hour < 15.5 ? 'form' : hour >= 15.5 && hour < 21 ? 'patch' : 'lawn');

/** Small and harmless. It freezes when it notices you, then zigzags into tall grass. */
export class Rabbit extends Animal {
  place: Place = 'lawn';

  private nibbleLeft = 0;
  private hopTo: Point | undefined;
  private side = 1;
  private swerveLeft = 0;

  constructor(readonly home: Warren, random: () => number) {
    super(species.rabbit, home.lawn.x, home.lawn.z, random, mix(...ways.sizes, random()));
  }

  protected override distracted(): void { this.hopTo = undefined; }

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
    if (away > ways.feedsWithin + 1) { this.hopTo = undefined; this.walk(at, seconds); return; }
    this.feed(at, seconds);
  }

  /** One short hop, then a nibble, over and over. */
  private feed(at: Point, seconds: number): void {
    this.pose = 'graze';
    this.look(this.heading, seconds, 4);
    if (this.hopTo) {
      this.moveTo(this.hopTo, ways.grazeSpeed, seconds, 7);
      if (distance(this, this.hopTo) > 0.04) return;
      this.hopTo = undefined;
      this.nibbleLeft = mix(...ways.nibbleSeconds, this.random());
    }
    this.speed = 0;
    this.nibbleLeft -= seconds;
    if (this.nibbleLeft > 0) return;
    // It turns a little each time, and back towards the middle when it strays.
    const strayed = distance(this, at) > ways.feedsWithin - 1;
    const way = strayed ? directionTo(this, at) + (this.random() - 0.5) : this.heading + (this.random() - 0.5) * 2.4;
    this.hopTo = { x: this.x + Math.sin(way) * ways.hop, z: this.z + Math.cos(way) * ways.hop };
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
