import { tuning } from '../settings/tuning';

export type Mode = 'hunt' | 'stalk';

export class Clock {
  /** Game hours since midnight on day 1. Below zero before the game begins. */
  total: number;
  /** Real seconds in one game hour. */
  readonly hourSeconds: number;

  constructor(mode: Mode = 'stalk', total: number = tuning.clock.startHour) {
    this.hourSeconds = tuning.clock.daySeconds[mode] / 24;
    this.total = total;
  }

  tick(seconds: number): void { this.total += seconds / this.hourSeconds; }

  get day(): number { return Math.floor(this.total / 24) + 1; }
  get hour(): number { return ((this.total % 24) + 24) % 24; }
  get isNight(): boolean { return isNight(this.hour); }

  get label(): string {
    const minutes = Math.floor(this.hour * 60);
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }
}

export const isNight = (hour: number): boolean => hour >= tuning.clock.nightStarts || hour < tuning.clock.nightEnds;
