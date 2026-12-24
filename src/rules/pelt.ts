import { tuning } from '../settings/tuning';
import { clamp } from './maths';
import type { Organ } from './body';

export type Stars = 1 | 2 | 3;
const vital = (o: Organ): boolean => o === 'heart' || o === 'lungs';

const named: Record<Organ, string> = {
  heart: 'the heart', lungs: 'the lungs', spine: 'the spine', liver: 'the liver', muscle: 'muscle',
};

/** Stars for the pelt, with the reason in words. A finishing shot is not counted. */
export function rate(hits: readonly Organ[]): { stars: Stars; why: string } {
  const clean = hits.some(vital);
  const [first] = hits;
  if (hits.length === 1 && clean) return { stars: 3, why: `One clean arrow through ${named[first!]}.` };
  if (hits.length === 1 && first !== 'muscle') return { stars: 2, why: `One arrow, but it hit ${named[first!]} instead of the heart or lungs.` };
  if (hits.length === 2 && clean) return { stars: 2, why: 'It took a second arrow, which cost the pelt a star.' };
  if (hits.length === 1) return { stars: 1, why: 'The only arrow hit muscle, which tore the hide.' };
  return { stars: 1, why: clean ? `${hits.length} arrows left too many holes.` : 'None of the arrows reached the heart or lungs.' };
}

/** Fresh pelts are worth most. */
export const freshness = (hours: number): number =>
  clamp(1 - Math.max(0, hours) * tuning.pelt.freshLossPerHour, tuning.pelt.leastFresh, 1);

export interface Worth { base: number; rarity: number; stars: Stars; size: number; fresh: number }

export const price = ({ base, rarity, stars, size, fresh }: Worth): number =>
  Math.round(base * rarity * tuning.pelt.quality[stars]! * size * fresh * 100) / 100;
