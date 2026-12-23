import type { Quality } from '../settings/quality';
import { find } from './hud';

interface Choices { quality: Quality; sound: boolean; arrow: boolean }

const key = 'wilderness-trail-settings';

function load(): Choices {
  const usual: Choices = { quality: 'medium', sound: true, arrow: true };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Choices>;
    if (saved.quality && !['low', 'medium', 'high'].includes(saved.quality)) delete saved.quality;
    return { ...usual, ...saved };
  } catch { return usual; }
}

/** The start and pause screen. */
export class Menu {
  readonly choices = load();
  onPlay: () => void = () => {};
  onChange: () => void = () => {};
  private readonly dialog = find<HTMLDialogElement>('#menu');
  private readonly play = find<HTMLButtonElement>('#play');
  private readonly goal = find('#goal');
  private started = false;

  constructor() {
    const sound = find<HTMLInputElement>('#soundOn');
    const arrow = find<HTMLInputElement>('#arrowOn');
    const quality = [...document.querySelectorAll<HTMLInputElement>('input[name=quality]')];
    sound.checked = this.choices.sound;
    arrow.checked = this.choices.arrow;
    for (const q of quality) q.checked = q.value === this.choices.quality;
    this.dialog.addEventListener('change', () => {
      this.choices.sound = sound.checked;
      this.choices.arrow = arrow.checked;
      this.choices.quality = (quality.find((q) => q.checked)?.value ?? 'medium') as Quality;
      try { localStorage.setItem(key, JSON.stringify(this.choices)); } catch { /* Settings then last until the page closes. */ }
      this.onChange();
    });
    this.play.addEventListener('click', () => this.close());
    this.dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (this.started) this.close();
    });
    find<HTMLElement>('#noKeyboard').hidden = matchMedia('(any-pointer: fine)').matches;
  }

  get isOpen(): boolean { return this.dialog.open; }

  open(): void {
    if (this.dialog.open) return;
    this.goal.textContent = this.started
      ? 'Paused. The deer is waiting where you left it.'
      : 'Get within 10 metres of the deer without scaring it. You have no weapon yet, only patience.';
    this.play.textContent = this.started ? 'Keep stalking' : 'Enter the meadow';
    this.dialog.showModal();
    this.dialog.focus();
  }

  private close(): void {
    this.started = true;
    this.dialog.close();
    this.onPlay();
  }
}
