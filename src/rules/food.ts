import { tuning } from '../settings/tuning';
import { clamp } from './maths';
import type { Stars } from './pelt';

const { food } = tuning;

/** What one animal gave: meals cut from it, how many the shot spoiled, and how many you had no room for. */
export interface Meat { taken: number; ruined: number; left: number }
export type FoodEvent = 'hungry' | 'starving' | 'spoiled' | 'ready' | 'burnt' | 'ate';

/** Meals on one animal, and how many are still good after the shot. Even a bad shot leaves one. */
export function cut(meals: number, size: number, stars: Stars): { good: number; ruined: number } {
  const whole = Math.max(1, Math.round(meals * size));
  const good = Math.max(1, Math.round(whole * food.quality[stars]!));
  return { good, ruined: whole - good };
}

/** How hungry you are, the meat you carry, and what hangs over the fire. All times are game hours. */
export class Food {
  /** 100 is full, 0 is empty. */
  fed: number = food.start;
  /** When each meal you carry goes bad, soonest first. */
  raw: number[] = [];
  cooked: number[] = [];
  /** Meat over the fire: how many meals, and since when. */
  fire: { meals: number; since: number; ready: boolean } | undefined;
  /** 0 to 1 while eating one meal. */
  eating = 0;

  get carried(): number { return this.raw.length + this.cooked.length; }
  /** How many more meals you could carry. What hangs over the fire keeps its place. */
  get room(): number { return Math.max(0, food.carries - this.carried - (this.fire?.meals ?? 0)); }
  /** 0 until you are hungry, then up to 1 when there is nothing left. */
  get hunger(): number { return clamp(1 - this.fed / food.hungryBelow, 0, 1); }
  /** How much more the aim wanders, and how much louder your steps are. */
  get shake(): number { return 1 + this.hunger * (food.shake - 1); }
  get stumble(): number { return 1 + this.hunger * (food.stumble - 1); }
  /** You cannot eat a meal while you are nearly full. */
  get canEat(): boolean { return this.cooked.length > 0 && this.fed <= food.full - food.leastAppetite; }

  /** Cuts up an animal. Meat goes bad a fixed time after the animal died, not after you found it. */
  add(meals: number, size: number, stars: Stars, diedAt: number, now: number): Meat {
    const { good, ruined } = cut(meals, size, stars);
    if (diedAt + food.rawHours <= now) return { taken: 0, ruined: good + ruined, left: 0 };
    const taken = Math.min(good, this.room);
    for (let i = 0; i < taken; i++) this.raw.push(diedAt + food.rawHours);
    this.raw.sort((a, b) => a - b);
    return { taken, ruined, left: good - taken };
  }

  /** What there is to do at the fire right now. */
  get job(): 'hang' | 'wait' | 'take' | undefined {
    if (this.fire) return this.fire.ready ? 'take' : 'wait';
    return this.raw.length > 0 ? 'hang' : undefined;
  }

  /** Hangs up as much as fits, or takes it down when it is done. */
  tend(now: number): 'hung' | 'cooked' | undefined {
    if (this.job === 'hang') {
      const meals = this.raw.splice(0, food.fireHolds).length;
      this.fire = { meals, since: now, ready: false };
      return 'hung';
    }
    if (this.job !== 'take') return undefined;
    this.takeDown(now);
    return 'cooked';
  }

  private takeDown(now: number): void {
    for (let i = 0; i < (this.fire?.meals ?? 0); i++) this.cooked.push(now + food.cookedHours);
    this.cooked.sort((a, b) => a - b);
    this.fire = undefined;
  }

  /** How far the meat over the fire has cooked, from 0 to 1. */
  doneness(now: number): number { return this.fire ? clamp((now - this.fire.since) / food.cookHours, 0, 1) : 0; }

  /** Passes a little time awake, and says what changed. */
  tick(seconds: number, hours: number, now: number, eat: boolean): FoodEvent[] {
    const events: FoodEvent[] = [];
    const before = this.fed;
    this.fed = Math.max(0, before - hours * food.awakePerHour);
    if (before >= food.hungryBelow && this.fed < food.hungryBelow) events.push('hungry');
    if (before > 0 && this.fed === 0) events.push('starving');
    if (this.discard(now)) events.push('spoiled');
    if (this.fire) {
      const cooking = now - this.fire.since;
      if (cooking >= food.burnHours) { this.fire = undefined; events.push('burnt'); }
      else if (!this.fire.ready && cooking >= food.cookHours) { this.fire.ready = true; events.push('ready'); }
    }
    if (!eat || !this.canEat) { this.eating = Math.max(0, this.eating - seconds); return events; }
    this.eating += seconds / food.eatSeconds;
    if (this.eating < 1) return events;
    this.eating = 0;
    // The oldest goes first, so less is wasted.
    this.cooked.shift();
    this.fed = Math.min(food.full, this.fed + food.meal);
    events.push('ate');
    return events;
  }

  private discard(now: number): boolean {
    const had = this.carried;
    this.raw = this.raw.filter((until) => until > now);
    this.cooked = this.cooked.filter((until) => until > now);
    return this.carried < had;
  }

  /**
   * Sleeps until `now`. You use less while you rest, and nobody goes to bed with meat still on the fire.
   * You never wake with less than `least`.
   */
  night(hours: number, now: number, least = 0): void {
    if (this.fire) this.takeDown(now - hours);
    this.discard(now);
    this.fed = Math.max(least, this.fed - hours * food.asleepPerHour);
    this.eating = 0;
  }

  /** Beaten: all the meat is gone. Says how many meals that was. */
  lose(): number {
    const lost = this.carried + (this.fire?.meals ?? 0);
    this.raw = [];
    this.cooked = [];
    this.fire = undefined;
    return lost;
  }
}
