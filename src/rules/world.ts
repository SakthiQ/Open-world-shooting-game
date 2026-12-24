import { tuning } from '../settings/tuning';
import { pierce, stance, type Organ } from './body';
import { Bow, fly, hasLanded, sightLift, type Arrow } from './bow';
import { Clock, type Mode } from './clock';
import { Deer } from './deer';
import { Focus } from './focus';
import { Hunter, type Steps } from './hunter';
import { distance, randomFrom } from './maths';
import { groundAt, spots } from './meadow';
import { freshness, price, rate, type Stars, type Worth } from './pelt';
import { Signs } from './signs';
import { Wind } from './wind';

const step = 1 / 60;
const arrowStep = 1 / 480;

/** What the player is doing with their hands and eyes. */
export interface Actions {
  pull: boolean;
  lower: boolean;
  focus: boolean;
  use: boolean;
  /** Where they look, including any unsteadiness. */
  yaw: number;
  pitch: number;
}
export const idle: Actions = { pull: false, lower: false, focus: false, use: false, yaw: 0, pitch: 0 };

export type Happening = 'loose' | 'hit' | 'landed' | 'pickedUp' | 'fell' | 'lost' | 'harvested';

export interface Harvest extends Worth { hits: readonly Organ[]; why: string; pays: number; minutes: number }

/** Everything that happens in the meadow, with no graphics. */
export class World {
  readonly clock: Clock;
  readonly wind: Wind;
  readonly hunter = new Hunter(14, -160);
  readonly deer: Deer;
  readonly signs = new Signs();
  readonly focus = new Focus();
  readonly bow = new Bow();
  readonly arrows: Arrow[] = [];
  /** What happened during the last tick. */
  happenings: Happening[] = [];
  harvest: Harvest | undefined;
  /** 0 to 1 while harvesting. */
  harvesting = 0;
  /** Seconds since the first arrow hit. */
  sinceHit: number | undefined;
  lost = false;
  private diedAt: number | undefined;
  private owed = 0;
  private readonly random: () => number;

  constructor(seed = 1, readonly mode: Mode = 'stalk') {
    this.random = randomFrom(seed);
    this.wind = new Wind(1 + this.random() * 40);
    const home = spots.find((s) => s.need === 'food')!;
    this.deer = new Deer(home.x, home.z, this.random, mode === 'hunt' ? 0.88 + this.random() * 0.36 : 1);
    this.clock = new Clock(mode, mode === 'hunt' ? tuning.clock.startHour - 24 : undefined);
    // The deer has already lived a day here, so there are tracks to find.
    if (mode === 'hunt') while (this.clock.total < tuning.clock.startHour) this.advance(1 / 10, false);
  }

  /** Advances by real time, in small equal steps so speed never changes the outcome. */
  tick(seconds: number, steps: Steps, actions: Actions = idle): void {
    this.happenings = [];
    this.owed += Math.min(seconds, 0.25);
    while (this.owed >= step) {
      this.owed -= step;
      this.hunter.tick(step, steps);
      this.advance(step, true);
      if (this.mode === 'hunt') this.hunt(step, actions);
    }
  }

  /** Jumps ahead for testing. The deer cannot notice the hunter while time is skipped. */
  skip(hours: number): void {
    const until = this.clock.total + hours;
    while (this.clock.total < until) this.advance(this.mode === 'hunt' ? 1 / 10 : 1 / 20, false);
  }

  private advance(seconds: number, noticed: boolean): void {
    this.clock.tick(seconds);
    this.wind.tick(seconds);
    const { life } = this.deer;
    this.deer.tick(seconds, noticed ? this.hunter : undefined, {
      hour: this.clock.hour, night: this.clock.isNight, wind: this.wind, hourSeconds: this.clock.hourSeconds,
    });
    if (this.mode === 'hunt') this.signs.tick(seconds / this.clock.hourSeconds, this.clock.total, this.deer, this.random);
    if (life !== 'dead' && this.deer.life === 'dead') this.onDeath();
  }

  private onDeath(): void {
    this.diedAt = this.clock.total;
    this.happenings.push('fell');
    this.signs.pool(this.deer, this.clock.total, this.deer.bleeding ?? 'muscle', this.random);
  }

  private hunt(seconds: number, actions: Actions): void {
    const { hunter, bow, deer } = this;
    this.focus.tick(seconds, actions.focus, hunter.moving);
    const speed = bow.tick(seconds, actions.pull, actions.lower);
    if (speed !== undefined) this.loose(speed, actions.yaw, actions.pitch);
    for (const a of this.arrows) if (a.state === 'flying') this.carry(a, seconds);

    if (this.sinceHit !== undefined && !this.harvest) {
      this.sinceHit += seconds;
      if (!this.lost && this.sinceHit > tuning.hurt.lostAfter) { this.lost = true; this.happenings.push('lost'); }
    }

    const canHarvest = deer.life === 'dead' && !this.harvest && distance(hunter, deer) < tuning.pelt.harvestWithin;
    if (canHarvest && actions.use) {
      this.harvesting += seconds / tuning.pelt.harvestSeconds;
      if (this.harvesting >= 1) this.takePelt();
    } else {
      this.harvesting = Math.max(0, this.harvesting - seconds * 3);
      if (actions.use) this.pickUp();
    }
  }

  private loose(speed: number, yaw: number, pitch: number): void {
    const { hunter } = this;
    const up = pitch + sightLift;
    const flat = Math.cos(up);
    const eye = hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye;
    this.arrows.push({
      x: hunter.x, y: groundAt(hunter.x, hunter.z) + eye - 0.06, z: hunter.z,
      vx: -Math.sin(yaw) * flat * speed, vy: Math.sin(up) * speed, vz: -Math.cos(yaw) * flat * speed,
      state: 'flying', age: 0,
    });
    this.happenings.push('loose');
  }

  private carry(a: Arrow, seconds: number): void {
    const { deer } = this;
    for (let left = seconds; left > 0; left -= arrowStep) {
      const was = { x: a.x, y: a.y, z: a.z };
      fly(a, arrowStep, this.wind);
      if (distance(a, deer) < 3 && deer.life !== 'dead') {
        const length = Math.hypot(a.x - was.x, a.y - was.y, a.z - was.z);
        const way = { x: (a.x - was.x) / length, y: (a.y - was.y) / length, z: (a.z - was.z) / length };
        const hit = pierce(deer, { ...was, y: was.y - groundAt(deer.x, deer.z) }, way, length);
        if (hit) {
          a.state = 'inside';
          this.sinceHit ??= 0;
          deer.strike(hit.organ, this.hunter);
          this.happenings.push('hit');
          // A finishing shot ends it at once.
          if ((deer.life as string) === 'dead') this.onDeath();
          return;
        }
      }
      if (hasLanded(a) || a.age > 6) {
        a.state = 'stuck';
        a.y = Math.max(a.y, groundAt(a.x, a.z));
        this.happenings.push('landed');
        if (distance(a, deer) < tuning.bow.startles) deer.startle(a);
        return;
      }
    }
  }

  /** The nearest arrow within reach. */
  arrowNearby(): Arrow | undefined {
    return this.arrows.find((a) => a.state === 'stuck' && distance(a, this.hunter) < tuning.bow.pickUpWithin);
  }

  private pickUp(): void {
    const found = this.arrowNearby();
    if (!found) return;
    this.arrows.splice(this.arrows.indexOf(found), 1);
    this.bow.arrows++;
    this.happenings.push('pickedUp');
  }

  private takePelt(): void {
    const { deer } = this;
    const { stars, why } = rate(deer.hits);
    const worth: Worth = {
      base: tuning.pelt.base, rarity: 1, stars, size: Math.round(deer.size * 10) / 10,
      fresh: Math.round(freshness(this.clock.total - (this.diedAt ?? this.clock.total)) * 100) / 100,
    };
    this.harvest = { ...worth, hits: [...deer.hits], why, pays: price(worth), minutes: (this.sinceHit ?? 0) / 60 };
    const inside = this.arrows.filter((a) => a.state === 'inside').length;
    this.bow.arrows += inside;
    this.arrows.splice(0, this.arrows.length, ...this.arrows.filter((a) => a.state !== 'inside'));
    this.happenings.push('harvested');
  }
}

export type { Stars };
/** Where the middle of the chest is, for aiming in tests. */
export const chestHeight = (deer: Deer): number => (0.93 - stance[deer.pose].low) * deer.size;
