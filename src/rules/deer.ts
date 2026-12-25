import { tuning } from '../settings/tuning';
import type { Surroundings } from './animal';
import { spots, type Need, type Spot } from './meadow';
import { Memory } from './memory';
import { needAt as needThen, Roamer, type Day } from './roamer';
import { species } from './species';

export type { Surroundings };

/** What it wants through the day. Night visits give it a safe time to use a place it fears. */
const day: Day = [
  { from: 0.5, need: 'water' },
  { from: 5.5, need: 'food' },
  { from: 9.5, need: 'bed' },
  { from: 15, need: 'water' },
  { from: 20, need: 'food' },
];

export const needAt = (hour: number): Need => needThen(hour, day);

/** The whitetail. Everything it does is shared with other large animals, except where and when. */
export class Deer extends Roamer {
  override readonly memory = new Memory();

  constructor(x: number, z: number, random: () => number, size = 1, places: readonly Spot[] = spots) {
    super(species.deer, { x, z }, random, size, { day, spots: places, ways: tuning.deer });
  }
}
