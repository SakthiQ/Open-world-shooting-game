import { tuning } from '../settings/tuning';
import { Animal, type Surroundings } from './animal';
import type { Organ } from './body';
import { directionTo, distance, mix, turn, turnTowards, type Point } from './maths';
import { bearSpots } from './meadow';
import { Memory } from './memory';
import { Roamer, type Day } from './roamer';
import type { Presence } from './senses';
import { species } from './species';

const { bear: ways } = tuning;

/** Busiest in the early morning and the evening, and asleep at night. */
const day: Day = [
  { from: 4.5, need: 'water' },
  { from: 5.5, need: 'food' },
  { from: 10.5, need: 'bed' },
  { from: 15.5, need: 'water' },
  { from: 17, need: 'food' },
  { from: 21.5, need: 'bed' },
];

/** Why it is standing up to you. */
export type Reason = keyof typeof ways.temper;
/** How far that has gone: not at all, warning, rushing at you, watching what you do, or a real charge. */
export type Stand = 'none' | 'warning' | 'bluff' | 'faceOff' | 'charge';

/**
 * Mostly keeps away from you. Cornered, wounded or with a cub, it warns you,
 * bluffs, and only then charges. Standing still or backing away ends a bluff.
 */
export class Bear extends Roamer {
  /** The old one is one of the few in the valley that never forgets you. */
  override readonly memory: Memory | undefined;
  stand: Stand = 'none';
  reason: Reason = 'cornered';
  /** 0 and it lets you be. 100 and it charges. */
  temper = 0;
  /** Seconds into a swipe, for the model. */
  swinging = -1;
  cub: Cub | undefined;

  private held = 0;
  private swatIn = 0;
  private swipes = 0;
  private rest = 0;
  private truce = 0;
  private lastSeen: Point | undefined;

  constructor(kind: keyof typeof bearSpots, random: () => number) {
    const spots = bearSpots[kind];
    const [least, most]: readonly [number, number] = kind === 'old' ? ways.sizes : ways.motherSizes;
    super(species.bear, spots[0]!, random, mix(least, most, random()), { day, spots, ways });
    this.memory = kind === 'old' ? new Memory() : undefined;
  }

  override tick(seconds: number, hunter: Presence | undefined, around: Surroundings): void {
    if (!hunter) this.settle();
    super.tick(seconds, hunter, around);
    if (this.life === 'dead' || this.life === 'down') this.settle();
    this.lastSeen = hunter && { x: hunter.x, z: hunter.z };
  }

  private settle(): void {
    this.stand = 'none';
    this.swinging = -1;
    if (this.mood === 'defending') this.mood = 'alarmed';
  }

  /** Why it would stand its ground right now, if it has any reason to. */
  private grounds(hunter: Presence): Reason | undefined {
    const near = distance(this, hunter);
    const knows = this.awareness >= ways.alarmedAt || this.life === 'hurt';
    if (!knows || (this.truce > 0 && near > ways.truceWithin)) return undefined;
    // Running away comes first. It turns on you only when that has failed.
    const running = this.pose === 'run';
    if (this.hits.length > 0 && near < (running ? ways.hitWithin : ways.woundedWithin)) return 'wounded';
    if (this.cub && !running && Math.min(near, distance(this.cub, hunter)) < ways.youngWithin) return 'young';
    return !running && near < ways.corneredWithin ? 'cornered' : undefined;
  }

  protected override defends(seconds: number, hunter: Presence): boolean {
    this.truce -= seconds;
    if (this.stand === 'none') {
      const reason = this.grounds(hunter);
      if (!reason) return false;
      this.reason = reason;
      this.temper = ways.temper[reason];
      this.swipes = 0;
      this.sounds.push('snort');
      this.to('warning');
    }
    this.mood = 'defending';
    this.awareness = Math.max(this.awareness, ways.alarmedAt);
    this.attention = { x: hunter.x, z: hunter.z };
    this.held += seconds;
    const before = { x: this.x, z: this.z };
    this.act(seconds, hunter);
    // Even standing still, a dying bear is running out of time.
    if (this.life === 'hurt') this.weaken(seconds, Math.max(distance(before, this), ways.fightingCosts * seconds));
    return true;
  }

  private act(seconds: number, hunter: Presence): void {
    const near = distance(this, hunter);
    if (this.stand === 'warning') {
      // Up on its hind legs for a better look, huffing.
      this.pose = 'watch';
      this.face(seconds, 2.5);
      this.judge(seconds, hunter, false);
      if (this.held < ways.warnSeconds) return;
      // Walk off and it lets you go. Run, and it comes after you.
      if (near > (this.temper >= 100 ? ways.givesUpBeyond : this.reach() * 1.15)) this.leave();
      else { this.sounds.push('snort'); this.to('bluff'); }
      return;
    }
    if (this.stand === 'bluff') {
      this.judge(seconds, hunter, false);
      if (near > ways.bluffStops && this.held < 5) { this.rush(hunter, ways.bluffSpeed, seconds); return; }
      this.sounds.push('swat');
      this.to(this.temper >= 100 ? 'charge' : 'faceOff');
      return;
    }
    if (this.stand === 'faceOff') {
      // Swatting the ground and watching. What you do now decides it.
      this.pose = 'stamp';
      this.face(seconds, 3);
      this.swatIn -= seconds;
      if (this.swatIn <= 0) { this.sounds.push('swat'); this.swatIn = 1.3; }
      this.judge(seconds, hunter, true);
      if (this.temper >= 100) { this.sounds.push('roar'); this.to('charge'); }
      else if (this.temper <= 0) this.leave();
      return;
    }
    this.charge(seconds, hunter, near);
  }

  /** How close you have to be for the reason it is fighting. */
  private reach(): number {
    return this.reason === 'wounded' ? ways.woundedWithin : this.reason === 'young' ? ways.youngWithin : ways.corneredWithin;
  }

  /** Running and coming closer make it angrier. Anything else lets it cool, once it has stopped to look. */
  private judge(seconds: number, hunter: Presence, cools: boolean): void {
    const was = this.lastSeen ? distance(this, this.lastSeen) : distance(this, hunter);
    const coming = this.speed < 0.1 ? (was - distance(this, hunter)) / seconds : 0;
    if (hunter.running) this.temper += ways.runningAngers * seconds;
    else if (coming > ways.comingFasterThan) this.temper += ways.comingAngers * seconds;
    else if (cools) this.temper -= ways.coolsPerSecond * seconds;
  }

  private charge(seconds: number, hunter: Presence, near: number): void {
    if (this.swinging >= 0) {
      // It lunges straight ahead. Running away is too slow, but a dash to the side is not.
      this.pose = 'stamp';
      this.swinging += seconds;
      this.speed = near > 1.2 ? ways.lungeSpeed : 0;
      this.x += Math.sin(this.heading) * this.speed * seconds;
      this.z += Math.cos(this.heading) * this.speed * seconds;
      if (this.swinging < ways.swipeSeconds) return;
      // It lands only if you are still there.
      this.sounds.push(near < ways.swipeReach + 0.3 ? 'swipe' : 'swing');
      this.swinging = -1;
      this.rest = ways.swipeEvery - ways.swipeSeconds;
      if (++this.swipes >= ways.swipes[this.reason]) this.leave();
      return;
    }
    if (this.held > ways.chaseSeconds) { this.leave(); return; }
    this.rest -= seconds;
    if (near > ways.swipeReach) { this.rush(hunter, ways.chargeSpeed, seconds); return; }
    this.face(seconds, 5);
    this.pose = 'stamp';
    if (this.rest <= 0) this.swinging = 0;
  }

  private rush(at: Point, speed: number, seconds: number): void {
    this.pose = 'run';
    this.moveTo(at, speed, seconds, 5);
    this.facing = this.heading;
  }

  /** It turns nearly on the spot, so it never swings close past you as it goes. */
  protected override bolt(to: Point, speed: number, seconds: number): void {
    const off = Math.abs(turn(this.heading, directionTo(this, to)));
    this.moveTo(to, off > 0.3 ? speed * 0.1 : speed, seconds, 6);
  }

  private face(seconds: number, rate: number): void {
    this.speed = 0;
    const towards = directionTo(this, this.attention);
    this.heading = turnTowards(this.heading, towards, seconds * rate);
    this.look(towards, seconds, rate * 2);
  }

  private to(stand: Stand): void {
    this.stand = stand;
    this.held = 0;
    this.swatIn = 1;
    this.rest = 0;
  }

  /** It has made its point, and goes. */
  private leave(): void {
    this.stand = 'none';
    this.swinging = -1;
    this.truce = ways.truceSeconds;
    this.pose = 'run';
    if (this.life === 'hurt') {
      this.mood = 'fleeing';
      this.runLeft = tuning.hurt.pushedRun;
      this.runFrom(this.attention);
    } else this.startFleeing(this.attention);
  }

  /** A fresh wound ends any truce, and any bluffing. */
  override strike(organ: Organ, from: Point): void {
    const was = this.stand;
    super.strike(organ, from);
    this.truce = 0;
    if (this.life === 'dead' || this.life === 'down') { this.settle(); return; }
    if (was === 'none') { this.pose = 'run'; return; }
    this.reason = 'wounded';
    if (was === 'warning') return;
    this.temper = 100;
    if (was !== 'charge') { this.sounds.push('roar'); this.to('charge'); }
  }
}

/** Stays close to its mother, and hides behind her. Nobody hunts it. */
export class Cub extends Animal {
  override readonly spared = true;

  constructor(readonly mother: Bear, random: () => number) {
    super(species.bear, mother.x - 2, mother.z - 1, random, ways.cubSize);
    mother.cub = this;
  }

  override tick(seconds: number, hunter: Presence | undefined): void {
    this.sounds = [];
    const { mother } = this;
    const scared = mother.stand !== 'none' || mother.mood === 'fleeing';
    // Beside her usually, and behind her when there is trouble.
    const side = scared && hunter ? directionTo(hunter, mother) : mother.heading + 2.5;
    const out = scared ? 5 : 2;
    const at = mother.life === 'dead' ? this.coverFrom(mother) : { x: mother.x + Math.sin(side) * out, z: mother.z + Math.cos(side) * out };
    this.mood = scared ? 'fleeing' : 'calm';
    const left = distance(this, at);
    if (left < (this.speed > 0 ? 0.4 : 1.6)) {
      this.speed = 0;
      this.pose = scared ? 'hide' : mother.pose === 'rest' ? 'rest' : 'graze';
      this.look(this.heading, seconds, 2);
      return;
    }
    const fast = scared || left > 6;
    this.pose = fast ? 'run' : 'walk';
    this.moveTo(at, fast ? ways.fleeSpeed : Math.min(2.2, 0.6 + left * 0.4), seconds, 4);
    this.look(this.heading, seconds, 4);
  }

  protected beCalm(): void {}
  override startle(): void {}
  override warn(): boolean { return false; }
}
