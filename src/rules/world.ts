import { tuning } from '../settings/tuning';
import type { Animal, AnimalSound } from './animal';
import { pierce, type Organ, type Vec } from './body';
import { Bow, fly, hasLanded, sightLift, surfaceAt, type Arrow, type Surface } from './bow';
import { Clock, type Mode } from './clock';
import { Deer } from './deer';
import { Focus } from './focus';
import { Food, type FoodEvent, type Meat } from './food';
import { Hunter, type Steps } from './hunter';
import { distance, randomFrom } from './maths';
import { camp, groundAt, spots } from './meadow';
import { Pack } from './pack';
import { freshness, price, rate, type Stars, type Worth } from './pelt';
import { cubHome, homes, motherHome, moveIn } from './residents';
import { Quiet } from './quiet';
import { Rifle, rifleLift } from './rifle';
import { Signs } from './signs';
import { Skunk } from './skunk';
import { Story, type Page } from './story';
import { Weather } from './weather';
import { Wind } from './wind';

const step = 1 / 60;
const arrowStep = 1 / 480;
/** Short enough that a bullet never skips through a tree. */
const bulletStep = 1 / 3200;
/** While time is skipped, small animals take this many steps in one. Nobody is there to see, and it keeps nights short. */
const asleepEvery = 3;

export type Weapon = 'bow' | 'rifle';
export type Ware = 'rifle' | 'cartridges';

/** What the player is doing with their hands and eyes. */
export interface Actions {
  pull: boolean;
  lower: boolean;
  focus: boolean;
  use: boolean;
  bandage: boolean;
  /** Looking through the scope. */
  aim?: boolean;
  load?: boolean;
  eat?: boolean;
  breathe?: boolean;
  /** Which weapon they reached for just now. */
  weapon?: Weapon | undefined;
  /** Where they look, including any unsteadiness. */
  yaw: number;
  pitch: number;
}
export const idle: Actions = { pull: false, lower: false, focus: false, use: false, bandage: false, yaw: 0, pitch: 0 };

export type Event = 'loose' | 'hit' | 'landed' | 'pickedUp' | 'fell' | 'lost' | 'harvested' | 'warned' | 'sprayed' | 'sprayMissed' | 'bone' | 'swiped' | 'dodged' | 'bandaged' | 'collapsed' | 'slept' | 'cracked' | 'fired' | 'empty' | 'loaded' | 'swapped' | 'read' | 'hung' | 'cooked' | 'held' | 'gasped' | FoodEvent;
/** Where a shot ended, and what it hit. */
export interface Impact extends Vec { on: Surface; bullet: boolean }
/** Something worth a sound or a message, and the animal or place it happened to. */
export interface Happening { what: Event; to?: Animal; at?: Impact }

export interface Harvest extends Worth { animal: string; hits: readonly Organ[]; why: string; pays: number; minutes: number; meat: Meat }

const { start } = camp;

/** Everything that happens in the meadow, with no graphics. */
export class World {
  readonly clock: Clock;
  readonly wind: Wind;
  readonly weather: Weather;
  readonly quiet = new Quiet();
  readonly hunter = new Hunter(start.x, start.z);
  /** Everything alive or dead in the meadow. */
  readonly animals: Animal[] = [];
  readonly signs = new Signs();
  readonly focus = new Focus();
  readonly bow = new Bow();
  readonly rifle = new Rifle();
  weapon: Weapon = 'bow';
  readonly food = new Food();
  readonly story = new Story();
  /** The page being read, until the card is closed. */
  reading: Page | undefined;
  readonly arrows: Arrow[] = [];
  /** What happened during the last tick. */
  happenings: Happening[] = [];
  /** Every sound an animal made during the last tick. */
  calls: { from: Animal; sound: AnimalSound }[] = [];
  harvest: Harvest | undefined;
  /** 0 to 1 while harvesting. */
  harvesting = 0;
  /** 0 to 1 while settling down to sleep. */
  settling = 0;
  /** What last night's sleep sold. */
  sold = { pelts: 0, worth: 0 };
  /** True from the moment your health runs out until you wake. Nothing moves meanwhile. */
  beaten = false;
  /** How many nights you have slept through. */
  nights = 0;
  /** The key is still down from the last job at the fire. */
  private tended = false;
  private owed = 0;
  private readonly random: () => number;

  constructor(
    readonly seed = 1, readonly mode: Mode = 'stalk', readonly pack = new Pack(),
    /** False when a save is about to be put back, which has its own past. */
    lived = true,
  ) {
    this.random = randomFrom(seed);
    this.wind = new Wind(1 + this.random() * 40);
    this.weather = new Weather(seed, mode === 'hunt');
    if (mode === 'hunt') {
      // Everything but the deer has its own luck, so adding one never changes the others.
      for (const home of homes) this.animals.push(moveIn(home, home === 0 ? this.random : this.luckFor(home), this.animals));
    } else {
      const { x, z } = spots.find((s) => s.need === 'food')!;
      this.animals.push(new Deer(x, z, this.random));
    }
    this.clock = new Clock(mode, mode === 'hunt' ? tuning.clock.startHour - 24 : undefined);
    // The animals have already lived a day here, so there are tracks to find.
    if (mode === 'hunt' && lived) this.skip(24);
  }

  /** The deer is in every mode, and the stalk test is about it alone. */
  get deer(): Deer { return this.animals.find((a) => a instanceof Deer)!; }

  /** New luck each night, so whoever moves in is never a copy of the one before. */
  private luckFor(home: number): () => number { return randomFrom(this.seed * 7919 + home + this.nights * 1000); }

  /** Advances by real time, in small equal steps so speed never changes the outcome. */
  tick(seconds: number, steps: Steps, actions: Actions = idle): void {
    this.happenings = [];
    this.calls = [];
    this.owed += Math.min(seconds, 0.25);
    while (this.owed >= step && !this.beaten && !this.happenings.some((h) => h.what === 'slept' || h.what === 'read')) {
      this.owed -= step;
      this.hunter.tick(step, steps, this.weather.rain, this.food.stumble);
      if (this.hunter.cracked) this.happenings.push({ what: 'cracked' });
      this.advance(step, true);
      this.quiet.tick(step, this.hunter, this.animals, this.weather.rain);
      if (this.mode === 'hunt') this.hunt(step, actions);
    }
  }

  /** How far the aim wanders right now, in radians. Hunger makes it worse. */
  unsteady(aim: boolean): number {
    const { moving, crouched } = this.hunter;
    return this.food.shake * this.hunter.breath.sway * (this.weapon === 'rifle' ? this.rifle.unsteady(moving, crouched, aim) : this.bow.unsteady(moving, crouched));
  }

  /** Sells today's pelts and sleeps until dawn. The same meadow carries on, and so does what it remembers. */
  sleep(): { pelts: number; worth: number } {
    const sold = { pelts: this.pack.carried.length, worth: this.pack.carriedWorth };
    this.pack.bringBack();
    this.story.slept(sold.pelts);
    this.untilMorning();
    return sold;
  }

  /**
   * After losing all your health, you wake in a safe place the next morning.
   * The day, today's pelts and all your meat are gone. The valley, and what it remembers, is not.
   */
  wake(): { pelts: number; worth: number; meals: number } {
    const lost = this.pack.lose();
    this.story.lostPelts();
    const meals = this.food.lose();
    // You never wake too hungry to hunt.
    this.untilMorning(tuning.food.wakeWith);
    return { ...lost, meals };
  }

  /** Buys from the trader who stops by camp each morning. False if you cannot. */
  buy(ware: Ware): boolean {
    const { prices } = tuning;
    if (ware === 'rifle') {
      if (this.rifle.owned || !this.pack.spend(prices.rifle)) return false;
      this.rifle.buy();
      return true;
    }
    if (!this.rifle.owned || !this.pack.spend(prices.cartridges)) return false;
    this.rifle.spare += prices.cartridgesEach;
    return true;
  }

  /** Close enough to the fire to cook, and nearer to it than to the shelter. */
  get atFire(): boolean {
    const away = distance(this.hunter, camp.fire);
    return this.mode === 'hunt' && away < tuning.food.cookWithin && away < distance(this.hunter, camp.shelter);
  }

  /** What needs doing at the fire, if you are beside it. */
  get fireJob(): Food['job'] { return this.atFire ? this.food.job : undefined; }

  /** Beside the shelter, with nothing angry nearby. Meat comes first if you are at the fire. */
  get canSleep(): boolean {
    return this.mode === 'hunt' && !this.fireJob && distance(this.hunter, camp.shelter) < tuning.camp.sleepWithin
      && !this.animals.some((a) => a.mood === 'defending' && distance(a, this.hunter) < tuning.camp.safeBeyond);
  }

  private untilMorning(leastFed = 0): void {
    const { hunter, bow } = this;
    this.beaten = false;
    this.owed = this.harvesting = this.settling = 0;
    this.happenings = [];
    this.calls = [];
    this.arrows.length = 0;
    this.nights++;
    this.renew();
    const hours = ((tuning.clock.startHour - this.clock.hour + 24) % 24) || 24;
    this.skip(hours);
    this.food.night(hours, this.clock.total, leastFed);
    hunter.x = start.x;
    hunter.z = start.z;
    hunter.sprayed = 0;
    hunter.health.rest();
    bow.arrows = Math.max(bow.arrows, tuning.bow.arrows);
  }

  /** Overnight, small wounds mend, and another animal moves in wherever one died or was dying. */
  private renew(): void {
    const before = new Map(this.animals.map((a) => [a.homeNumber, a]));
    this.animals.length = 0;
    for (const home of homes) {
      const was = before.get(home);
      // A cub belongs to its own mother, so they leave together.
      const orphan = home === cubHome && before.get(motherHome) !== this.animals.find((a) => a.homeNumber === motherHome);
      if (was?.life === 'well' && !orphan) { was.heal(); this.animals.push(was); continue; }
      if (was) this.signs.forget(was);
      this.animals.push(moveIn(home, this.luckFor(home), this.animals));
    }
  }

  /** Jumps ahead for testing. The animals cannot notice the hunter while time is skipped. */
  skip(hours: number): void {
    const until = this.clock.total + hours;
    for (let i = 1; this.clock.total < until; i++) this.advance(this.mode === 'hunt' ? 1 / 10 : 1 / 20, false, i % asleepEvery === 0);
  }

  private advance(seconds: number, noticed: boolean, everyone = true): void {
    this.clock.tick(seconds);
    this.wind.tick(seconds);
    this.weather.tick(this.clock.total);
    this.wind.rain = this.weather.rain;
    if (this.weather.rain > 0) this.signs.wash((seconds / this.clock.hourSeconds) * this.weather.rain);
    const around = { hour: this.clock.hour, night: this.clock.isNight, wind: this.wind, hourSeconds: this.clock.hourSeconds };
    for (const animal of this.animals) {
      const { life } = animal;
      const small = !noticed && animal.species.sizeClass <= 1;
      if (small && !everyone) continue;
      const passed = small ? seconds * asleepEvery : seconds;
      animal.tick(passed, noticed ? this.hunter : undefined, around);
      if (this.mode === 'hunt') this.signs.tick(passed / this.clock.hourSeconds, this.clock.total, animal, animal.random);
      if (life !== 'dead' && animal.life === 'dead') this.onDeath(animal);
      for (const sound of animal.sounds) {
        if (noticed) this.calls.push({ from: animal, sound });
        if (sound === 'scold') this.warnOthers(animal);
        if (sound === 'spray' && animal instanceof Skunk) this.spray(animal);
        if (sound === 'swipe') this.swiped(animal);
        if (sound === 'swing') this.happenings.push({ what: 'dodged', to: animal });
      }
    }
  }

  private swiped(by: Animal): void {
    const { health } = this.hunter;
    health.hurt(tuning.bear.swipeDamage);
    this.happenings.push({ what: 'swiped', to: by });
    if (!health.gone) return;
    this.beaten = true;
    this.happenings.push({ what: 'collapsed', to: by });
  }

  private spray(from: Skunk): void {
    const caught = from.reaches(this.hunter);
    if (caught) this.hunter.sprayed = tuning.spray.seconds;
    this.happenings.push({ what: caught ? 'sprayed' : 'sprayMissed', to: from });
  }

  /** Every other kind of animal in earshot looks up. */
  private warnOthers(from: Animal): void {
    const heard = this.animals.filter((a) => a.species !== from.species && distance(a, from) < tuning.squirrel.warnsWithin);
    if (heard.filter((a) => a.warn(from)).length > 0) this.happenings.push({ what: 'warned', to: from });
  }

  private onDeath(animal: Animal): void {
    animal.hunt.diedAt = this.clock.total;
    this.happenings.push({ what: 'fell', to: animal });
    this.signs.pool(animal, this.clock.total, animal.bleeding ?? 'muscle', animal.random);
  }

  private hunt(seconds: number, actions: Actions): void {
    const { hunter, bow } = this;
    // Spent bullets are gone for good.
    if (this.arrows.some((a) => a.bullet && a.state !== 'flying')) this.arrows.splice(0, this.arrows.length, ...this.arrows.filter((a) => !a.bullet || a.state === 'flying'));
    this.focus.tick(seconds, actions.focus, hunter.moving);
    const wrap = actions.bandage && !hunter.moving && hunter.health.canWrap;
    if (hunter.health.tick(seconds, wrap)) this.happenings.push({ what: 'bandaged' });
    const eat = Boolean(actions.eat) && !hunter.moving && !wrap;
    for (const what of this.food.tick(seconds, seconds / this.clock.hourSeconds, this.clock.total, eat)) this.happenings.push({ what });
    if (this.food.fed === 0) hunter.health.weaken(tuning.food.weakens * seconds / this.clock.hourSeconds, tuning.food.neverBelow);
    const busy = wrap || (eat && this.food.canEat);
    if (actions.weapon && actions.weapon !== this.weapon && (actions.weapon === 'bow' || this.rifle.owned)) {
      this.weapon = actions.weapon;
      this.happenings.push({ what: 'swapped' });
    }
    // It takes both hands, so the bow has to come down.
    const withBow = this.weapon === 'bow' && !busy;
    const speed = bow.tick(seconds, actions.pull && withBow, actions.lower || !withBow);
    if (speed !== undefined) this.loose(speed, actions.yaw, actions.pitch);
    const aiming = this.weapon === 'rifle' ? Boolean(actions.aim) : bow.draw > 0;
    const breath = hunter.breath.tick(seconds, Boolean(actions.breathe) && aiming && !busy && !hunter.running);
    if (breath) this.happenings.push({ what: breath });
    const withRifle = this.weapon === 'rifle' && !busy;
    const did = this.rifle.tick(seconds, actions.pull && withRifle, withRifle && Boolean(actions.aim), withRifle && Boolean(actions.load));
    if (did) this.happenings.push({ what: did });
    if (did === 'fired') this.fire(actions.yaw, actions.pitch);
    for (const a of this.arrows) if (a.state === 'flying') this.carry(a, seconds);

    for (const animal of this.animals) {
      const { hunt } = animal;
      if (hunt.sinceHit === undefined || hunt.taken) continue;
      hunt.sinceHit += seconds;
      if (!hunt.lost && hunt.sinceHit > tuning.hurt.lostAfter) { hunt.lost = true; this.happenings.push({ what: 'lost', to: animal }); }
    }

    const beside = this.carcassNearby();
    const page = beside ? undefined : this.story.pageNearby(hunter);
    if (page && actions.use) {
      this.reading = page;
      this.story.turnPage();
      this.happenings.push({ what: 'read' });
      return;
    }
    if (beside && actions.use) {
      this.harvesting += seconds / tuning.pelt.harvestSeconds;
      if (this.harvesting >= 1) this.takePelt(beside);
    } else {
      this.harvesting = Math.max(0, this.harvesting - seconds * 3);
      if (actions.use) this.pickUp();
      if (!actions.use) this.tended = false;
      // One press, one job. Taking meat down never hangs up the next piece by itself.
      if (actions.use && this.atFire && !this.tended) {
        const did = this.food.tend(this.clock.total);
        if (did) { this.tended = true; this.happenings.push({ what: did }); }
      }
    }

    if (!actions.use || beside || !this.canSleep) { this.settling = Math.max(0, this.settling - seconds * 3); return; }
    this.settling += seconds / tuning.camp.sleepSeconds;
    if (this.settling < 1) return;
    this.sold = this.sleep();
    this.happenings.push({ what: 'slept' });
  }

  /** The bullet leaves, and everything for a long way round hears it. */
  private fire(yaw: number, pitch: number): void {
    this.quiet.shot();
    this.launch(tuning.rifle.speed, yaw, pitch + rifleLift, true);
    for (const animal of this.animals) {
      const away = distance(animal, this.hunter);
      const heard = tuning.rifle.heard.find(([within]) => away <= within!);
      if (heard) animal.hearShot(this.hunter, heard[1]!);
    }
  }

  private loose(speed: number, yaw: number, pitch: number): void {
    this.launch(speed, yaw, pitch + sightLift);
    this.happenings.push({ what: 'loose' });
  }

  private launch(speed: number, yaw: number, up: number, bullet?: true): void {
    const { hunter } = this;
    const flat = Math.cos(up);
    const eye = hunter.crouched ? tuning.hunter.crouchedEye : tuning.hunter.standingEye;
    this.arrows.push({
      x: hunter.x, y: groundAt(hunter.x, hunter.z) + eye - 0.06, z: hunter.z,
      vx: -Math.sin(yaw) * flat * speed, vy: Math.sin(up) * speed, vz: -Math.cos(yaw) * flat * speed,
      state: 'flying', age: 0, ...(bullet && { bullet }),
    });
  }

  private carry(a: Arrow, seconds: number): void {
    const step = a.bullet ? bulletStep : arrowStep;
    for (let left = seconds; left > 0; left -= step) {
      const was = { x: a.x, y: a.y, z: a.z };
      fly(a, step, this.wind);
      const hit = this.firstInTheWay(was, a, a.bullet ? tuning.rifle.power : tuning.bow.power);
      if (hit) {
        const { animal } = hit;
        a.state = 'inside';
        a.hit = animal;
        animal.hunt.sinceHit ??= 0;
        animal.hunt.power = Math.max(animal.hunt.power ?? 0, a.bullet ? tuning.rifle.power : tuning.bow.power);
        if (a.bullet) animal.hunt.shot = true;
        animal.strike(hit.organ, this.hunter);
        this.happenings.push({ what: 'hit', to: animal });
        if (hit.bone) this.happenings.push({ what: 'bone', to: animal });
        // A finishing shot ends it at once.
        if (animal.life === 'dead') this.onDeath(animal);
        return;
      }
      if (hasLanded(a) || a.age > (a.bullet ? 1.5 : 6)) {
        const spent = !hasLanded(a);
        const on = surfaceAt(a);
        a.state = 'stuck';
        a.y = Math.max(a.y, groundAt(a.x, a.z));
        // A bullet that flew out of the valley hit nothing.
        this.happenings.push(spent ? { what: 'landed' } : { what: 'landed', at: { x: a.x, y: a.y, z: a.z, on, bullet: Boolean(a.bullet) } });
        for (const animal of this.animals) if (distance(a, animal) < tuning.bow.startles) animal.startle(a);
        return;
      }
    }
  }

  /** The first living animal an arrow meets on one small step of its flight. */
  private firstInTheWay(from: Vec, to: Vec, power: number): { animal: Animal; organ: Organ; at: number; bone?: true } | undefined {
    let first: { animal: Animal; organ: Organ; at: number; bone?: true } | undefined;
    for (const animal of this.animals) {
      if (animal.life === 'dead' || animal.spared || distance(to, animal) >= tuning.bow.checkWithin) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
      const way = { x: (to.x - from.x) / length, y: (to.y - from.y) / length, z: (to.z - from.z) / length };
      const hit = pierce(animal, { ...from, y: from.y - groundAt(animal.x, animal.z) - animal.up }, way, length, power);
      if (hit && (!first || hit.at < first.at)) first = { animal, ...hit };
    }
    return first;
  }

  /** The animal hit most recently, until its pelt is taken. */
  get quarry(): Animal | undefined {
    return this.animals.filter((a) => a.hunt.sinceHit !== undefined && !a.hunt.taken)
      .sort((a, b) => a.hunt.sinceHit! - b.hunt.sinceHit!)[0];
  }

  /** The nearest dead animal within reach that still has its pelt. */
  carcassNearby(): Animal | undefined {
    const away = (a: Animal): number => distance(a, this.hunter);
    return this.animals.filter((a) => a.life === 'dead' && !a.spared && !a.hunt.taken && away(a) < tuning.pelt.harvestWithin)
      .sort((a, b) => away(a) - away(b))[0];
  }

  /** The nearest arrow within reach. */
  arrowNearby(): Arrow | undefined {
    return this.arrows.find((a) => a.state === 'stuck' && !a.bullet && distance(a, this.hunter) < tuning.bow.pickUpWithin);
  }

  private pickUp(): void {
    const found = this.arrowNearby();
    if (!found) return;
    this.arrows.splice(this.arrows.indexOf(found), 1);
    this.bow.arrows++;
    this.happenings.push({ what: 'pickedUp' });
  }

  private takePelt(animal: Animal): void {
    const { hunt, species } = animal;
    const { stars, why } = rate(animal.hits, { shot: Boolean(hunt.shot), tooStrong: (hunt.power ?? 0) - species.sizeClass });
    const worth: Worth = {
      base: species.ways.peltBase, rarity: 1, stars, size: Math.round(animal.size * 10) / 10,
      fresh: Math.round(freshness(this.clock.total - (hunt.diedAt ?? this.clock.total)) * 100) / 100,
    };
    const now = this.clock.total;
    const meat = this.food.add(species.ways.meals, animal.size, stars, hunt.diedAt ?? now, now);
    hunt.taken = true;
    this.pack.add(price(worth));
    this.story.tookPelt();
    this.harvesting = 0;
    this.harvest = { ...worth, animal: species.name, hits: [...animal.hits], why, pays: price(worth), minutes: (hunt.sinceHit ?? 0) / 60, meat };
    const inside = this.arrows.filter((a) => a.hit === animal && !a.bullet).length;
    this.bow.arrows += inside;
    this.arrows.splice(0, this.arrows.length, ...this.arrows.filter((a) => a.hit !== animal));
    if (species.pocket) this.animals.splice(this.animals.indexOf(animal), 1);
    this.happenings.push({ what: 'harvested', to: animal });
  }
}

export type { Stars };
/** Where the middle of the chest is, for aiming in tests. */
export const chestHeight = ({ species: { anatomy }, pose, size }: Animal): number => (anatomy.chest - anatomy.stance[pose].low) * size;
