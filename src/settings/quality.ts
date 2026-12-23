import type { GrassDetail } from '../graphics/grass';

export type Quality = 'low' | 'medium' | 'high';

export interface Detail { grass: GrassDetail; sharpness: number; shadows: boolean }

/** Low is the fallback from the build plan: grass to 40 m, with fewer blades. */
export const qualities: Record<Quality, Detail> = {
  low: { grass: { reach: 40, tuftsPerMetre: 8 }, sharpness: 1, shadows: false },
  medium: { grass: { reach: 52, tuftsPerMetre: 14 }, sharpness: 1.25, shadows: true },
  high: { grass: { reach: 62, tuftsPerMetre: 20 }, sharpness: 1.5, shadows: true },
};
