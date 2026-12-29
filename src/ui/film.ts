import { frameOf, type Frame, type Shot } from '../graphics/film';
import { find } from './hud';

const fade = 0.7;

/** Plays a film: which shot is on, its words, and the fades between shots. */
export class Film {
  private shots: readonly Shot[] = [];
  private nth = 0;
  private time = 0;
  private onEnd: () => void = () => {};
  private readonly screen = find<HTMLElement>('#film');
  private readonly dark = find<HTMLElement>('#filmDark');
  private readonly title = find('#filmTitle');
  private readonly words = find('#filmWords');

  constructor(private readonly still: boolean) {
    find('#filmSkip').addEventListener('click', () => this.end());
    addEventListener('keydown', (e) => {
      if (!this.playing || e.repeat) return;
      if (e.code === 'Escape') { e.preventDefault(); this.end(); }
      // Space and Enter go to the next picture, unless the skip button has them.
      else if ((e.code === 'Space' || e.code === 'Enter') && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); this.cut(); }
    });
  }

  get playing(): boolean { return this.shots.length > 0; }

  play(shots: readonly Shot[], onEnd: () => void): void {
    this.shots = shots;
    this.nth = -1;
    this.onEnd = onEnd;
    this.screen.hidden = false;
    this.cut();
  }

  /** Moves the film on, and says what the camera sees. */
  update(seconds: number): Frame | undefined {
    if (!this.playing) return undefined;
    this.time += seconds;
    let shot = this.shots[this.nth]!;
    if (this.time > shot.seconds) {
      this.cut();
      if (!this.playing) return undefined;
      shot = this.shots[this.nth]!;
    }
    this.dark.style.opacity = String(Math.max(0, 1 - this.time / fade, 1 - (shot.seconds - this.time) / fade));
    return frameOf(shot, this.time, seconds, this.still);
  }

  private cut(): void {
    this.time = 0;
    const shot = this.shots[++this.nth];
    if (!shot) { this.end(); return; }
    this.title.textContent = shot.title ?? '';
    this.words.textContent = shot.words;
  }

  private end(): void {
    if (!this.playing) return;
    this.shots = [];
    this.screen.hidden = true;
    this.onEnd();
  }
}
