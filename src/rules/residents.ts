import { tuning } from '../settings/tuning';
import type { Animal } from './animal';
import { Bear, Cub } from './bear';
import { Deer } from './deer';
import { mix } from './maths';
import { dens, oldPines, spots, warrens } from './meadow';
import { Rabbit } from './rabbit';
import { Skunk } from './skunk';
import { Squirrel } from './squirrel';

const [deer, rabbits, squirrels, skunks, oldBear, mother, cub] = [0, 1, 11, 21, 31, 32, 33] as const;

/** The number of every home in the meadow. Each belongs to one animal at a time. */
export const homes: readonly number[] = [
  deer, ...warrens.map((_, i) => rabbits + i), ...oldPines.map((_, i) => squirrels + i), ...dens.map((_, i) => skunks + i), oldBear, mother, cub,
];
export const cubHome = cub;
export const motherHome = mother;

/** Makes the animal that lives in a home. The cub needs its mother to be there first. */
export function moveIn(home: number, random: () => number, animals: readonly Animal[]): Animal {
  const animal = make(home, random, animals);
  animal.homeNumber = home;
  return animal;
}

function make(home: number, random: () => number, animals: readonly Animal[]): Animal {
  if (home === deer) {
    const { x, z } = spots.find((s) => s.need === 'food')!;
    return new Deer(x, z, random, mix(...tuning.deer.sizes, random()));
  }
  if (home === oldBear) return new Bear('old', random);
  if (home === mother) return new Bear('mother', random);
  if (home === cub) return new Cub(animals.find((a) => a.homeNumber === mother) as Bear, random);
  if (home >= skunks) return new Skunk(dens[home - skunks]!, random);
  if (home >= squirrels) return new Squirrel(oldPines[home - squirrels]!, random);
  return new Rabbit(warrens[home - rabbits]!, random);
}
