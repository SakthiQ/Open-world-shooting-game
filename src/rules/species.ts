import { tuning } from '../settings/tuning';
import { deerAnatomy, type Anatomy } from './body';

/** Every kind of animal in the valley. A new one starts with its name here. */
export type Kind = 'deer';

/** The numbers every kind of animal needs. They live in tuning.ts. */
export interface Ways {
  eye: number; girth: number; middle: number; top: number;
  peltBase: number;
  sizes: readonly [number, number];
  tracks: {
    stride: number; shuffle: number; bound: number; length: number; apart: number;
    droppingHours: number; droppingBehind: number; droppingSize: number;
  };
  walkSpeed: number; grazeSpeed: number; fleeSpeed: number;
  curiousAt: number; alarmedAt: number; fleeAt: number;
  hideHours: number; afterHiding: number;
}

export interface Species {
  kind: Kind;
  /** Its full name, and what the hunter calls it for short. */
  name: string;
  short: string;
  ways: Ways;
  anatomy: Anatomy;
  /** What a print says about the animal that left it. */
  weight: (size: number) => string;
}

export const species: Record<Kind, Species> = {
  deer: {
    kind: 'deer', name: 'Whitetail deer', short: 'Deer', ways: tuning.deer, anatomy: deerAnatomy,
    weight: (size) => (size > 1.12 ? 'Deep, a heavy buck' : size > 0.98 ? 'A good-sized buck' : 'Shallow, a light buck'),
  },
};
