import type { Mode } from '../rules/clock';
import type { Quality } from '../settings/quality';
import { find } from './hud';

interface Choices { mode: Mode; quality: Quality; sound: boolean; arrow: boolean; map: boolean }

const key = 'wilderness-trail-settings';

function load(): Choices {
  const usual: Choices = { mode: 'hunt', quality: 'medium', sound: true, arrow: true, map: true };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Choices>;
    if (saved.quality && !['low', 'medium', 'high'].includes(saved.quality)) delete saved.quality;
    if (saved.mode && !['hunt', 'stalk'].includes(saved.mode)) delete saved.mode;
    return { ...usual, ...saved };
  } catch { return usual; }
}

/** The start and pause screen. */
export class Menu {
  readonly choices = load();
  onPlay: () => void = () => {};
  onChange: () => void = () => {};
  /** Erases the hunt and begins another. */
  onFresh: () => void = () => {};
  /** Plays the opening once more. */
  onFilm: () => void = () => {};
  /** Where the hunt stands, for coming back to it. */
  standing: () => string = () => '';
  private readonly dialog = find<HTMLDialogElement>('#menu');
  private readonly play = find<HTMLButtonElement>('#play');
  private readonly goal = find('#goal');
  /** What you can go back to. */
  private readonly going = new Set<Mode>();

  constructor() {
    const sound = find<HTMLInputElement>('#soundOn');
    const arrow = find<HTMLInputElement>('#arrowOn');
    const map = find<HTMLInputElement>('#mapOn');
    map.checked = this.choices.map;
    const quality = [...document.querySelectorAll<HTMLInputElement>('input[name=quality]')];
    sound.checked = this.choices.sound;
    arrow.checked = this.choices.arrow;
    const mode = [...document.querySelectorAll<HTMLInputElement>('input[name=mode]')];
    for (const q of quality) q.checked = q.value === this.choices.quality;
    for (const m of mode) m.checked = m.value === this.choices.mode;
    this.dialog.addEventListener('change', () => {
      this.choices.sound = sound.checked;
      this.choices.arrow = arrow.checked;
      this.choices.map = map.checked;
      this.choices.quality = (quality.find((q) => q.checked)?.value ?? 'medium') as Quality;
      this.choices.mode = (mode.find((m) => m.checked)?.value ?? 'hunt') as Mode;
      this.describe();
      try { localStorage.setItem(key, JSON.stringify(this.choices)); } catch { /* Settings then last until the page closes. */ }
      this.onChange();
    });
    this.play.addEventListener('click', () => this.close());
    find('#again-film').addEventListener('click', () => { this.going.add('hunt'); this.dialog.close(); this.onFilm(); });
    find('#fresh').addEventListener('click', () => { this.ask(true); find<HTMLElement>('#freshNo').focus(); });
    find('#freshNo').addEventListener('click', () => { this.ask(false); this.play.focus(); });
    find('#freshYes').addEventListener('click', () => { this.note(''); this.onFresh(); this.close(); });
    this.dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (this.going.has(this.choices.mode)) this.close();
    });
    find<HTMLElement>('#noKeyboard').hidden = matchMedia('(any-pointer: fine)').matches;
  }

  get isOpen(): boolean { return this.dialog.open; }

  /** There is a hunt from last time to go back to. */
  welcomeBack(): void { this.going.add('hunt'); }

  /** Something the player should know. Empty takes it away. */
  note(text: string): void {
    find('#note').textContent = text;
    find<HTMLElement>('#note').hidden = !text;
  }

  /** Swaps the New game button for the question, so nothing is erased by one slip. */
  private ask(on: boolean): void {
    const hunting = this.choices.mode === 'hunt' && this.going.has('hunt');
    find<HTMLElement>('#sure').hidden = !on;
    find<HTMLElement>('#fresh').hidden = find<HTMLElement>('#again-film').hidden = on || !hunting;
  }

  open(): void {
    if (this.dialog.open) return;
    this.describe();
    this.dialog.showModal();
    this.dialog.focus();
  }

  /** The words that depend on what is being played. */
  private describe(): void {
    const { mode } = this.choices;
    const paused = this.going.has(mode);
    this.goal.textContent = paused ? mode === 'hunt' ? this.standing() : 'Paused. The deer is waiting where you left it.'
      : mode === 'hunt' ? 'October 1908. Your brother Tom vanished in this valley. Find his trail, and hunt to stay alive.'
        : 'A small test with no story and no bow. Get within 10 metres of the deer without scaring it.';
    find('#advice').textContent = mode === 'hunt'
      ? 'Keep the wind in your face. Arrows drop with distance, so stay under 30 metres for a deer and 12 for anything small. Aim just behind the front leg. Carry pelts back to camp and sleep to sell them. Cook your meat at the fire there. A trader stops there each morning.'
      : 'It can see, hear and smell you. Crouch in the tall grass, move slowly, and keep the wind in your face.';
    this.play.textContent = paused ? (mode === 'hunt' ? 'Keep hunting' : 'Keep stalking') : mode === 'hunt' ? 'Begin' : 'Enter the meadow';
    this.ask(false);
    for (const part of document.querySelectorAll<HTMLElement>('[data-hunt]')) part.hidden = mode !== 'hunt';
  }

  private close(): void {
    // A hunt waits for you. A stalk test does not.
    this.going.delete('stalk');
    this.going.add(this.choices.mode);
    this.dialog.close();
    this.onPlay();
  }
}
