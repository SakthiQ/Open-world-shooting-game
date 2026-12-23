import { tuning } from '../settings/tuning';

export class Clock {
  /** Game hours since midnight on day 1. */
  private total: number = tuning.clock.startHour;

  tick(seconds: number): void { this.total += (seconds / tuning.clock.daySeconds) * 24; }

  get day(): number { return Math.floor(this.total / 24) + 1; }
  get hour(): number { return this.total % 24; }
  get isNight(): boolean { return isNight(this.hour); }

  get label(): string {
    const minutes = Math.floor(this.hour * 60);
    const two = (n: number): string => String(n).padStart(2, '0');
    return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
  }
}

export const isNight = (hour: number): boolean => hour >= tuning.clock.nightStarts || hour < tuning.clock.nightEnds;
export const secondsPerHour = (): number => tuning.clock.daySeconds / 24;
