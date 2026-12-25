import { tuning } from '../settings/tuning';
import { clamp } from './maths';

const { rifle } = tuning;

/** A bolt-action rifle with a scope. Precise and far-reaching, but one shot empties the area. */
export class Rifle {
  owned = false;
  loaded = 0;
  spare = 0;
  /** Seconds until the bolt has been worked and it can fire again. */
  bolt = 0;
  /** 0 to 1 while pushing in one cartridge. */
  loading = 0;
  /** Seconds spent aiming without a break. The longer, the steadier. */
  aimed = 0;
  private pulled = false;

  get ready(): boolean { return this.owned && this.loaded > 0 && this.bolt <= 0 && this.loading === 0; }
  get canLoad(): boolean { return this.owned && this.spare > 0 && this.loaded < rifle.holds; }

  /** What the trader hands over. */
  buy(): void {
    this.owned = true;
    this.loaded = rifle.holds;
    this.spare += rifle.comesWith - rifle.holds;
  }

  /** True at the moment it fires. One shot for each pull of the trigger. */
  tick(seconds: number, trigger: boolean, aim: boolean, load: boolean): 'fired' | 'empty' | 'loaded' | undefined {
    const fresh = trigger && !this.pulled;
    this.pulled = trigger;
    this.bolt = Math.max(0, this.bolt - seconds);
    this.aimed = aim && this.bolt <= 0 ? this.aimed + seconds : 0;
    if (fresh && this.ready) {
      this.loaded--;
      this.bolt = rifle.boltSeconds;
      this.aimed = 0;
      return 'fired';
    }
    // Pulling the trigger stops you loading, so you are never stuck with a bear coming.
    if (fresh) { this.loading = 0; if (this.loaded === 0) return 'empty'; }
    if (!load || !this.canLoad || this.bolt > 0) { this.loading = 0; return undefined; }
    this.loading += seconds / rifle.loadSeconds;
    if (this.loading < 1) return undefined;
    this.loading = 0;
    this.spare--;
    this.loaded++;
    return 'loaded';
  }

  /** How far the aim wanders, in radians. Crouching, standing still and taking your time all help. */
  unsteady(moving: boolean, crouched: boolean, aim: boolean): number {
    if (!aim) return rifle.fromTheHip;
    const settled = clamp(this.aimed / rifle.steadyAfter, 0, 1);
    const best = moving ? rifle.sway.moving : crouched ? rifle.sway.crouched : rifle.sway.standing;
    return best * (3 - 2 * settled);
  }
}

/** How far up the bullet leaves, so it crosses the aiming point at the sighted distance. */
export const rifleLift = Math.atan((tuning.bow.gravity * rifle.sightedAt) / (2 * rifle.speed ** 2));
