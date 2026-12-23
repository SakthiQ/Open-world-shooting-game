import { tuning } from '../settings/tuning';
import { directionTo, distance, radians, turn, type Point } from './maths';

/** What a sense needs to know about the person being sensed. */
export interface Presence extends Point {
  crouched: boolean;
  moving: boolean;
  inTallGrass: boolean;
  /** How far away the hunter can be heard right now. */
  noise: number;
}

export interface Air { direction: number; speed: number }

const { sight, smell } = tuning.senses;

/** Awareness gained per second from seeing the hunter. */
export function sightGain(
  animal: Point, facing: number, hunter: Presence, night: boolean, clearView: boolean,
): number {
  if (!clearView) return 0;
  if (hunter.inTallGrass && hunter.crouched && !hunter.moving) return 0;
  const offCentre = Math.abs(turn(facing, directionTo(animal, hunter)));
  if (offCentre > Math.PI - radians(sight.blindAngle) / 2) return 0;

  const reach = night ? sight.nightDistance : 1;
  const away = distance(animal, hunter);
  const band = sight.bands.find((b) => away <= b.within * reach);
  if (!band) return 0;
  if (!hunter.crouched) return band.gain;
  return band.gain * (hunter.inTallGrass ? sight.creepingInTallGrass : sight.crouched);
}

/** Awareness gained per second from hearing the hunter. */
export const hearingGain = (animal: Point, hunter: Presence): number =>
  distance(animal, hunter) < hunter.noise ? tuning.senses.hearing.gain : 0;

export const scentReach = (wind: Air): number =>
  wind.speed < smell.calmWind ? smell.reach : smell.reach + smell.reachPerWind * wind.speed;

/** Awareness gained from one breath of air at this spot. */
export function scentPerBreath(animal: Point, hunter: Point, wind: Air): number {
  const away = distance(animal, hunter);
  const reach = scentReach(wind);
  if (away > reach) return 0;
  if (wind.speed >= smell.calmWind && away > 0.5) {
    const offWind = Math.abs(turn(wind.direction, directionTo(hunter, animal)));
    if (offWind > radians(smell.coneAngle) / 2) return 0;
  }
  return smell.perBreath * (away > reach / 2 ? smell.fartherHalf : 1);
}
