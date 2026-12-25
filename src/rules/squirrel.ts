import { tuning } from '../settings/tuning';
import type { Surroundings } from './animal';
import type { Presence } from './senses';
import type { Organ } from './body';
import { Hopper } from './hopper';
import { directionTo, distance, mix, turnTowards, type Point } from './maths';
import { trunkAt, type Tree } from './meadow';
import { species } from './species';

const { squirrel: ways } = tuning;
/** How long it rests, and how long it forages. */
const spells: readonly (readonly [number, number])[] = [ways.restSeconds, ways.forageSeconds];

/** Feeds under its own tree. Scared, it runs up the trunk and scolds you, which warns everything nearby. */
export class Squirrel extends Hopper {
  /** Whether it means to be on the ground or in the tree just now. */
  foraging = true;

  /** Which side of the trunk it is on, as a direction from the middle of the tree. */
  private side = 0;
  private spellLeft: number;
  private scoldLeft = 0;
  private scoldIn = 0;
  private hiding = false;
  private falling = 0;

  constructor(readonly home: Tree, random: () => number) {
    super(species.squirrel, { x: home.x + 2, z: home.z }, random, ways);
    this.spellLeft = mix(...ways.forageSeconds, random());
  }

  private get nest(): number { return this.home.height * ways.nestHeight; }

  override tick(seconds: number, hunter: Presence | undefined, around: Surroundings): void {
    if (this.life === 'dead' && this.up > 0) {
      this.falling += tuning.bow.gravity * seconds;
      this.up = Math.max(0, this.up - this.falling * seconds);
    }
    super.tick(seconds, hunter, around);
  }

  protected beCalm(seconds: number, around: Surroundings): void {
    if (!around.night) this.spellLeft -= seconds;
    if (this.spellLeft <= 0) {
      this.foraging = !this.foraging;
      this.spellLeft = mix(...spells[Number(this.foraging)]!, this.random());
      this.distracted();
    }
    if (this.foraging && !around.night) {
      if (this.cling) this.climb(0, ways.climbSpeed * 0.6, seconds);
      else this.feed(this.home, seconds);
      return;
    }
    if (!this.cling) {
      this.pose = 'walk';
      this.reach(ways.walkSpeed, seconds);
    } else if (this.climb(this.nest, ways.climbSpeed * 0.6, seconds)) this.pose = 'rest';
  }

  protected override beCurious(seconds: number): void {
    if (this.cling) this.keepStill('curious');
    else super.beCurious(seconds);
  }

  protected override beAlarmed(seconds: number): void {
    if (this.cling) this.keepStill('alarmed');
    else super.beAlarmed(seconds);
  }

  private keepStill(mood: 'curious' | 'alarmed'): void {
    this.mood = mood;
    this.pose = 'watch';
    this.speed = 0;
  }

  protected override scared(): void {
    this.distracted();
    this.scoldLeft = ways.scoldSeconds;
    this.scoldIn = 0.6;
    this.hiding = false;
  }

  /** An arrow close by sends it out of sight. */
  override startle(at: Point): void {
    if (this.cling && this.life === 'well') this.hiding = true;
    super.startle(at);
  }

  protected override flee(seconds: number, gained: number, hunter: Point | undefined): void {
    if (!this.cling) {
      this.pose = 'run';
      this.reach(ways.fleeSpeed, seconds);
      return;
    }
    // While it can tell you are there, it stays up.
    this.hideLeft = Math.max(this.hideLeft - seconds, gained > 0 ? 12 : 0);
    if (hunter && distance(this, hunter) < ways.tooClose) this.hiding = true;
    if (!this.climb(this.hiding ? this.nest : ways.scoldHeight, ways.climbSpeed, seconds)) return;

    if (this.hiding) this.pose = 'hide';
    else {
      // Comes round the trunk to keep an eye on you.
      const towards = directionTo(this.home, this.attention);
      this.hold(turnTowards(this.side, towards, seconds * 1.5));
      this.facing = towards;
      this.cling = 'down';
      this.scoldLeft -= seconds;
      this.pose = this.scoldLeft > 0 ? 'stamp' : 'watch';
      this.scoldIn -= seconds;
      if (this.scoldLeft > 0 && this.scoldIn <= 0) {
        this.sounds.push('scold');
        this.scoldIn = ways.scoldEvery;
      }
    }
    if (this.hideLeft > 0) return;
    this.foraging = true;
    this.spellLeft = mix(...ways.forageSeconds, this.random());
    this.calmDown();
  }

  /** Runs to the foot of the tree and takes hold. */
  private reach(speed: number, seconds: number): void {
    this.moveTo(this.home, speed, seconds, 12);
    this.facing = this.heading;
    if (distance(this, this.home) > trunkAt(this.home, 0) + ways.girth + 0.08) return;
    this.cling = 'up';
    this.up = 0.03;
    this.hold(directionTo(this.home, this));
  }

  /** Climbs towards a height. True once it is there. Going to 0 steps off onto the ground. */
  private climb(to: number, speed: number, seconds: number): boolean {
    const left = to - this.up;
    if (Math.abs(left) > 0.02) {
      this.cling = left > 0 ? 'up' : 'down';
      this.pose = 'run';
      this.speed = speed;
      this.up += Math.sign(left) * Math.min(Math.abs(left), speed * seconds);
      this.hold(this.side);
      this.facing = this.side;
      return false;
    }
    this.speed = 0;
    if (to > 0) return true;
    this.letGo(ways.girth + 0.1);
    this.up = 0;
    return true;
  }

  private hold(side: number): void {
    this.side = side;
    const out = trunkAt(this.home, this.up);
    this.x = this.home.x + Math.sin(side) * out;
    this.z = this.home.z + Math.cos(side) * out;
    this.heading = side + Math.PI;
  }

  private letGo(out: number): void {
    this.cling = undefined;
    const from = trunkAt(this.home, 0) + out;
    this.x = this.home.x + Math.sin(this.side) * from;
    this.z = this.home.z + Math.cos(this.side) * from;
    this.heading = this.facing = this.side;
  }

  /** Nothing hangs on to a trunk with a wound like that. */
  override strike(organ: Organ, from: Point): void {
    super.strike(organ, from);
    if (!this.cling) return;
    if (this.life === 'well') { this.hiding = true; return; }
    this.letGo(0.4);
    this.die();
  }

  /** Wounded on the ground, it cannot climb, so it runs away from you. */
  protected override coverFrom(danger: Point): Point {
    const away = directionTo(danger, this);
    const at = { x: this.x + Math.sin(away) * 25, z: this.z + Math.cos(away) * 25 };
    const out = Math.hypot(at.x, at.z);
    const edge = tuning.meadow.size / 2 - 15;
    return out > edge ? { x: (at.x * edge) / out, z: (at.z * edge) / out } : at;
  }
}
