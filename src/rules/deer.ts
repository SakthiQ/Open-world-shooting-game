import { tuning } from '../settings/tuning';
import { worseOf, type Organ, type Pose } from './body';
import { clamp, directionTo, distance, mix, radians, turn, turnTowards, type Point } from './maths';
import { canSee, keepClear, spots, thickets, type Need, type Spot } from './meadow';
import { chooseSpot, Memory, type Cause } from './memory';
import { hearingGain, scentPerBreath, sightGain, type Air, type Presence } from './senses';

export type Mood = 'calm' | 'curious' | 'alarmed' | 'fleeing';
/** Down means it cannot rise, but still needs a finishing shot. */
export type Life = 'well' | 'hurt' | 'down' | 'dead';
export type DeerSound = 'snort' | 'stamp';

export interface Surroundings { hour: number; night: boolean; wind: Air; hourSeconds: number }

/** What it wants through the day. Night visits give it a safe time to use a place it fears. */
const day: readonly { from: number; need: Need }[] = [
  { from: 0.5, need: 'water' },
  { from: 5.5, need: 'food' },
  { from: 9.5, need: 'bed' },
  { from: 15, need: 'water' },
  { from: 20, need: 'food' },
];

export const needAt = (hour: number): Need => (day.findLast((slot) => hour >= slot.from) ?? day[day.length - 1]!).need;

const { deer: body, hurt, senses } = tuning;
const eye = 1.35;

export class Deer {
  heading = 0;
  /** Where its head points. It can look around without turning its body. */
  facing = 0;
  speed = 0;
  awareness = 0;
  mood: Mood = 'calm';
  pose: Pose = 'graze';
  readonly memory = new Memory();
  need: Need = 'food';
  goal: Spot | undefined;
  /** What it gained from each sense in the last moment, for the test panel. */
  readonly feels = { sight: 0, sound: 0, scent: 0 };
  /** Where it thinks the trouble is. */
  attention: Point = { x: 0, z: 0 };
  hideLeft = 0;
  life: Life = 'well';
  /** Every arrow that hit, in order, without the finishing shot. */
  readonly hits: Organ[] = [];
  /** What it is bleeding from. */
  bleeding: Organ | undefined;
  /** What gave the hunter away most recently. */
  lastCause: Cause = 'sight';
  sounds: DeerSound[] = [];

  private breathIn = 0;
  private blame: Record<Cause, number> = { sight: 0, sound: 0, scent: 0 };
  private fleeTo: Point | undefined;
  private panic = 0;
  private checkLeft = 0;
  private checked = false;
  private gate: Point | undefined;
  private wander: Point | undefined;
  private wanderLeft = 0;
  private stampIn = 0;
  private restingFor = 0;
  private hourSeconds = 20;
  private wary = 1;
  private dieIn = Infinity;
  /** Metres until a heart or lung shot brings it down. */
  private fallsAfter = Infinity;
  private runLeft = 0;
  private sinceHurt = 0;
  private survives: boolean | undefined;

  constructor(public x: number, public z: number, private readonly random: () => number, readonly size = 1) {}

  tick(seconds: number, hunter: Presence | undefined, around: Surroundings): void {
    this.sounds = [];
    this.hourSeconds = around.hourSeconds;
    if (this.life === 'dead' || this.life === 'down') { this.speed = 0; return; }
    this.memory.tick(seconds / (around.hourSeconds * 24));
    const gained = hunter ? this.sense(seconds, hunter, around) : 0;
    if (!hunter) this.feels.sight = this.feels.sound = this.feels.scent = 0;

    if (this.life === 'hurt') { this.suffer(seconds, gained, hunter); return; }
    if (this.mood === 'fleeing') { this.flee(seconds, gained, hunter); return; }
    this.awareness = clamp(this.awareness + gained - senses.fadePerSecond * seconds, 0, 100);
    for (const c of Object.keys(this.blame) as Cause[]) this.blame[c] *= Math.exp(-seconds / 12);

    if (this.awareness >= body.fleeAt) this.startFleeing(hunter);
    else if (this.awareness >= body.alarmedAt) this.beAlarmed(seconds);
    else if (this.awareness >= body.curiousAt) this.beCurious(seconds);
    else this.beCalm(seconds, around);
  }

  private sense(seconds: number, hunter: Presence, around: Surroundings): number {
    const view = canSee(this, eye, hunter, hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye);
    const sight = sightGain(this, this.facing, hunter, around.night, view, this.wary) * seconds;
    const sound = hearingGain(this, hunter, this.wary) * seconds;
    this.breathIn -= seconds;
    let scent = 0;
    if (this.breathIn <= 0) {
      scent = scentPerBreath(this, hunter, around.wind);
      if (scent > 0) this.breathIn = senses.smell.breathSeconds;
      this.feels.scent = scent;
    }
    this.feels.sight = sight / seconds;
    this.feels.sound = sound / seconds;
    this.blame.sight += sight;
    this.blame.sound += sound;
    this.blame.scent += scent;
    const gained = sight + sound + scent;
    if (gained > 0) this.attention = { x: hunter.x, z: hunter.z };
    return gained;
  }

  private beCurious(seconds: number): void {
    if (this.mood === 'calm') this.wander = undefined;
    this.mood = 'curious';
    this.pose = 'watch';
    this.speed = 0;
    this.look(directionTo(this, this.attention), seconds, 3);
  }

  private beAlarmed(seconds: number): void {
    if (this.mood !== 'alarmed') {
      this.sounds.push('snort');
      this.stampIn = 0.8;
    }
    this.mood = 'alarmed';
    this.pose = 'stamp';
    this.speed = 0;
    const towards = directionTo(this, this.attention);
    this.heading = turnTowards(this.heading, towards, seconds * 2);
    this.look(towards, seconds, 5);
    this.stampIn -= seconds;
    if (this.stampIn <= 0) {
      this.sounds.push('stamp');
      this.stampIn = 1.8;
    }
  }

  /** Something landed close by. It does not know what. */
  startle(at: Point): void {
    if (this.life !== 'well' || this.mood === 'fleeing') return;
    this.awareness = Math.max(this.awareness, body.alarmedAt + 5);
    this.attention = { x: at.x, z: at.z };
  }

  /** An arrow hits. What happens next depends on what it went through. */
  strike(organ: Organ, from: Point): void {
    if (this.life === 'dead') return;
    if (this.life === 'down') { this.die(); return; }
    this.hits.push(organ);
    this.bleeding = this.bleeding ? worseOf(this.bleeding, organ) : organ;
    this.attention = { x: from.x, z: from.z };
    this.sinceHurt = 0;
    this.wary = hurt.wary;
    this.sounds.push('snort');

    if (organ === 'spine') {
      this.life = 'down';
      this.pose = 'down';
      this.speed = 0;
      this.awareness = 100;
      return;
    }
    if (organ === 'muscle') this.survives ??= this.random() < hurt.muscleSurvives;
    if (organ === 'muscle' && this.survives && this.life === 'well') { this.startFleeing(from); return; }

    const within = ([low, high]: readonly [number, number]): number => mix(low, high, this.random());
    const collapse = organ === 'heart' ? within(hurt.heartRun) : organ === 'lungs' ? within(hurt.lungsRun) : Infinity;
    const dies = organ === 'liver' ? hurt.liverDies : organ === 'muscle' && !this.survives ? hurt.muscleDies : Infinity;
    this.dieIn = Math.min(this.dieIn, dies);
    this.fallsAfter = Math.min(this.fallsAfter, collapse);
    this.runLeft = Math.min(collapse, hurt.firstRun);
    this.life = 'hurt';
    this.mood = 'fleeing';
    this.awareness = body.fleeAt;
    this.runFrom(from);
  }

  private die(): void {
    this.life = 'dead';
    this.pose = 'dead';
    this.speed = 0;
    this.awareness = 0;
    this.mood = 'calm';
  }

  /** Badly hurt: it runs, lies down, and runs again if it is pushed too soon. */
  private suffer(seconds: number, gained: number, hunter: Point | undefined): void {
    this.sinceHurt += seconds;
    this.dieIn -= seconds;
    if (this.dieIn <= 0 || this.fallsAfter <= 0) { this.die(); return; }

    if (this.runLeft > 0) {
      if (!this.fleeTo || distance(this, this.fleeTo) < 3) this.runFrom(this.attention);
      const before = { x: this.x, z: this.z };
      // It slows as it weakens.
      const strength = this.fallsAfter < Infinity ? clamp(this.fallsAfter / 40, 0.35, 1) : 0.8;
      this.pose = 'run';
      this.moveTo(this.fleeTo!, body.fleeSpeed * strength, seconds, 4);
      this.facing = this.heading;
      const moved = distance(before, this);
      this.runLeft -= moved;
      this.fallsAfter -= moved;
      return;
    }
    this.pose = 'rest';
    this.speed = 0;
    this.look(directionTo(this, this.attention), seconds, 1);
    this.panic = Math.max(0, this.panic + gained - senses.fadePerSecond * seconds);
    const strongEnough = this.bleeding !== 'liver' || this.sinceHurt < hurt.liverRuns;
    if (!hunter || !strongEnough) return;
    if (this.panic > 40 || distance(this, hunter) < hurt.pushedWithin) {
      this.runLeft = hurt.pushedRun;
      this.sounds.push('snort');
      this.runFrom(hunter);
    }
  }

  private startFleeing(hunter: Point | undefined): void {
    const cause = (Object.keys(this.blame) as Cause[]).sort((a, b) => this.blame[b] - this.blame[a])[0]!;
    this.lastCause = cause;
    this.memory.scare(this.blamed(), cause);
    this.checked = false;
    this.checkLeft = 0;
    this.gate = undefined;
    this.wander = undefined;
    this.mood = 'fleeing';
    this.awareness = body.fleeAt;
    this.hideLeft = body.hideHours * this.hourSeconds;
    this.sounds.push('snort');
    this.runFrom(hunter ?? this.attention);
  }

  /**
   * Which place a scare counts against. Near one of its places, it is where the
   * deer stood. Anywhere else, it is where the deer was heading.
   */
  private blamed(): Point {
    const near = spots.some((s) => distance(s, this) <= tuning.memory.placeRadius);
    return near || !this.goal ? this : this.goal;
  }

  private runFrom(danger: Point): void {
    this.panic = 0;
    const away = directionTo(danger, this);
    const score = (t: Point): number =>
      distance(t, danger) - Math.abs(turn(away, directionTo(this, t))) * 60 - (distance(t, this) < 30 ? 200 : 0);
    this.fleeTo = [...thickets].sort((a, b) => score(b) - score(a))[0];
  }

  private flee(seconds: number, gained: number, hunter: Point | undefined): void {
    this.hideLeft -= seconds;
    if (this.fleeTo && distance(this, this.fleeTo) > 2.5) {
      this.pose = 'run';
      this.moveTo(this.fleeTo, body.fleeSpeed, seconds, 4);
      this.facing = this.heading;
    } else {
      this.pose = 'hide';
      this.speed = 0;
      this.look(directionTo(this, this.attention), seconds, 3);
      // Followed into cover, it runs again. That is the same scare, not a new one.
      this.panic = Math.max(0, this.panic + gained - senses.fadePerSecond * seconds);
      if (this.panic > 40 && hunter) {
        this.hideLeft = body.hideHours * this.hourSeconds;
        this.runFrom(hunter);
      }
    }
    if (this.hideLeft > 0 || this.pose === 'run') return;
    this.mood = 'curious';
    this.awareness = body.afterHiding;
    this.blame = { sight: 0, sound: 0, scent: 0 };
  }

  private beCalm(seconds: number, around: Surroundings): void {
    this.mood = 'calm';
    const need = needAt(around.hour);
    const choice = chooseSpot(need, spots, this.memory, around.night)
      ?? chooseSpot('bed', spots, this.memory, around.night)!;
    this.need = need;
    if (choice !== this.goal) {
      this.goal = choice;
      this.checked = false;
      this.checkLeft = 0;
      this.gate = undefined;
      this.wander = undefined;
    }
    const fear = this.memory.placeAt(choice);
    const away = distance(this, choice);

    if (fear && !this.checked) {
      const gate = this.checkFrom(choice, fear.cause, around.wind);
      if (this.checkLeft <= 0) {
        if (distance(this, gate) > 2) { this.walk(gate, seconds); return; }
        this.checkLeft = body.checkSeconds;
      }
      this.checkLeft -= seconds;
      this.pose = 'check';
      this.speed = 0;
      this.look(directionTo(this, fear), seconds, 2);
      if (this.checkLeft <= 0) this.checked = true;
      return;
    }
    if (away > 9 && !this.wander) { this.walk(choice, seconds); return; }
    this.useSpot(choice, seconds);
  }

  /** Where it stops to look before entering. After a scent scare, that is downwind, to smell first. */
  private checkFrom(choice: Spot, cause: Cause, wind: Air): Point {
    const side = cause === 'scent' ? wind.direction : directionTo(choice, this);
    if (cause !== 'scent' && distance(this, choice) <= body.checkDistance + 2) return this;
    this.gate ??= {
      x: choice.x + Math.sin(side) * body.checkDistance,
      z: choice.z + Math.cos(side) * body.checkDistance,
    };
    return this.gate;
  }

  private useSpot(at: Spot, seconds: number): void {
    if (at.need === 'bed') {
      if (distance(this, at) > 1) { this.walk(at, seconds); return; }
      this.pose = 'rest';
      this.speed = 0;
      this.look(this.heading + Math.sin((this.restingFor += seconds) * 0.25) * 1.2, seconds, 0.6);
      return;
    }
    this.wanderLeft -= seconds;
    if (!this.wander || this.wanderLeft <= 0) {
      const a = this.random() * Math.PI * 2;
      const r = at.need === 'water' ? 2.4 : 2 + this.random() * 6;
      this.wander = { x: at.x + Math.sin(a) * r, z: at.z + Math.cos(a) * r };
      this.wanderLeft = 7 + this.random() * 8;
    }
    this.pose = at.need === 'water' ? 'drink' : 'graze';
    if (distance(this, this.wander) > 0.6) this.moveTo(this.wander, body.grazeSpeed, seconds, 1.2);
    else this.speed = 0;
    this.look(this.heading, seconds, 1.5);
  }

  private walk(to: Point, seconds: number): void {
    this.pose = 'walk';
    this.moveTo(to, body.walkSpeed, seconds, 1.8);
    this.look(this.heading, seconds, 2);
  }

  private moveTo(to: Point, speed: number, seconds: number, turning: number): void {
    const towards = directionTo(this, to);
    this.heading = turnTowards(this.heading, towards, turning * seconds);
    // It slows for sharp turns, so it never circles its target.
    const aligned = Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(turn(this.heading, towards)))));
    this.speed = speed * aligned;
    const step = Math.min(this.speed * seconds, distance(this, to));
    this.x += Math.sin(this.heading) * step;
    this.z += Math.cos(this.heading) * step;
    keepClear(this, 0.5, to);
  }

  /** Turns the head, as far as its neck allows. */
  private look(towards: number, seconds: number, rate: number): void {
    const reach = radians(125);
    const limited = this.heading + clamp(turn(this.heading, towards), -reach, reach);
    this.facing = turnTowards(this.facing, limited, rate * seconds);
  }
}
