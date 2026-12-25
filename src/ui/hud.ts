import { tuning } from '../settings/tuning';
import type { Animal } from '../rules/animal';
import type { World } from '../rules/world';
import type { Cause } from '../rules/memory';
import { distance } from '../rules/maths';
import { compassPoint, read, type Sign } from '../rules/signs';
import type { Controls } from './controls';

export const find = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};

const goalDistance = 10;
const noticed: Record<Cause, string> = { sight: 'saw you', sound: 'heard you', scent: 'smelled you' };

/** The few things worth knowing without looking away from the meadow. */
export class Hud {
  private readonly root = find<HTMLElement>('#hud');
  private readonly parts = {
    time: find('#time'), closest: find('#closest'), next: find('#next'), range: find<HTMLElement>('#range'),
    toast: find('#toast'), hint: find<HTMLElement>('#hint'), arrow: find<SVGElement>('#arrow'),
    windName: find('#windName'), posture: find('#posture'), noise: find('#noise'),
    edges: find<HTMLElement>('#edges'), dot: find<HTMLElement>('#dot'),
    sign: find('#sign'), signTitle: find('#signTitle'), signDetail: find('#signDetail'),
    prompt: find<HTMLElement>('#prompt'), promptText: find('#promptText'), promptBar: find<HTMLElement>('#promptBar'),
    kit: find<HTMLElement>('#kit'), arrows: find('#arrows'), focusBar: find<HTMLElement>('#focusBar'),
  };
  private closest = Infinity;
  private reached = 0;
  private close = false;
  /** The animals that were running a moment ago. */
  private ran = new Set<Animal>();
  private toastLeft = 0;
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
    this.toastLeft = this.wait = 0;
    this.parts.kit.hidden = mode !== 'hunt';
    for (const part of ['next', 'closest'] as const) this.parts[part].textContent = '';
    this.parts.prompt.hidden = true;
  }

  update(seconds: number, world: World, controls: Controls, inSight: Animal | undefined, focusShowing: number): void {
    const { deer, hunter, wind, bow } = world;
    const hunting = world.mode === 'hunt';
    const away = distance(hunter, deer);

    for (const animal of world.animals) {
      const running = animal.mood === 'fleeing';
      if (running && !this.ran.has(animal) && animal.hits.length === 0 && distance(hunter, animal) < animal.species.ways.tellWithin) {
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
    }

    this.toastLeft -= seconds;
    if (this.toastLeft <= 0) this.parts.toast.classList.remove('on');

    this.parts.arrow.style.transform = `rotate(${controls.gaze.yaw - wind.direction + Math.PI}rad)`;
    this.parts.edges.style.opacity = String(focusShowing);
    this.parts.dot.style.opacity = String(Math.min(1, bow.draw * 1.6));
    this.parts.promptBar.style.transform = `scaleX(${world.harvesting})`;
    this.parts.focusBar.style.transform = `scaleX(${world.focus.charge})`;
    // Text changes a few times a second, which is quicker than anyone reads.
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.15;

    const set = (part: Element, text: string): void => { if (part.textContent !== text) part.textContent = text; };
    set(this.parts.time, `Day ${world.clock.day}, ${world.clock.label}`);
    set(this.parts.closest, hunting ? `Facing ${compassPoint(controls.gaze.yaw + Math.PI)}`
      : this.closest < 120 ? `Closest ${Math.round(this.closest)} m${this.reached ? `, reached ${this.reached === 1 ? 'once' : `${this.reached} times`}` : ''}` : '');
    set(this.parts.windName, wind.speed < 2.4 ? 'Light' : wind.speed < 4.6 ? 'Steady' : 'Strong');
    const hidden = hunter.crouched && hunter.inTallGrass;
    set(this.parts.posture, hidden ? (hunter.moving ? 'Creeping in tall grass' : 'Hidden in tall grass')
      : hunter.crouched ? 'Crouched in the open' : hunter.running ? 'Running' : 'Standing');
    set(this.parts.noise, hunter.noise > 0 ? `Heard from ${hunter.noise} m` : 'Silent');

    this.parts.range.hidden = !inSight;
    if (inSight) set(this.parts.range, `${inSight.species.short}, ${Math.round(distance(hunter, inSight))} m`);
    this.parts.hint.hidden = !controls.needsHelp;
    set(this.parts.hint, controls.captureWorks ? 'Click to look around with the mouse' : 'Hold the mouse button and drag to look around');
    if (hunting) this.hunt(world, set);
  }

  private hunt(world: World, set: (part: Element, text: string) => void): void {
    const { hunter, bow, signs, focus, clock } = world;
    set(this.parts.arrows, bow.arrows === 1 ? '1 arrow' : `${bow.arrows} arrows`);

    const beside = world.carcassNearby();
    // Blood is plain to see up close. Everything else needs Tracking Focus.
    const near = signs.nearest(hunter, tuning.signs.readWithin, clock.total);
    const seen: Sign | undefined = near && !beside && (focus.on || near.kind === 'blood') ? near : undefined;
    this.parts.sign.classList.toggle('on', Boolean(seen));
    if (seen) {
      const { title, detail } = read(seen, clock.total);
      set(this.parts.signTitle, title);
      set(this.parts.signDetail, detail);
      if (seen.kind === 'blood') this.found.blood = true;
      else this.found.track = true;
    }

    const arrow = world.arrowNearby();
    this.parts.prompt.hidden = !(beside || arrow);
    set(this.parts.promptText, beside ? 'Hold to take the pelt' : 'Pick up the arrow');

    set(this.parts.next, beside ? '' : !world.quarry
      ? this.found.track ? 'Follow the freshest tracks. Crisp edges are newest.' : 'Try the creek, patches of short grass, and old bare pines. Hold F to search for tracks.'
      : this.found.blood ? 'Read the blood, then decide: follow now, or wait.' : 'You hit it. Go to where it stood and look for blood.');
  }

  private toast(text: string): void {
    this.parts.toast.textContent = text;
    this.parts.toast.classList.add('on');
    this.toastLeft = 2.6;
  }
}
