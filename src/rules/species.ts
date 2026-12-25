import { tuning } from '../settings/tuning';
import { deerAnatomy, rabbitAnatomy, skunkAnatomy, squirrelAnatomy, type Anatomy } from './body';

/** Every kind of animal in the valley. A new one starts with its name here. */
export type Kind = 'deer' | 'rabbit' | 'squirrel' | 'skunk';

/** The numbers every kind of animal needs. They live in tuning.ts. */
export interface Ways {
  notices: { sight: number; sound: number; scent: number };
  frail: { run: number; time: number; survives: number };
  tellWithin: number;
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
  /** How it gets about when nothing is chasing it. */
  gait: string;
  /** Small enough to carry off whole, so nothing is left lying there. */
  pocket: boolean;
  /** The shape its feet leave, and whether one mark stands for all four of them. */
  mark: 'hoof' | 'hop' | 'bound' | 'paw';
  together: boolean;
  /** What a print says about the animal that left it. */
  weight: (size: number) => string;
}

export const species: Record<Kind, Species> = {
  deer: {
    kind: 'deer', name: 'Whitetail deer', short: 'Deer', ways: tuning.deer, anatomy: deerAnatomy,
    gait: 'Walking', pocket: false, mark: 'hoof', together: false,
    weight: (size) => (size > 1.12 ? 'Deep, a heavy buck' : size > 0.98 ? 'A good-sized buck' : 'Shallow, a light buck'),
  },
  rabbit: {
    kind: 'rabbit', name: 'Rabbit', short: 'Rabbit', ways: tuning.rabbit, anatomy: rabbitAnatomy,
    gait: 'Hopping', pocket: true, mark: 'hop', together: true,
    weight: (size) => (size > 1.06 ? 'A big rabbit' : size > 0.95 ? 'A rabbit' : 'A small rabbit'),
  },
  squirrel: {
    kind: 'squirrel', name: 'Squirrel', short: 'Squirrel', ways: tuning.squirrel, anatomy: squirrelAnatomy,
    gait: 'Bounding', pocket: true, mark: 'bound', together: true,
    weight: (size) => (size > 1.06 ? 'A big squirrel' : size > 0.96 ? 'A squirrel' : 'A small squirrel'),
  },
  skunk: {
    kind: 'skunk', name: 'Skunk', short: 'Skunk', ways: tuning.skunk, anatomy: skunkAnatomy,
    gait: 'Waddling', pocket: true, mark: 'paw', together: false,
    weight: (size) => (size > 1.07 ? 'A big skunk' : size > 0.95 ? 'A skunk, claws showing' : 'A small skunk'),
  },
};
