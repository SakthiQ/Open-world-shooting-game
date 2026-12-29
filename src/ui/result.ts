import type { Organ } from '../rules/body';
import type { Pack } from '../rules/pack';
import type { Meat } from '../rules/food';
import type { Harvest } from '../rules/world';
import { find } from './hud';

const star = '<path d="M16 3.6l3.7 8 8.7 1-6.5 5.9 1.8 8.6-7.7-4.3-7.7 4.3 1.8-8.6-6.5-5.9 8.7-1z"/>';
const titles = { 3: 'A pristine pelt', 2: 'A good pelt', 1: 'A damaged pelt' };
const looked: Record<Organ, string> = {
  heart: 'The blood was heavy and dark red. That means the heart.',
  lungs: 'The blood was bright and full of bubbles. That means the lungs.',
  liver: 'The blood was dark, in steady drops. That means the liver.',
  spine: 'There was little blood, all in one place. That means the spine.',
  muscle: 'The blood was thin and far apart. That means muscle.',
};
export const dollars = (n: number): string => `$${n.toFixed(2)}`;

const meals = (n: number): string => (n === 1 ? '1 meal' : `${n} meals`);
/** What became of the meat. */
function cutUp({ taken, ruined, left }: Meat): string {
  if (taken + left === 0) return 'The meat had already gone bad.';
  const spoiled = ruined ? ` The shot spoiled ${ruined} more.` : '';
  if (taken === 0) return `You cannot carry any more meat, so you left ${meals(left)} behind.${spoiled}`;
  return `You cut ${meals(taken)} of meat. Cook it at your campfire within a day.${spoiled}${left ? ` You could not carry the last ${left}.` : ''}`;
}

/** The card at the end of a hunt. It explains the stars, so the next hunt can go better. */
export class Result {
  /** Goes back to the same day. */
  onKeep: () => void = () => {};
  private readonly dialog = find<HTMLDialogElement>('#result');

  constructor() {
    find('#keep').addEventListener('click', () => { this.dialog.close(); this.onKeep(); });
    // Escape carries on, which loses nothing.
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.dialog.close(); this.onKeep(); });
  }

  get isOpen(): boolean { return this.dialog.open; }

  show(h: Harvest, pack: Pack): void {
    find('#resultTitle').textContent = titles[h.stars];
    const stars = find('#stars');
    stars.setAttribute('role', 'img');
    stars.setAttribute('aria-label', `${h.stars} of 3 stars`);
    stars.innerHTML = [1, 2, 3].map((n) => `<svg viewBox="0 0 32 32" class="${n <= h.stars ? 'on' : 'off'}">${star}</svg>`).join('');
    find('#why').textContent = h.why;
    find('#showed').textContent = looked[h.hits[0] ?? 'muscle'];

    const quality = { 1: '0.4', 2: '1.0', 3: '1.5' }[h.stars];
    const rows: [string, string][] = [
      [h.animal, dollars(h.base)],
      [`${h.stars} ${h.stars === 1 ? 'star' : 'stars'}`, `× ${quality}`],
      ['Size', `× ${h.size.toFixed(1)}`],
      ['Freshness', `× ${h.fresh.toFixed(2)}`],
    ];
    find('#worth').replaceChildren(...rows.map(([name, value]) => {
      const row = document.createElement('tr');
      const head = document.createElement('th');
      head.scope = 'row';
      head.textContent = name;
      row.append(head);
      row.insertCell().textContent = value;
      return row;
    }));
    find('#pays').textContent = dollars(h.pays);
    find('#meat').textContent = cutUp(h.meat);
    const took = h.minutes < 1 ? 'less than a minute' : h.minutes < 1.5 ? 'about a minute' : `about ${Math.round(h.minutes)} minutes`;
    find('#earned').textContent = `Found ${took} after the shot. ${pack.carried.length === 1 ? 'You are carrying this pelt.' : `You are carrying ${pack.carried.length} pelts, worth ${dollars(pack.carriedWorth)}.`} Sleep at camp to sell ${pack.carried.length === 1 ? 'it' : 'them'}.${pack.money ? ` You have ${dollars(pack.money)} saved.` : ''}`;
    this.dialog.showModal();
    this.dialog.focus();
  }
}
