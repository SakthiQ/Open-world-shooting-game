import { tuning } from '../settings/tuning';
import { distance } from '../rules/maths';
import { camp } from '../rules/meadow';
import type { Animal } from '../rules/animal';
import { Bear } from '../rules/bear';
import { Roamer } from '../rules/roamer';
import { Rabbit } from '../rules/rabbit';
import { placeAt, Skunk } from '../rules/skunk';
import { Squirrel } from '../rules/squirrel';
import { species, type Kind } from '../rules/species';
import type { World } from '../rules/world';
import { find } from './hud';

const row = (name: string, id: string): string => `<dt>${name}</dt><dd data-id="${id}"></dd>`;

/** Shows what one animal senses and remembers. It gives the secret away, so testers should not see it. */
export class TestPanel {
  onToggle: (open: boolean) => void = () => {};
  /** Turns the hunter to face the animal they were just put beside. */
  onNear: (animal: Animal) => void = () => {};
  private kind: Kind = 'deer';
  private readonly root = find<HTMLElement>('#panel');
  private readonly parts: Record<string, HTMLElement> = {};
  private readonly fill: HTMLElement;
  private wait = 0;

  constructor(private readonly world: () => World) {
    const { curiousAt, alarmedAt, fleeAt } = tuning.deer;
    this.root.innerHTML = `
      <h2>Test panel</h2>
      <div class="segments who" role="group" aria-label="Animal to watch">
        ${Object.values(species).map((s) => `<button type="button" data-kind="${s.kind}">${s.short}</button>`).join('')}
      </div>
      <div class="meter"><i></i>${[curiousAt, alarmedAt, fleeAt].map((v) => `<b style="left:${v}%"></b>`).join('')}</div>
      <dl>
        ${row('Awareness', 'awareness')}${row('Mood', 'mood')}${row('Going to', 'goal')}${row('Distance', 'away')}
        ${row('Sight', 'sight')}${row('Hearing', 'sound')}${row('Smell', 'scent')}${row('Wind', 'wind')}${row('Body', 'body')}
      </dl>
      <div data-memory>
      <h3>Scares remembered</h3>
      <ul></ul>
      <p class="quiet" data-id="elsewhere"></p>
      </div>
      <p class="quiet" data-forgets>It does not remember you.</p>
      <div class="tools">
        <button type="button" data-do="hour">Skip 1 hour</button>
        <button type="button" data-do="turn">Skip to night</button>
        <button type="button" data-do="scare" data-memory>Scare it here</button>
        <button type="button" data-do="forget" data-memory>Clear memory</button>
        <button type="button" data-do="near">Stand 20 m away</button>
        <button type="button" data-do="calm">Calm it down</button>
        <button type="button" data-do="camp">Go to camp</button>
        <button type="button" data-do="forest">Go to the forest</button>
        <button type="button" data-do="rifle">Give me the rifle</button>
        <button type="button" data-do="rain">Make it rain</button>
        <button type="button" data-do="hungry">Make me hungry</button>
        <button type="button" data-do="meat">Give me meat</button>
      </div>`;
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-id]')) this.parts[el.dataset.id!] = el;
    this.fill = this.root.querySelector<HTMLElement>('.meter i')!;
    this.root.addEventListener('click', (e) => {
      const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind;
      // Choosing again looks for the nearest one afresh.
      if (kind) { this.kind = kind as Kind; this.watched = undefined; }
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
      if (action) this.act(action);
      this.wait = 0;
    });
  }

  get isOpen(): boolean { return !this.root.hidden; }

  /** The one being shown. */
  get animal(): Animal {
    const { animals, deer, hunter } = this.world();
    // The one already being watched, or else the nearest of its kind.
    if (this.watched?.species.kind !== this.kind || !animals.includes(this.watched)) {
      this.watched = animals.filter((a) => a.species.kind === this.kind && !a.spared).sort((a, b) => distance(a, hunter) - distance(b, hunter))[0];
    }
    return this.watched ?? deer;
  }
  private watched: Animal | undefined;

  /** Close enough to see it well, and far enough that it does not run at once. */
  private get standAt(): number { return ({ deer: 20, bear: 32 } as Partial<Record<Kind, number>>)[this.animal.species.kind] ?? 9; }

  toggle(): void {
    this.root.hidden = !this.root.hidden;
    this.onToggle(this.isOpen);
  }

  private act(action: string): void {
    const world = this.world();
    const { animal } = this;
    const { hour, isNight } = world.clock;
    if (action === 'hour') world.skip(1);
    if (action === 'turn') world.skip(((isNight ? tuning.clock.nightEnds : tuning.clock.nightStarts) - hour + 24) % 24 + 0.05);
    if (action === 'scare') animal.memory?.scare(animal, 'sight');
    if (action === 'forget' && animal.memory) animal.memory.places = [];
    if (action === 'calm') { animal.awareness = 0; animal.hideLeft = 0; }
    if (action === 'forest' || action === 'camp') this.watched = undefined;
    if (action === 'forest') Object.assign(world.hunter, { x: -8, z: 200 });
    if (action === 'camp') Object.assign(world.hunter, camp.start);
    if (action === 'rain') world.weather.held = world.weather.rain > 0.3 ? 0 : 1;
    if (action === 'hungry') world.food.fed = world.food.fed > 15 ? 15 : 0;
    if (action === 'meat') world.food.add(4, 1, 3, world.clock.total, world.clock.total);
    if (action === 'rifle') { if (!world.rifle.owned) world.rifle.buy(); world.rifle.spare += 20; world.weapon = 'rifle'; }
    if (action === 'near') {
      const side = animal.heading + Math.PI / 2;
      world.hunter.x = animal.x + Math.sin(side) * this.standAt;
      world.hunter.z = animal.z + Math.cos(side) * this.standAt;
      animal.awareness = 0;
      this.onNear(animal);
    }
  }

  update(seconds: number): void {
    if (!this.isOpen) return;
    this.wait -= seconds;
    if (this.wait > 0) return;
    this.wait = 0.1;
    const { hunter, wind, clock } = this.world();
    const { animal } = this;
    const set = (id: string, text: string): void => { this.parts[id]!.textContent = text; };
    this.fill.style.transform = `scaleX(${animal.awareness / 100})`;
    set('awareness', animal.awareness.toFixed(0));
    set('mood', animal.mood === 'fleeing' ? `fleeing, ${Math.max(0, animal.hideLeft).toFixed(0)} s left` : `${animal.mood}, ${animal.pose}`);
    set('goal', animal instanceof Roamer && animal.goal ? `${animal.goal.name} (${animal.need})` : 'nowhere yet');
    if (animal instanceof Rabbit) set('goal', { lawn: 'its lawn', patch: 'its other lawn', form: 'tall grass, to rest' }[animal.place]);
    if (animal instanceof Squirrel) set('goal', animal.up > 0 ? `up its tree, ${animal.up.toFixed(1)} m` : animal.foraging ? 'under its tree' : 'its tree');
    if (animal instanceof Skunk) set('goal', ['', 'warning you: stamping', 'warning you: tail up', 'taking aim'][animal.stage] || { bed: 'its bed by a rock', evening: 'its evening digging', morning: 'its morning digging' }[placeAt(clock.hour)]);
    if (animal instanceof Bear && animal.stand !== 'none') set('goal', `${{ warning: 'warning you', bluff: 'bluffing', faceOff: 'watching you', charge: 'charging' }[animal.stand]}, temper ${animal.temper.toFixed(0)}`);
    set('away', `${distance(animal, hunter).toFixed(0)} m`);
    set('sight', `+${animal.feels.sight.toFixed(1)} a second`);
    set('sound', `+${animal.feels.sound.toFixed(0)} a second`);
    set('scent', `+${animal.feels.scent.toFixed(0)} a breath`);
    set('body', animal.hits.length ? `${animal.life}, ${animal.hits.join(', ')}` : animal.life);
    set('wind', `${wind.speed.toFixed(1)} m/s`);
    const places = animal instanceof Roamer ? animal.places : [];
    this.root.querySelector('ul')!.replaceChildren(...places.map((s) => {
      const line = document.createElement('li');
      for (const text of [s.name, String(animal.memory?.scaresAt(s) ?? 0)]) line.append(Object.assign(document.createElement('span'), { textContent: text }));
      return line;
    }));
    const others = (animal.memory?.places ?? []).filter((p) => places.every((s) => distance(s, p) > tuning.memory.placeRadius)).length;
    set('elsewhere', others ? `And ${others} away from its usual places` : '');
    for (const b of this.root.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.kind === this.kind));
    for (const part of this.root.querySelectorAll<HTMLElement>('[data-memory]')) part.hidden = !animal.memory;
    this.root.querySelector<HTMLElement>('[data-forgets]')!.hidden = Boolean(animal.memory);
    this.root.querySelector<HTMLElement>('[data-do=near]')!.textContent = `Stand ${this.standAt} m away`;
    this.root.querySelector<HTMLElement>('[data-do=rain]')!.textContent = this.world().weather.rain > 0.3 ? 'Stop the rain' : 'Make it rain';
    this.root.querySelector<HTMLElement>('[data-do=turn]')!.textContent = clock.isNight ? 'Skip to dawn' : 'Skip to night';
  }
}
