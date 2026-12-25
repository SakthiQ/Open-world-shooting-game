import { tuning } from '../settings/tuning';
import { clamp } from './maths';
import type { Organ } from './body';

export type Stars = 1 | 2 | 3;
const vital = (o: Organ): boolean => o === 'heart' || o === 'lungs';

const named: Record<Organ, string> = {
  heart: 'the heart', lungs: 'the lungs', spine: 'the spine', liver: 'the liver', muscle: 'muscle',
};

/** Stars for the pelt, with the reason in words. A finishing shot is not counted. */
export function rate(hits: readonly Organ[], { shot = false, tooStrong = 0 } = {}): { stars: Stars; why: string } {
  const { stars, why } = clean(hits, shot ? 'shot' : 'arrow');
  const lost = tooStrong < tuning.pelt.tooStrongBy ? 0 : tooStrong === tuning.pelt.tooStrongBy ? 1 : 2;
  if (lost === 0) return { stars, why };
  return { stars: Math.max(1, stars - lost) as Stars, why: `${why} The rifle is too strong for an animal this small, and tore the pelt.` };
}

function clean(hits: readonly Organ[], one: 'shot' | 'arrow'): { stars: Stars; why: string } {
  const inside = hits.some(vital);
  const [first] = hits;
  const One = one === 'shot' ? 'One shot' : 'One arrow';
  if (hits.length === 1 && inside) return { stars: 3, why: `One clean ${one} through ${named[first!]}.` };
  if (hits.length === 1 && first !== 'muscle') return { stars: 2, why: `${One}, but it hit ${named[first!]} instead of the heart or lungs.` };
  if (hits.length === 2 && inside) return { stars: 2, why: `It took a second ${one}, which cost the pelt a star.` };
  if (hits.length === 1) return { stars: 1, why: `The only ${one} hit muscle, which tore the hide.` };
  return { stars: 1, why: inside ? `${hits.length} ${one}s left too many holes.` : `None of the ${one}s reached the heart or lungs.` };
}

/** Fresh pelts are worth most. */
export const freshness = (hours: number): number =>
  clamp(1 - Math.max(0, hours) * tuning.pelt.freshLossPerHour, tuning.pelt.leastFresh, 1);

export interface Worth { base: number; rarity: number; stars: Stars; size: number; fresh: number }

export const price = ({ base, rarity, stars, size, fresh }: Worth): number =>
  Math.round(base * rarity * tuning.pelt.quality[stars]! * size * fresh * 100) / 100;
