import { tuning } from '../settings/tuning';
import { Animal, type Surroundings } from './animal';
import { directionTo, distance, type Point } from './maths';
import { spots, type Need, type Spot } from './meadow';
import { chooseSpot, Memory, type Cause } from './memory';
import type { Air } from './senses';
import { species } from './species';

export type { Surroundings };

/** What it wants through the day. Night visits give it a safe time to use a place it fears. */
const day: readonly { from: number; need: Need }[] = [
  { from: 0.5, need: 'water' },
  { from: 5.5, need: 'food' },
  { from: 9.5, need: 'bed' },
  { from: 15, need: 'water' },
  { from: 20, need: 'food' },
];

export const needAt = (hour: number): Need => (day.findLast((slot) => hour >= slot.from) ?? day[day.length - 1]!).need;

const { deer: ways } = tuning;

/** What only the deer does: its daily routine, and how scares change it. */
export class Deer extends Animal {
  override readonly memory = new Memory();
  need: Need = 'food';
  goal: Spot | undefined;

  private checkLeft = 0;
  private checked = false;
  private gate: Point | undefined;
  private wander: Point | undefined;
  private wanderLeft = 0;
  private restingFor = 0;

  constructor(x: number, z: number, random: () => number, size = 1) { super(species.deer, x, z, random, size); }

  protected override distracted(): void { this.wander = undefined; }

  protected override scared(cause: Cause): void {
    this.memory.scare(this.blamed(), cause);
    this.checked = false;
    this.checkLeft = 0;
    this.gate = undefined;
    this.wander = undefined;
  }

  /**
   * Which place a scare counts against. Near one of its places, it is where the
   * deer stood. Anywhere else, it is where the deer was heading.
   */
  private blamed(): Point {
    const near = spots.some((s) => distance(s, this) <= tuning.memory.placeRadius);
    return near || !this.goal ? this : this.goal;
  }

  protected beCalm(seconds: number, around: Surroundings): void {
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
        this.checkLeft = ways.checkSeconds;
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
    if (cause !== 'scent' && distance(this, choice) <= ways.checkDistance + 2) return this;
    this.gate ??= {
      x: choice.x + Math.sin(side) * ways.checkDistance,
      z: choice.z + Math.cos(side) * ways.checkDistance,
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
    if (distance(this, this.wander) > 0.6) this.moveTo(this.wander, ways.grazeSpeed, seconds, 1.2);
    else this.speed = 0;
    this.look(this.heading, seconds, 1.5);
  }
}
