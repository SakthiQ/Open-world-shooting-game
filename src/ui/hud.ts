import type { World } from '../rules/world';
import type { Cause } from '../rules/memory';
import { distance } from '../rules/maths';
import type { Controls } from './controls';

export const find = <T extends Element>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};

const goalDistance = 10;
const noticed: Record<Cause, string> = { sight: 'It saw you', sound: 'It heard you', scent: 'It smelled you' };

/** The few things worth knowing without looking away from the meadow. */
export class Hud {
  private readonly root = find<HTMLElement>('#hud');
  private readonly parts = {
    time: find('#time'), closest: find('#closest'), range: find<HTMLElement>('#range'),
    toast: find('#toast'), hint: find<HTMLElement>('#hint'), arrow: find<SVGElement>('#arrow'),
    windName: find('#windName'), posture: find('#posture'), noise: find('#noise'),
  };
  private closest = Infinity;
  private reached = 0;
  private close = false;
  private ran = false;
  private toastLeft = 0;
  private wait = 0;

  show(on: boolean): void { this.root.hidden = !on; }

  update(seconds: number, world: World, controls: Controls, inSight: boolean): void {
    const { deer, hunter, wind } = world;
    const away = distance(hunter, deer);
    const running = deer.mood === 'fleeing';

    if (running && !this.ran) this.toast(noticed[deer.lastCause]);
    this.ran = running;
    if (!running) {
      this.closest = Math.min(this.closest, away);
      if (away <= goalDistance && !this.close) {
        this.close = true;
        this.reached++;
        this.toast(`You got within ${goalDistance} metres`);
      }
    }
    if (away > 30) this.close = false;

    this.toastLeft -= seconds;
    if (this.toastLeft <= 0) this.parts.toast.classList.remove('on');

    this.parts.arrow.style.transform = `rotate(${controls.gaze.yaw - wind.direction + Math.PI}rad)`;
    // Text changes a few times a second, which is quicker than anyone reads.
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.15;

    const set = (part: Element, text: string): void => { if (part.textContent !== text) part.textContent = text; };
    set(this.parts.time, `Day ${world.clock.day}, ${world.clock.label}`);
    set(this.parts.closest, this.closest < 120
      ? `Closest ${Math.round(this.closest)} m${this.reached ? `, reached ${this.reached === 1 ? 'once' : `${this.reached} times`}` : ''}` : '');
    set(this.parts.windName, wind.speed < 2.4 ? 'Light' : wind.speed < 4.6 ? 'Steady' : 'Strong');
    const hidden = hunter.crouched && hunter.inTallGrass;
    set(this.parts.posture, hidden ? (hunter.moving ? 'Creeping in tall grass' : 'Hidden in tall grass')
      : hunter.crouched ? 'Crouched in the open' : hunter.running ? 'Running' : 'Standing');
    set(this.parts.noise, hunter.noise > 0 ? `Heard from ${hunter.noise} m` : 'Silent');

    this.parts.range.hidden = !(controls.gaze.closer && inSight);
    set(this.parts.range, `Deer, ${Math.round(away)} m`);
    this.parts.hint.hidden = !controls.needsHelp;
    set(this.parts.hint, controls.captureWorks ? 'Click to look around with the mouse' : 'Hold the mouse button and drag to look around');
  }

  private toast(text: string): void {
    this.parts.toast.textContent = text;
    this.parts.toast.classList.add('on');
    this.toastLeft = 2.6;
  }
}
