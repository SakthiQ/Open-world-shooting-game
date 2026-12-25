import { tuning } from '../settings/tuning';
import { directionTo, distance, radians, turn, type Point } from './maths';

/** What a sense needs to know about the person being sensed. */
export interface Presence extends Point {
  crouched: boolean;
  moving: boolean;
  inTallGrass: boolean;
  /** How far away the hunter can be heard right now. */
  noise: number;
  running?: boolean;
  /** How many times stronger than usual they smell. */
  stink?: number;
}

export interface Air { direction: number; speed: number; /** 0 to 1. Rain washes scent out of the air. */ rain?: number }

const { sight, smell } = tuning.senses;

/** A wary animal notices from further away, but only up to a limit. */
const noFurther = (wider: number, usual: number, wary: number): number =>
  wary > 1 ? Math.max(usual, Math.min(wider, tuning.hurt.waryLimit)) : wider;

/** Awareness gained per second from seeing the hunter. */
export function sightGain(
  animal: Point, facing: number, hunter: Presence, night: boolean, clearView: boolean, wary = 1,
): number {
  if (!clearView) return 0;
  if (hunter.inTallGrass && hunter.crouched && !hunter.moving) return 0;
  const offCentre = Math.abs(turn(facing, directionTo(animal, hunter)));
  if (offCentre > Math.PI - radians(sight.blindAngle) / 2) return 0;

  const reach = (night ? sight.nightDistance : 1) * wary;
  const away = distance(animal, hunter);
  const band = sight.bands.find((b) => away <= noFurther(b.within * reach, b.within, wary));
  if (!band) return 0;
  if (!hunter.crouched) return band.gain;
  return band.gain * (hunter.inTallGrass ? sight.creepingInTallGrass : sight.crouched);
}

/** Awareness gained per second from hearing the hunter. */
export const hearingGain = (animal: Point, hunter: Presence, wary = 1): number =>
  distance(animal, hunter) < noFurther(hunter.noise * wary, hunter.noise, wary) ? tuning.senses.hearing.gain : 0;

export const scentReach = (wind: Air): number =>
  (1 - (wind.rain ?? 0) * (1 - tuning.rain.smelled)) * (wind.speed < smell.calmWind ? smell.reach : smell.reach + smell.reachPerWind * wind.speed);

/** Awareness gained from one breath of air at this spot. */
export function scentPerBreath(animal: Point, hunter: Point & { stink?: number }, wind: Air, nose = 1): number {
  const away = distance(animal, hunter);
  const reach = scentReach(wind) * nose * (hunter.stink ?? 1);
  if (away > reach) return 0;
  if (wind.speed >= smell.calmWind && away > 0.5) {
    const offWind = Math.abs(turn(wind.direction, directionTo(hunter, animal)));
    if (offWind > radians(smell.coneAngle) / 2) return 0;
  }
  return smell.perBreath * (away > reach / 2 ? smell.fartherHalf : 1);
}
