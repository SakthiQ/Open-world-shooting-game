import { tuning } from '../settings/tuning';
import { Animal, type Surroundings } from './animal';
import { directionTo, distance, mix, turnTowards, type Point } from './maths';
import type { Den } from './meadow';
import type { Presence } from './senses';
import { species } from './species';

const { skunk: ways } = tuning;

type Place = keyof Den;
/** It is out from late afternoon to morning, and sleeps through the middle of the day. */
export const placeAt = (hour: number): Place => (hour >= 9 && hour < 16.5 ? 'bed' : hour >= 16.5 ? 'evening' : 'morning');

/** How far its warning has gone: none, stamping, tail up, or taking aim. */
export type Stage = 0 | 1 | 2 | 3;

/** Slow and unafraid. It warns you twice, each time for long enough to back away, and then it sprays. */
export class Skunk extends Animal {
  place: Place = 'morning';
  stage: Stage = 0;
  /** Seconds since it last sprayed. */
  sprayedAgo = Infinity;

  private near = Infinity;
  private held = 0;
  private stampsIn = 0;
  private settling = 0;
  private lookLeft = 0;
  private looked = false;
  private leaving = 0;
  private digLeft = 0;
  private digAt: Point | undefined;
  private around!: Surroundings;

  constructor(readonly home: Den, random: () => number) {
    super(species.skunk, home.morning.x, home.morning.z, random, mix(...ways.sizes, random()));
  }

  override tick(seconds: number, hunter: Presence | undefined, around: Surroundings): void {
    this.near = hunter ? distance(this, hunter) : Infinity;
    this.around = around;
    this.sprayedAgo += seconds;
    // Once it is warning you it knows exactly where you are.
    if (hunter && this.stage > 0) this.attention = { x: hunter.x, z: hunter.z };
    super.tick(seconds, hunter, around);
    if (this.life !== 'well' || this.mood === 'fleeing') this.stage = 0;
  }

  protected beCalm(seconds: number): void { this.live(seconds); }
  protected override beCurious(seconds: number): void { this.live(seconds); }
  protected override beAlarmed(seconds: number): void { this.live(seconds); }

  private live(seconds: number): void {
    const noticed = this.awareness >= ways.curiousAt;
    this.leaving -= seconds;
    if (this.stage > 0 || (noticed && this.near < ways.stampWithin && this.leaving <= 0)) { this.defend(seconds); return; }

    this.mood = noticed ? 'curious' : 'calm';
    // It looks up once, then gets on with things.
    if (noticed && !this.looked) { this.looked = true; this.lookLeft = 2.5; }
    if (this.awareness < 5) this.looked = false;
    if (this.lookLeft > 0) {
      this.lookLeft -= seconds;
      this.pose = 'watch';
      this.speed = 0;
      this.look(directionTo(this, this.attention), seconds, 2.5);
      return;
    }
    this.potter(seconds);
  }

  private to(stage: Stage): void {
    this.stage = stage;
    this.held = this.settling = 0;
    this.stampsIn = 0.2;
  }

  /** One warning at a time, never skipping any. Backing off calms it one step at a time. */
  private defend(seconds: number): void {
    if (this.stage === 0) this.to(1);
    this.mood = 'defending';
    this.speed = 0;
    this.held += seconds;
    const towards = directionTo(this, this.attention);

    if (this.stage === 1) {
      this.pose = 'stamp';
      this.heading = turnTowards(this.heading, towards, seconds * 3);
      this.look(towards, seconds, 5);
      this.stampsIn -= seconds;
      if (this.stampsIn <= 0) { this.sounds.push('stamp'); this.stampsIn = ways.stampEvery; }
      if (this.held >= ways.stampSeconds && this.near < ways.tailWithin) { this.to(2); return; }
      if (this.settled(ways.stampWithin, seconds)) this.goOnItsWay();
      return;
    }
    // It turns its back to you, and watches over its shoulder.
    this.pose = 'check';
    this.heading = turnTowards(this.heading, towards + Math.PI, seconds * 3);
    this.look(towards, seconds, 5);
    if (this.stage === 2) {
      const ready = this.sprayedAgo > ways.refillSeconds;
      if (ready && this.held >= ways.tailSeconds && this.near < ways.sprayWithin) { this.to(3); return; }
      if (this.settled(ways.tailWithin, seconds)) this.to(1);
      return;
    }
    if (this.held < ways.aimSeconds) return;
    this.sounds.push('spray');
    this.sprayedAgo = 0;
    this.goOnItsWay();
  }

  /** True once you have stayed clear of a distance for a while. */
  private settled(within: number, seconds: number): boolean {
    this.settling = this.near > within + ways.settlesBeyond ? this.settling + seconds : 0;
    return this.settling >= ways.settleSeconds;
  }

  private goOnItsWay(): void {
    this.to(0);
    this.leaving = ways.leaveSeconds;
    this.digAt = undefined;
  }

  /** Whether a cloud sprayed now would reach someone. */
  reaches(who: Point): boolean { return distance(this, who) < ways.sprayWithin; }

  /** Waddles about, stopping to dig, or sleeps beside its rock. */
  private potter(seconds: number): void {
    // Just after a fright it moves off, away from you.
    if (this.leaving > 0 && this.near < ways.stampWithin * 2) {
      const way = directionTo(this.attention, this);
      this.walk({ x: this.x + Math.sin(way) * 5, z: this.z + Math.cos(way) * 5 }, seconds);
      return;
    }
    const place = placeAt(this.around.hour);
    if (place !== this.place) this.digAt = undefined;
    this.place = place;
    const at = this.home[place];
    if (place === 'bed') {
      if (distance(this, at) > 0.5) { this.walk(at, seconds); return; }
      this.pose = 'rest';
      this.speed = 0;
      return;
    }
    if (distance(this, at) > ways.digsWithin + 2) { this.walk(at, seconds); return; }
    if (this.digLeft > 0) {
      this.digLeft -= seconds;
      this.pose = 'graze';
      this.speed = 0;
      this.look(this.heading, seconds, 3);
      return;
    }
    if (!this.digAt) {
      const way = this.random() * Math.PI * 2;
      const out = Math.sqrt(this.random()) * ways.digsWithin;
      this.digAt = { x: at.x + Math.sin(way) * out, z: at.z + Math.cos(way) * out };
    }
    this.pose = 'walk';
    this.moveTo(this.digAt, ways.grazeSpeed, seconds, 1.6);
    this.look(this.heading, seconds, 2);
    if (distance(this, this.digAt) > 0.1) return;
    this.digAt = undefined;
    this.digLeft = mix(...ways.digSeconds, this.random());
  }

  protected override coverFrom(danger: Point): Point { return this.tallGrassFrom(danger, ways.coverFrom) ?? super.coverFrom(danger); }
}
