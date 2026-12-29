import { tuning } from '../settings/tuning';
import type { Animal } from '../rules/animal';
import type { Event, World } from '../rules/world';
import type { Cause } from '../rules/memory';
import { directionTo, distance } from '../rules/maths';
import { underTrees } from '../rules/forest';
import { camp } from '../rules/meadow';
import { dollars } from './result';
import { compassPoint, read, type Sign } from '../rules/signs';
import { scentReach } from '../rules/senses';
import { Bear, type Stand } from '../rules/bear';
import { goals } from '../rules/story';
import { Skunk } from '../rules/skunk';
import type { Controls } from './controls';

export const find = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};

const goalDistance = 10;
const noticed: Record<Cause, string> = { sight: 'saw you', sound: 'heard you', scent: 'smelled you' };

/** What to do about each thing a bear does. */
const bearSays: Record<Stand, string> = {
  none: 'The bear is leaving. Give it room.',
  warning: 'The bear is warning you. Do not run. Stand still or back away slowly.',
  bluff: 'It is rushing at you. Hold your ground.',
  faceOff: 'It stopped. Stand still or back away slowly.',
  charge: 'It is charging. Dash to the side.',
};

/** Things about food worth saying out loud. */
const foodSays: Partial<Record<Event, string>> = {
  hung: 'It will not take long. Do not let it burn.',
  ready: 'The meat is cooked. Take it down before it burns.',
  cooked: 'Cooked. Hold G to eat.',
  burnt: 'The meat burned away. Come back sooner next time.',
  spoiled: 'Some of your meat went bad',
  hungry: 'You are hungry. Your aim shakes, and your steps are louder.',
  starving: 'You are starving, and losing health. Find food.',
  ate: 'That was good',
};
/** The key to eat is only shown once a meal would really help. */
const offerFoodBelow = 60;

/** The few things worth knowing without looking away from the meadow. */
export class Hud {
  private readonly root = find<HTMLElement>('#hud');
  private readonly parts = {
    time: find('#time'), closest: find('#closest'), goalNow: find<HTMLElement>('#goalNow'), next: find('#next'), range: find<HTMLElement>('#range'),
    toast: find('#toast'), hint: find<HTMLElement>('#hint'), arrow: find<SVGElement>('#arrow'),
    windName: find('#windName'), posture: find('#posture'), noise: find('#noise'),
    edges: find<HTMLElement>('#edges'), dot: find<HTMLElement>('#dot'),
    sign: find('#sign'), signTitle: find('#signTitle'), signDetail: find('#signDetail'),
    prompt: find<HTMLElement>('#prompt'), promptKey: find<HTMLElement>('#promptKey'), promptText: find('#promptText'), promptBar: find<HTMLElement>('#promptBar'),
    hurt: find<HTMLElement>('#hurt'), health: find<HTMLElement>('#health'), healthName: find('#healthName'), healthBar: find<HTMLElement>('#healthBar'), bandages: find('#bandages'), mend: find<HTMLElement>('#mend'), breath: find<HTMLElement>('#breath'), breathText: find<HTMLElement>('#breathText'), breathBar: find<HTMLElement>('#breathBar'), eat: find<HTMLElement>('#eat'), foodName: find('#foodName'), meals: find('#meals'), foodBar: find<HTMLElement>('#foodBar'),
    kit: find<HTMLElement>('#kit'), stink: find<HTMLElement>('#stink'), stinkFor: find('#stinkFor'), stinkBar: find<HTMLElement>('#stinkBar'), haze: find<HTMLElement>('#haze'), arrows: find('#arrows'), scope: find<HTMLElement>('#scope'), pelts: find<HTMLElement>('#pelts'), focusBar: find<HTMLElement>('#focusBar'),
  };
  private closest = Infinity;
  private reached = 0;
  private close = false;
  /** The animals that were running a moment ago. */
  private ran = new Set<Animal>();
  /** How far a skunk's warning had gone a moment ago. */
  private stage = 0;
  /** The bow has been drawn at least once, so its lesson is over. */
  private drew = false;
  /** Told about each sign that is read, for the map. */
  onRead: (sign: Sign) => void = () => {};
  private haze = 0;
  private saidRain = false;
  private saidQuiet = false;
  /** Seconds since you last fired. One message then covers everything that ran. */
  private shotAgo = Infinity;
  /** How red the edges still are from the last swipe. */
  private sting = 0;
  /** What each bear was doing a moment ago. */
  private stands = new Map<Bear, Stand>();
  private toastLeft = 0;
  /** Said once each hunt. */
  private warnedOfBrush = false;
  /** Holding your breath has been tried, so its hint is over. */
  private breathed = false;
  private wait = 0;
  /** What the hunter has worked out so far, which decides the next hint. */
  private found = { track: false, blood: false };

  show(on: boolean): void { this.root.hidden = !on; }

  /** Forgets the last hunt. */
  reset(mode: World['mode']): void {
    this.closest = Infinity;
    this.reached = 0;
    this.close = false;
    this.ran.clear();
    this.found = { track: false, blood: false };
    this.stands.clear();
    this.toastLeft = this.wait = this.stage = this.haze = this.sting = 0;
    this.drew = false;
    this.parts.kit.hidden = this.parts.health.hidden = this.parts.goalNow.hidden = mode !== 'hunt';
    for (const part of ['next', 'closest'] as const) this.parts[part].textContent = '';
    this.parts.prompt.hidden = true;
  }

  update(seconds: number, world: World, controls: Controls, inSight: Animal | undefined, focusShowing: number): void {
    const { deer, hunter, wind, bow } = world;
    const hunting = world.mode === 'hunt';
    const away = distance(hunter, deer);

    if (world.weather.rain > 0.3 && !this.saidRain) { this.saidRain = true; this.toast('Rain hides your steps and your scent, but it washes tracks away'); }
    if (world.quiet.bear && hunting && !this.saidQuiet && this.shotAgo > 45 && world.weather.rain < 0.3) { this.saidQuiet = true; this.toast('The birds have gone quiet. A bear is somewhere close.'); }
    this.shotAgo = world.happenings.some((h) => h.what === 'fired') ? 0 : this.shotAgo + seconds;
    if (this.shotAgo === 0) this.toast('Everything close by heard that');
    for (const animal of world.animals) {
      const running = animal.mood === 'fleeing';
      if (running && this.shotAgo > 1.5 && !this.ran.has(animal) && animal.hits.length === 0 && !animal.spared && !(animal instanceof Bear && (this.stands.get(animal) ?? 'none') !== 'none') && distance(hunter, animal) < animal.species.ways.tellWithin) {
        this.toast(`The ${animal.species.short.toLowerCase()} ${noticed[animal.lastCause]}`);
      }
      if (running) this.ran.add(animal);
      else this.ran.delete(animal);
    }
    if (deer.mood !== 'fleeing' && !hunting) {
      this.closest = Math.min(this.closest, away);
      if (away <= goalDistance && !this.close) {
        this.close = true;
        this.reached++;
        this.toast(`You got within ${goalDistance} metres`);
      }
    }
    if (away > 30) this.close = false;
    if (world.happenings.some((h) => h.what === 'lost')) this.toast('Fifteen minutes have passed. It counts as lost.');

    for (const { what, to } of world.happenings) {
      if (what === 'warned' && to && distance(hunter, to) < 100) this.toast(`The ${to.species.short.toLowerCase()} is warning the others`);
      if (what === 'sprayed') { this.haze = 1; this.toast('It sprayed you. Animals will smell you from much farther away.'); }
      if (what === 'cracked' && !this.warnedOfBrush) { this.warnedOfBrush = true; this.toast('A branch cracked. Crouch over dry brush, or keep to the trails.'); }
      if (what === 'sprayMissed') this.toast('It sprayed, but you were out of reach');
    }

    for (const bear of world.animals) {
      if (!(bear instanceof Bear)) continue;
      const was = this.stands.get(bear) ?? 'none';
      if (bear.stand !== was && bear.life !== 'dead' && distance(hunter, bear) < bear.species.ways.tellWithin) this.toast(bearSays[bear.stand]);
      // The advice stays up for as long as it is needed.
      if (bear.stand !== 'none' && this.parts.toast.textContent === bearSays[bear.stand]) this.toastLeft = Math.max(this.toastLeft, 0.4);
      this.stands.set(bear, bear.stand);
    }
    for (const { what } of world.happenings) {
      if (what === 'swiped') { this.sting = 1; this.toast('The bear swiped you'); }
      if (what === 'dodged') this.toast('You dodged it');
      if (what === 'bone') this.toast('The shoulder bone stopped the arrow. Aim just behind the front leg.');
      if (what === 'empty') this.toast(world.rifle.spare ? 'Empty. Hold R to load.' : 'You are out of cartridges. The trader sells them each morning.');
      if (what === 'swapped') this.toast(world.weapon === 'rifle' ? 'Rifle' : 'Bow');
      if (what === 'bandaged') this.toast('That feels better');
      const said = foodSays[what];
      if (said) this.toast(said);
    }
    this.sting = Math.max(0, this.sting - seconds / 1.2);
    const { health } = hunter;
    const full = health.points / tuning.health.full;
    this.parts.hurt.style.opacity = String(Math.max(this.sting, full < 0.35 ? 0.35 : 0));
    this.parts.healthBar.style.transform = `scaleX(${full})`;
    this.parts.health.classList.toggle('low', full < 0.35);

    this.parts.foodBar.style.transform = `scaleX(${world.food.fed / tuning.food.full})`;
    this.parts.health.classList.toggle('hungry', world.food.hunger > 0);

    const stage = Math.max(0, ...world.animals.map((a) => (a instanceof Skunk ? a.stage : 0)));
    if (stage > this.stage) this.toast(stage === 1 ? 'The skunk is warning you. Back away slowly.' : stage === 2 ? 'Its tail is up. Back away now.' : 'It is about to spray');
    this.stage = stage;
    this.haze = Math.max(0, this.haze - seconds / 5);
    this.parts.haze.style.opacity = String(Math.max(this.haze, hunter.sprayed > 0 ? 0.22 : 0));
    this.parts.stink.hidden = hunter.sprayed <= 0;
    this.parts.stinkBar.style.transform = `scaleX(${hunter.sprayed / tuning.spray.seconds})`;

    this.toastLeft -= seconds;
    if (this.toastLeft <= 0) this.parts.toast.classList.remove('on');

    this.parts.arrow.style.transform = `rotate(${controls.gaze.yaw - wind.direction + Math.PI}rad)`;
    this.parts.edges.style.opacity = String(focusShowing);
    const scoped = hunting && world.weapon === 'rifle' && controls.gaze.closer;
    this.parts.scope.hidden = !scoped;
    const { breath } = hunter;
    if (world.happenings.some((h) => h.what === 'held')) this.breathed = true;
    const aiming = hunting && (scoped || bow.draw > 0.9);
    this.parts.breath.hidden = !(aiming || (hunting && breath.gasping > 0)) || (this.breathed && breath.left >= 1 && !breath.gasping);
    this.parts.breathText.hidden = this.breathed;
    this.parts.breath.classList.toggle('gasping', breath.gasping > 0);
    this.parts.breathBar.style.transform = `scaleX(${breath.left})`;
    this.parts.dot.style.opacity = String(world.weapon === 'rifle' ? 0 : Math.min(1, bow.draw * 1.6));
    this.parts.promptBar.style.transform = `scaleX(${health.wrapping || world.food.eating || world.harvesting || world.settling || (world.fireJob === 'wait' ? world.food.doneness(world.clock.total) : 0)})`;
    this.parts.focusBar.style.transform = `scaleX(${world.focus.charge})`;
    // Text changes a few times a second, which is quicker than anyone reads.
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.15;

    const set = (part: Element, text: string): void => { if (part.textContent !== text) part.textContent = text; };
    const { rain, cloud } = world.weather;
    set(this.parts.time, `Day ${world.clock.day}, ${world.clock.label}${rain > 0.05 ? ', rain' : cloud > 0.4 ? ', clouds' : ''}`);
    set(this.parts.closest, hunting ? `Facing ${compassPoint(controls.gaze.yaw + Math.PI)}. ${this.campIs(hunter)}`
      : this.closest < 120 ? `Closest ${Math.round(this.closest)} m${this.reached ? `, reached ${this.reached === 1 ? 'once' : `${this.reached} times`}` : ''}` : '');
    set(this.parts.windName, wind.speed < 2.4 ? 'Light' : wind.speed < 4.6 ? 'Steady' : 'Strong');
    if (hunter.sprayed > 0) {
      const left = Math.ceil(hunter.sprayed);
      set(this.parts.stinkFor, `Smelled from ${Math.round(scentReach(wind) * hunter.stink / 5) * 5} m, ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`);
    }
    const brush = hunter.onBrush ? ' on dry brush' : '';
    const cover = underTrees(hunter.x, hunter.z) > 0.5 ? 'ferns' : 'grass';
    const hidden = hunter.crouched && hunter.inTallGrass;
    set(this.parts.posture, hidden ? (hunter.moving ? `Creeping in tall ${cover}` : `Hidden in tall ${cover}`)
      : hunter.crouched ? (hunter.onBrush ? 'Creeping over dry brush' : 'Crouched in the open') : hunter.running ? `Running${brush}` : hunter.moving && hunter.onBrush ? 'Walking on dry brush' : 'Standing');
    set(this.parts.noise, hunter.noise > 0 ? `Heard from ${Math.round(hunter.noise)} m` : 'Silent');

    this.parts.range.hidden = !inSight;
    if (inSight) set(this.parts.range, `${inSight.species.short}, ${Math.round(distance(hunter, inSight))} m`);
    this.parts.hint.hidden = !controls.needsHelp;
    set(this.parts.hint, controls.captureWorks ? 'Click to look around with the mouse' : 'Hold the mouse button and drag to look around');
    if (hunting) this.hunt(world, set);
    else set(this.parts.next, 'Stalk test: you have no bow here.');
  }

  private campIs(hunter: World['hunter']): string {
    const away = distance(hunter, camp.fire);
    return away < 10 ? 'At camp' : `Camp ${Math.round(away / 5) * 5} m ${compassPoint(directionTo(hunter, camp.fire))}`;
  }

  private hunt(world: World, set: (part: Element, text: string) => void): void {
    const { hunter, bow, signs, focus, clock } = world;
    const { rifle } = world;
    set(this.parts.arrows, world.weapon === 'rifle' ? `${rifle.loaded} loaded, ${rifle.spare} spare` : bow.arrows === 1 ? '1 arrow' : `${bow.arrows} arrows`);

    const { pack } = world;
    this.parts.pelts.hidden = pack.carried.length === 0;
    set(this.parts.pelts, `${pack.carried.length} ${pack.carried.length === 1 ? 'pelt' : 'pelts'}, ${dollars(pack.carriedWorth)}`);
    const { health } = hunter;
    set(this.parts.healthName, `Health ${Math.ceil(health.points)}`);
    set(this.parts.bandages, health.bandages === 1 ? '1 bandage' : `${health.bandages || 'No'} bandages`);
    const wrapping = health.wrapping > 0;
    this.parts.mend.hidden = !health.canWrap || wrapping;

    const { food } = world;
    const over = food.fire?.meals ?? 0;
    set(this.parts.foodName, food.hunger > 0 ? `Hungry ${Math.ceil(food.fed)}` : `Food ${Math.ceil(food.fed)}`);
    set(this.parts.meals, [food.cooked.length && `${food.cooked.length} cooked`, food.raw.length && `${food.raw.length} raw`, over && `${over} on fire`].filter(Boolean).join(', ') || 'No meat');
    const eating = food.eating > 0;
    this.parts.eat.hidden = !food.canEat || eating || food.fed > offerFoodBelow;

    const beside = world.carcassNearby();
    // Blood is plain to see up close. Everything else needs Tracking Focus.
    const near = signs.nearest(hunter, tuning.signs.readWithin, clock.total);
    const seen: Sign | undefined = near && !beside && (focus.on || near.kind === 'blood') ? near : undefined;
    this.parts.sign.classList.toggle('on', Boolean(seen));
    if (seen) {
      const { title, detail } = read(seen, clock.total);
      set(this.parts.signTitle, title);
      set(this.parts.signDetail, detail);
      this.onRead(seen);
      if (seen.kind === 'blood') this.found.blood = true;
      else this.found.track = true;
    }

    const arrow = world.arrowNearby();
    const page = beside ? undefined : world.story.pageNearby(hunter);
    const job = beside || page || arrow ? undefined : world.fireJob;
    this.parts.prompt.hidden = !(wrapping || eating || beside || page || arrow || job || world.canSleep);
    set(this.parts.promptKey, wrapping ? 'B' : eating ? 'G' : 'E');
    // Nothing to press while it cooks.
    this.parts.promptKey.hidden = job === 'wait' && !wrapping && !eating;
    const wait = Math.ceil((1 - food.doneness(clock.total)) * tuning.food.cookHours * clock.hourSeconds);
    set(this.parts.promptText, wrapping || eating ? 'Keep still' : beside ? 'Hold to take the pelt and meat' : page ? 'Read' : arrow ? 'Pick up the arrow' : job === 'hang' ? 'Hang your meat over the fire' : job === 'take' ? 'Take the cooked meat' : job === 'wait' ? `Cooking, ${wait} s left` : pack.carried.length ? 'Hold to sleep and sell your pelts' : 'Hold to sleep until dawn');

    // Cooking comes before the story, but only once there is something to cook.
    const cook = food.raw.length > 0 && !world.quarry && !beside;
    const { step } = world.story;
    const { title, detail } = goals[step];
    if (bow.draw > 0) this.drew = true;
    this.parts.goalNow.hidden = Boolean(world.quarry);
    set(this.parts.goalNow, title);
    // Once something is hit, following it matters more than the story.
    if (cook) { set(this.parts.next, job === 'hang' ? 'Press E to hang your meat over the fire.' : food.fire ? 'Your meat is on the fire. Stay close, and take it down in time.' : pack.carried.length ? 'Take your meat and pelts back to camp. Cook by the fire, and sleep to sell the pelts.' : 'Cook your meat over the campfire before it goes bad.'); return; }
    if (!world.quarry && !beside && step !== 'done' && step !== 'hunt') { set(this.parts.next, detail); return; }
    if (step === 'hunt' && !this.drew && !beside && !world.quarry) { set(this.parts.next, 'You have Tom’s bow. Hold the left mouse button to draw it, and let go to shoot.'); return; }
    set(this.parts.next, beside ? '' : !world.quarry && pack.carried.length ? 'Take your pelts back to camp and sleep to sell them, or keep hunting.' : !world.quarry
      ? this.found.track ? 'Follow the freshest tracks. Crisp edges are newest.' : 'Try the creek, short grass, old bare pines, dug-up earth, berry bushes and the forest to the north. Hold F to search for tracks.'
      : this.found.blood ? 'Read the blood, then decide: follow now, or wait.' : 'You hit it. Go to where it stood and look for blood.');
  }

  private toast(text: string): void {
    this.parts.toast.textContent = text;
    this.parts.toast.classList.add('on');
    this.toastLeft = 2.6;
  }
}
