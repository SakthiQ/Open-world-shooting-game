import { tuning } from '../settings/tuning';
import { worseOf, type Organ, type Pose } from './body';
import { clamp, directionTo, distance, mix, radians, turn, turnTowards, type Point } from './maths';
import { roundLogs } from './forest';
import { canSee, isInside, isTallGrass, keepClear, thickets } from './meadow';
import type { Cause, Memory } from './memory';
import { hearingGain, scentPerBreath, sightGain, type Air, type Presence } from './senses';
import type { Species } from './species';

export type Mood = 'calm' | 'curious' | 'alarmed' | 'defending' | 'fleeing';
/** Down means it cannot rise, but still needs a finishing shot. */
export type Life = 'well' | 'hurt' | 'down' | 'dead';
export type AnimalSound = 'snort' | 'stamp' | 'thump' | 'scold' | 'spray' | 'swat' | 'roar' | 'swing' | 'swipe';

export interface Surroundings { hour: number; night: boolean; wind: Air; hourSeconds: number }

const { hurt, senses } = tuning;

/**
 * What every animal shares: senses, moods, fleeing, wounds and death.
 * Each kind of animal adds what it does when nothing is wrong.
 */
export abstract class Animal {
  heading = 0;
  /** Where its head points. It can look around without turning its body. */
  facing = 0;
  speed = 0;
  awareness = 0;
  mood: Mood = 'calm';
  pose: Pose = 'graze';
  /** Only some animals remember the hunter. */
  readonly memory?: Memory;
  /** What it gained from each sense in the last moment, for the test panel. */
  readonly feels = { sight: 0, sound: 0, scent: 0 };
  /** Where it thinks the trouble is. */
  attention: Point = { x: 0, z: 0 };
  hideLeft = 0;
  life: Life = 'well';
  /** Arrows pass it by. Only for the very young. */
  readonly spared: boolean = false;
  /** Metres above the ground, for animals that climb. */
  up = 0;
  /** Which way its nose points while it holds on to a trunk. */
  cling: 'up' | 'down' | undefined;
  /** Every arrow that hit, in order, without the finishing shot. */
  readonly hits: Organ[] = [];
  /** What it is bleeding from. */
  bleeding: Organ | undefined;
  /** What gave the hunter away most recently. */
  lastCause: Cause = 'sight';
  sounds: AnimalSound[] = [];
  /** Which home in the meadow is its own. When it is gone, another animal takes it. */
  homeNumber = 0;
  /** Where it hides from trouble. */
  covers: readonly Point[] = thickets;
  /** The hunt for this one animal, kept by the world. */
  hunt: { sinceHit?: number; lost: boolean; diedAt?: number; taken: boolean; /** The strongest weapon that hit it, and whether that was the rifle. */ power?: number; shot?: boolean } = { lost: false, taken: false };

  private readonly ways: Species['ways'];
  private breathIn = 0;
  private blame: Record<Cause, number> = { sight: 0, sound: 0, scent: 0 };
  private fleeTo: Point | undefined;
  protected panic = 0;
  private stampIn = 0;
  private hourSeconds = 20;
  private wary = 1;
  private dieIn = Infinity;
  /** Metres until a heart or lung shot brings it down. */
  private fallsAfter = Infinity;
  protected runLeft = 0;
  private sinceHurt = 0;
  private survives: boolean | undefined;

  constructor(
    readonly species: Species, public x: number, public z: number,
    /** Its own luck. Giving each animal its own keeps the others the same when one is added. */
    readonly random: () => number, readonly size = 1,
  ) { this.ways = species.ways; }

  /** Animals that fight do it here. True while they are at it. */
  protected defends(_seconds: number, _hunter: Presence): boolean { return false; }

  /** What it does while nothing worries it. */
  protected abstract beCalm(seconds: number, around: Surroundings): void;

  tick(seconds: number, hunter: Presence | undefined, around: Surroundings): void {
    this.sounds = [];
    this.hourSeconds = around.hourSeconds;
    if (this.life === 'dead' || this.life === 'down') { this.speed = 0; return; }
    this.memory?.tick(seconds / (around.hourSeconds * 24));
    const gained = hunter ? this.sense(seconds, hunter, around) : 0;
    if (!hunter) this.feels.sight = this.feels.sound = this.feels.scent = 0;

    if (hunter && this.defends(seconds, hunter)) return;
    if (this.life === 'hurt') { this.suffer(seconds, gained, hunter); return; }
    if (this.mood === 'fleeing') { this.flee(seconds, gained, hunter); return; }
    this.awareness = clamp(this.awareness + gained - senses.fadePerSecond * seconds, 0, 100);
    for (const c of Object.keys(this.blame) as Cause[]) this.blame[c] *= Math.exp(-seconds / 12);

    if (this.awareness >= this.ways.fleeAt) this.startFleeing(hunter);
    else if (this.awareness >= this.ways.alarmedAt) this.beAlarmed(seconds);
    else if (this.awareness >= this.ways.curiousAt) this.beCurious(seconds);
    else { this.mood = 'calm'; this.beCalm(seconds, around); }
  }

  private sense(seconds: number, hunter: Presence, around: Surroundings): number {
    const { notices } = this.ways;
    // Following a line of sight is slow, so it only looks when there could be something to see.
    const could = sightGain(this, this.facing, hunter, around.night, true, this.wary * notices.sight);
    const view = could > 0 && canSee(this, this.ways.eye + this.up, hunter, hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye);
    const sight = (view ? could : 0) * seconds;
    const sound = hearingGain(this, hunter, this.wary * notices.sound) * seconds;
    this.breathIn -= seconds;
    let scent = 0;
    if (this.breathIn <= 0) {
      scent = scentPerBreath(this, hunter, around.wind, notices.scent);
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

  protected beCurious(seconds: number): void {
    if (this.mood === 'calm') this.distracted();
    this.mood = 'curious';
    this.pose = 'watch';
    this.speed = 0;
    this.look(directionTo(this, this.attention), seconds, 3);
  }

  protected beAlarmed(seconds: number): void {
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
    this.awareness = Math.max(this.awareness, this.ways.alarmedAt + 5);
    this.attention = { x: at.x, z: at.z };
  }

  /** A gunshot. Close by, everything runs. Further off, it only looks up. */
  hearShot(at: Point, gain: number): void {
    if (this.life === 'dead' || this.life === 'down') return;
    this.attention = { x: at.x, z: at.z };
    this.panic += gain;
    if (this.life === 'hurt' || this.mood === 'fleeing') return;
    this.blame.sound += gain;
    this.awareness = Math.min(100, this.awareness + gain);
  }

  /** Another animal's warning makes it look up. True if it had not noticed anything until now. */
  warn(at: Point): boolean {
    if (this.life !== 'well' || this.mood === 'fleeing' || this.awareness >= this.ways.curiousAt + 8) return false;
    const fresh = this.awareness < this.ways.curiousAt;
    this.awareness = this.ways.curiousAt + 8;
    this.attention = { x: at.x, z: at.z };
    return fresh;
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
    const { frail } = this.ways;
    if (organ === 'muscle') this.survives ??= this.random() < frail.survives;
    if (organ === 'muscle' && this.survives && this.life === 'well') { this.startFleeing(from); return; }

    const within = ([low, high]: readonly [number, number]): number => mix(low, high, this.random()) * frail.run;
    const collapse = organ === 'heart' ? within(hurt.heartRun) : organ === 'lungs' ? within(hurt.lungsRun) : Infinity;
    const dies = (organ === 'liver' ? hurt.liverDies : organ === 'muscle' && !this.survives ? hurt.muscleDies : Infinity) * frail.time;
    this.dieIn = Math.min(this.dieIn, dies);
    this.fallsAfter = Math.min(this.fallsAfter, collapse);
    this.runLeft = Math.min(collapse, hurt.firstRun * frail.run);
    this.life = 'hurt';
    this.mood = 'fleeing';
    this.awareness = this.ways.fleeAt;
    this.runFrom(from);
  }

  /** A night's rest mends a wound it was going to survive. It does not mend what it remembers. */
  heal(): void {
    this.hits.length = 0;
    this.bleeding = undefined;
    this.survives = undefined;
    this.wary = 1;
    this.hunt = { lost: false, taken: false };
  }

  protected die(): void {
    this.life = 'dead';
    this.pose = 'dead';
    this.speed = 0;
    this.awareness = 0;
    this.mood = 'calm';
  }

  /** Its wounds take their toll. True if they kill it. */
  protected weaken(seconds: number, moved = 0): boolean {
    this.sinceHurt += seconds;
    this.dieIn -= seconds;
    this.fallsAfter -= moved;
    if (this.dieIn > 0 && this.fallsAfter > 0) return false;
    this.die();
    return true;
  }

  /** Badly hurt: it runs, lies down, and runs again if it is pushed too soon. */
  private suffer(seconds: number, gained: number, hunter: Point | undefined): void {
    if (this.weaken(seconds)) return;

    if (this.runLeft > 0) {
      if (!this.fleeTo || distance(this, this.fleeTo) < 3) this.runFrom(this.attention);
      const before = { x: this.x, z: this.z };
      // It slows as it weakens.
      const strength = this.fallsAfter < Infinity ? clamp(this.fallsAfter / (40 * this.ways.frail.run), 0.35, 1) : 0.8;
      this.pose = 'run';
      this.bolt(this.fleeTo!, this.ways.fleeSpeed * strength, seconds);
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
    const strongEnough = this.bleeding !== 'liver' || this.sinceHurt < hurt.liverRuns * this.ways.frail.time;
    if (!hunter || !strongEnough) return;
    if (this.panic > 40 || distance(this, hunter) < hurt.pushedWithin * this.ways.frail.run) {
      this.runLeft = hurt.pushedRun * this.ways.frail.run;
      this.sounds.push('snort');
      this.runFrom(hunter);
    }
  }

  protected startFleeing(hunter: Point | undefined): void {
    this.lastCause = (Object.keys(this.blame) as Cause[]).sort((a, b) => this.blame[b] - this.blame[a])[0]!;
    this.scared(this.lastCause);
    this.mood = 'fleeing';
    this.awareness = this.ways.fleeAt;
    this.hideLeft = this.ways.hideHours * this.hourSeconds;
    this.sounds.push('snort');
    this.runFrom(hunter ?? this.attention);
  }

  /** Something broke into whatever it was calmly doing. */
  protected distracted(): void {}

  /** It is about to flee. Animals that remember do it here. */
  protected scared(_cause: Cause): void {}

  /** Runs for cover, straight unless it knows better. */
  protected bolt(to: Point, speed: number, seconds: number): void { this.moveTo(to, speed, seconds, 4); }

  protected runFrom(danger: Point): void {
    this.panic = 0;
    this.fleeTo = this.coverFrom(danger);
  }

  /** Where it runs to: the clump of trees that takes it furthest from trouble. */
  protected coverFrom(danger: Point): Point {
    const away = directionTo(danger, this);
    const score = (t: Point): number =>
      distance(t, danger) - Math.abs(turn(away, directionTo(this, t))) * 60 - (distance(t, this) < 30 ? 200 : 0);
    return [...this.covers].sort((a, b) => score(b) - score(a))[0]!;
  }

  /** The best tall grass between two distances, on the far side from trouble. */
  protected tallGrassFrom(danger: Point, [near, far]: readonly [number, number]): Point | undefined {
    const away = directionTo(danger, this);
    let best: Point | undefined;
    let most = -Infinity;
    for (let r = near; r <= far; r += 5) {
      for (let a = 0; a < 24; a++) {
        const way = (a / 24) * Math.PI * 2;
        const at = { x: this.x + Math.sin(way) * r, z: this.z + Math.cos(way) * r };
        if (!isInside(at, 15) || !isTallGrass(at.x, at.z)) continue;
        const score = distance(at, danger) - Math.abs(turn(away, way)) * 12 - r * 0.4;
        if (score > most) { most = score; best = at; }
      }
    }
    return best;
  }

  protected flee(seconds: number, gained: number, hunter: Point | undefined): void {
    this.hideLeft -= seconds;
    if (this.fleeTo && distance(this, this.fleeTo) > 2.5) {
      this.pose = 'run';
      this.bolt(this.fleeTo, this.ways.fleeSpeed, seconds);
      this.facing = this.heading;
    } else {
      this.pose = 'hide';
      this.speed = 0;
      this.look(directionTo(this, this.attention), seconds, 3);
      // Followed into cover, it runs again. That is the same scare, not a new one.
      this.panic = Math.max(0, this.panic + gained - senses.fadePerSecond * seconds);
      if (this.panic > 40 && hunter) {
        this.hideLeft = this.ways.hideHours * this.hourSeconds;
        this.runFrom(hunter);
      }
    }
    if (this.hideLeft > 0 || this.pose === 'run') return;
    this.calmDown();
  }

  /** It has hidden long enough, but it is still on its guard. */
  protected calmDown(): void {
    this.mood = 'curious';
    this.awareness = this.ways.afterHiding;
    this.blame = { sight: 0, sound: 0, scent: 0 };
  }

  protected walk(to: Point, seconds: number): void {
    this.pose = 'walk';
    this.moveTo(to, this.ways.walkSpeed, seconds, 1.8);
    this.look(this.heading, seconds, 2);
  }

  protected moveTo(target: Point, speed: number, seconds: number, turning: number): void {
    const to = roundLogs(this, target, this.ways.girth);
    const towards = directionTo(this, to);
    this.heading = turnTowards(this.heading, towards, turning * seconds);
    // It slows for sharp turns, so it never circles its target.
    const aligned = Math.max(0.12, Math.cos(Math.min(Math.PI / 2, Math.abs(turn(this.heading, towards)))));
    this.speed = speed * aligned;
    const step = Math.min(this.speed * seconds, distance(this, to));
    this.x += Math.sin(this.heading) * step;
    this.z += Math.cos(this.heading) * step;
    keepClear(this, this.ways.girth, to);
  }

  /** Turns the head, as far as its neck allows. */
  protected look(towards: number, seconds: number, rate: number): void {
    const reach = radians(125);
    const limited = this.heading + clamp(turn(this.heading, towards), -reach, reach);
    this.facing = turnTowards(this.facing, limited, rate * seconds);
  }
}
