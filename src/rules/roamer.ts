import { tuning } from '../settings/tuning';
import { Animal, type Surroundings } from './animal';
import { directionTo, distance, type Point } from './maths';
import type { Need, Spot } from './meadow';
import { chooseSpot, Memory, type Cause } from './memory';
import type { Air } from './senses';
import type { Species, Ways } from './species';

/** What it wants from each hour onwards. */
export type Day = readonly { from: number; need: Need }[];
export const needAt = (hour: number, day: Day): Need => (day.findLast((slot) => hour >= slot.from) ?? day[day.length - 1]!).need;

export interface Routine { day: Day; spots: readonly Spot[]; ways: Ways & { checkDistance: number; checkSeconds: number } }

/** For the ones that never remember being scared. */
const fearless = new Memory();

/** A large animal that goes between places to feed, drink and sleep, and learns which ones to fear. */
export abstract class Roamer extends Animal {
  need: Need = 'food';
  goal: Spot | undefined;

  private checkLeft = 0;
  private checked = false;
  private gate: Point | undefined;
  private wander: Point | undefined;
  private wanderLeft = 0;
  private restingFor = 0;

  constructor(species: Species, at: Point, random: () => number, size: number, private readonly routine: Routine) {
    super(species, at.x, at.z, random, size);
  }

  get places(): readonly Spot[] { return this.routine.spots; }

  protected override distracted(): void { this.wander = undefined; }

  protected override scared(cause: Cause): void {
    this.memory?.scare(this.blamed(), cause);
    this.checked = false;
    this.checkLeft = 0;
    this.gate = undefined;
    this.wander = undefined;
  }

  /**
   * Which place a scare counts against. Near one of its places, it is where it
   * stood. Anywhere else, it is where it was heading.
   */
  private blamed(): Point {
    const near = this.routine.spots.some((s) => distance(s, this) <= tuning.memory.placeRadius);
    return near || !this.goal ? this : this.goal;
  }

  protected beCalm(seconds: number, around: Surroundings): void {
    const { spots, day } = this.routine;
    const fears = this.memory ?? fearless;
    const need = needAt(around.hour, day);
    const choice = chooseSpot(need, spots, fears, around.night)
      ?? chooseSpot('bed', spots, fears, around.night)!;
    this.need = need;
    if (choice !== this.goal) {
      this.goal = choice;
      this.checked = false;
      this.checkLeft = 0;
      this.gate = undefined;
      this.wander = undefined;
    }
    const fear = fears.placeAt(choice);
    const away = distance(this, choice);

    if (fear && !this.checked) {
      const gate = this.checkFrom(choice, fear.cause, around.wind);
      if (this.checkLeft <= 0) {
        if (distance(this, gate) > 2) { this.walk(gate, seconds); return; }
        this.checkLeft = this.routine.ways.checkSeconds;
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
    if (cause !== 'scent' && distance(this, choice) <= this.routine.ways.checkDistance + 2) return this;
    this.gate ??= {
      x: choice.x + Math.sin(side) * this.routine.ways.checkDistance,
      z: choice.z + Math.cos(side) * this.routine.ways.checkDistance,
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
    if (distance(this, this.wander) > 0.6) this.moveTo(this.wander, this.routine.ways.grazeSpeed, seconds, 1.2);
    else this.speed = 0;
    this.look(this.heading, seconds, 1.5);
  }
}
