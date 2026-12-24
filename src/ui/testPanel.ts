import { tuning } from '../settings/tuning';
import { distance } from '../rules/maths';
import { spots } from '../rules/meadow';
import type { World } from '../rules/world';
import { find } from './hud';

const row = (name: string, id: string): string => `<dt>${name}</dt><dd data-id="${id}"></dd>`;

/** Shows what the deer senses and remembers. It gives the secret away, so testers should not see it. */
export class TestPanel {
  onToggle: (open: boolean) => void = () => {};
  private readonly root = find<HTMLElement>('#panel');
  private readonly parts: Record<string, HTMLElement> = {};
  private readonly fill: HTMLElement;
  private wait = 0;

  constructor(private readonly world: () => World) {
    const { curiousAt, alarmedAt, fleeAt } = tuning.deer;
    this.root.innerHTML = `
      <h2>Test panel</h2>
      <div class="meter"><i></i>${[curiousAt, alarmedAt, fleeAt].map((v) => `<b style="left:${v}%"></b>`).join('')}</div>
      <dl>
        ${row('Awareness', 'awareness')}${row('Mood', 'mood')}${row('Going to', 'goal')}${row('Distance', 'away')}
        ${row('Sight', 'sight')}${row('Hearing', 'sound')}${row('Smell', 'scent')}${row('Wind', 'wind')}${row('Body', 'body')}
      </dl>
      <h3>Scares remembered</h3>
      <ul>${spots.map((s) => `<li><span>${s.name}</span><span data-id="${s.name}"></span></li>`).join('')}</ul>
      <p class="quiet" data-id="elsewhere"></p>
      <div class="tools">
        <button type="button" data-do="hour">Skip 1 hour</button>
        <button type="button" data-do="turn">Skip to night</button>
        <button type="button" data-do="scare">Scare it here</button>
        <button type="button" data-do="forget">Clear memory</button>
        <button type="button" data-do="near">Stand 20 m away</button>
        <button type="button" data-do="calm">Calm it down</button>
      </div>`;
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-id]')) this.parts[el.dataset.id!] = el;
    this.fill = this.root.querySelector<HTMLElement>('.meter i')!;
    this.root.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (action) this.act(action);
      this.wait = 0;
    });
  }

  get isOpen(): boolean { return !this.root.hidden; }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
    this.onToggle(this.isOpen);
  }

  private act(action: string): void {
    const world = this.world();
    const { hour, isNight } = world.clock;
    if (action === 'hour') world.skip(1);
    if (action === 'turn') world.skip(((isNight ? tuning.clock.nightEnds : tuning.clock.nightStarts) - hour + 24) % 24 + 0.05);
    if (action === 'scare') world.deer.memory.scare(world.deer, 'sight');
    if (action === 'forget') world.deer.memory.places = [];
    if (action === 'calm') { world.deer.awareness = 0; world.deer.hideLeft = 0; }
    if (action === 'near') {
      const side = world.deer.heading + Math.PI / 2;
      world.hunter.x = world.deer.x + Math.sin(side) * 20;
      world.hunter.z = world.deer.z + Math.cos(side) * 20;
      world.deer.awareness = 0;
    }
  }

  update(seconds: number): void {
    if (!this.isOpen) return;
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.1;
    const { deer, hunter, wind, clock } = this.world();
    const set = (id: string, text: string): void => { this.parts[id]!.textContent = text; };
    this.fill.style.transform = `scaleX(${deer.awareness / 100})`;
    set('awareness', deer.awareness.toFixed(0));
    set('mood', deer.mood === 'fleeing' ? `fleeing, ${Math.max(0, deer.hideLeft).toFixed(0)} s left` : `${deer.mood}, ${deer.pose}`);
    set('goal', deer.goal ? `${deer.goal.name} (${deer.need})` : 'nowhere yet');
    set('away', `${distance(deer, hunter).toFixed(0)} m`);
    set('sight', `+${deer.feels.sight.toFixed(1)} a second`);
    set('sound', `+${deer.feels.sound.toFixed(0)} a second`);
    set('scent', `+${deer.feels.scent.toFixed(0)} a breath`);
    set('body', deer.hits.length ? `${deer.life}, ${deer.hits.join(', ')}` : deer.life);
    set('wind', `${wind.speed.toFixed(1)} m/s`);
    for (const s of spots) set(s.name, String(deer.memory.scaresAt(s)));
    const others = deer.memory.places.filter((p) => spots.every((s) => distance(s, p) > tuning.memory.placeRadius)).length;
    set('elsewhere', others ? `And ${others} away from its usual places` : '');
    this.root.querySelector<HTMLElement>('[data-do=turn]')!.textContent = clock.isNight ? 'Skip to dawn' : 'Skip to night';
  }
}
