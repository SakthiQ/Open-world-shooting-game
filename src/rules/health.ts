import { tuning } from '../settings/tuning';

const { health } = tuning;

/** How badly the hunter is hurt, and what they can do about it. */
export class Health {
  points: number = health.full;
  bandages: number = health.bandages;
  /** 0 to 1 while putting on a bandage. */
  wrapping = 0;

  /** True once nothing is left. */
  get gone(): boolean { return this.points <= 0; }
  get canWrap(): boolean { return this.bandages > 0 && this.points < health.full && !this.gone; }

  hurt(damage: number): void {
    this.points = Math.max(0, this.points - damage);
    this.wrapping = 0;
  }

  /** Slowly wears you down, but never past the limit, and never to nothing. */
  weaken(by: number, limit: number): void {
    if (this.points > limit) this.points = Math.max(limit, this.points - by);
  }

  /** Bandaging takes both hands and a few still seconds. True at the moment one goes on. */
  tick(seconds: number, wrap: boolean): boolean {
    if (!wrap || !this.canWrap) { this.wrapping = Math.max(0, this.wrapping - seconds); return false; }
    this.wrapping += seconds / health.bandageSeconds;
    if (this.wrapping < 1) return false;
    this.wrapping = 0;
    this.bandages--;
    this.points = Math.min(health.full, this.points + health.bandage);
    return true;
  }

  /** A night's sleep somewhere safe, with fresh bandages. */
  rest(): void {
    this.points = health.full;
    this.bandages = Math.max(this.bandages, health.bandages);
    this.wrapping = 0;
  }
}
