import type { Point } from '../rules/maths';
import { directionTo, mix, smoothstep } from '../rules/maths';
import { camp, creekAt, groundAt } from '../rules/meadow';
import { pages } from '../rules/story';

interface Place extends Point { up: number }
/** Somebody in a shot. Walks from one place to another, or stands where they are. */
interface Actor { who: 'wren' | 'stranger'; from: Point; to?: Point; facing?: number }
export interface Shot {
  seconds: number;
  hour: number;
  mist?: number;
  /** Where the camera starts and ends, in metres above the ground. */
  from: Place; to: Place;
  look: Place; lookTo?: Place;
  lens?: number;
  actor?: Actor;
  /** Put the deer here, for a close look. */
  deer?: Point & { heading: number };
  title?: string;
  words: string;
}

const { fire, shelter } = camp;
const marker = pages.forest!;

/** When it is, who you are, how you came here and what you want. */
export const opening: readonly Shot[] = [
  { seconds: 7.5, hour: 6.6, mist: 0.5, from: { x: -70, z: -95, up: 15 }, to: { x: -45, z: -75, up: 11 }, look: { x: 20, z: 60, up: 4 }, lens: 50,
    title: 'Carrow Valley, October 1908', words: 'The last valley the railway has not reached.' },
  { seconds: 8, hour: 18.1, mist: 0.2, from: { x: -14, z: 206, up: 2.2 }, to: { x: -26, z: 224, up: 2 }, look: { x: -48, z: 262, up: 3 }, lens: 48,
    words: 'My brother Tom came here to map it. In his letters he drew every creek, and every animal he met.' },
  { seconds: 7, hour: 21.6, from: { x: fire.x - 4.5, z: fire.z - 5, up: 1.1 }, to: { x: fire.x - 3.4, z: fire.z - 3.8, up: 1 }, look: { x: shelter.x - 0.6, z: shelter.z - 0.8, up: 0.8 }, lens: 46,
    words: 'In August, the letters stopped.' },
  { seconds: 9, hour: 8.2, from: { x: 48, z: -128, up: 1.5 }, to: { x: 42, z: -133, up: 1.7 }, look: { x: 42, z: -137, up: 1.1 }, lookTo: { x: 32, z: -144, up: 1.1 }, lens: 44,
    actor: { who: 'wren', from: { x: 45.5, z: -134 }, to: { x: 34, z: -142.5 } },
    words: 'So I took the train to the end of the line, and walked the last two days.' },
  { seconds: 8, hour: 7.4, mist: 0.35, from: { x: -22, z: 34, up: 1.15 }, to: { x: -23.5, z: 35.2, up: 1.25 }, look: { x: -29, z: 40, up: 1.05 }, lens: 38,
    deer: { x: -29, z: 40, heading: 1.25 },
    words: 'His last letter said the animals here remember you. And that some of them should not exist.' },
  { seconds: 10, hour: 17.9, from: { x: fire.x - 6.5, z: fire.z - 4.5, up: 1.3 }, to: { x: fire.x - 4.6, z: fire.z - 3.4, up: 1.45 }, look: { x: fire.x + 0.4, z: fire.z + 0.6, up: 1 }, lens: 46,
    actor: { who: 'wren', from: { x: fire.x - 1.3, z: fire.z - 1.5 }, facing: directionTo({ x: fire.x - 1.3, z: fire.z - 1.5 }, fire) },
    words: 'I found his camp, his bow and his notebook, but not Tom. My name is Wren Halloran. I am staying until I know what happened to him.' },
];

/** After the last page. */
export const watched: readonly Shot[] = [
  { seconds: 7, hour: 18.2, mist: 0.3, from: { x: marker.x - 5, z: marker.z - 7, up: 1.5 }, to: { x: marker.x - 4, z: marker.z - 5.5, up: 1.6 }, look: { x: marker.x - 0.8, z: marker.z - 0.6, up: 1.1 }, lens: 46,
    actor: { who: 'wren', from: { x: marker.x - 1.1, z: marker.z - 1 }, facing: 0.7 },
    words: 'Elk that died out thirty years ago. If Tom was right, this valley is worth more than any railway.' },
  { seconds: 7, hour: 18.5, mist: 0.45, from: { x: marker.x + 9, z: marker.z + 13, up: 1.9 }, to: { x: marker.x + 8.4, z: marker.z + 12.2, up: 1.9 }, look: { x: marker.x - 1, z: marker.z - 1, up: 1.2 }, lens: 34,
    actor: { who: 'stranger', from: { x: marker.x + 6.2, z: marker.z + 9.4 }, facing: Math.PI + 0.6 },
    words: 'And I was not the only one who had come looking for that book.' },
  { seconds: 7.5, hour: 19, mist: 0.3, from: { x: -40, z: creekAt(-40) - 26, up: 7 }, to: { x: -30, z: creekAt(-30) - 22, up: 9 }, look: { x: 40, z: 150, up: 12 }, lens: 50,
    title: 'End of part one', words: 'Tom’s trail goes on in a later part. Until then, the valley is yours to hunt.' },
];

/** Where the camera is at one moment of a film. */
export interface Frame {
  shot: Shot;
  x: number; y: number; z: number; yaw: number; pitch: number; lens: number;
  hour: number; mist: number;
  /** Seconds since the last frame, for whoever is walking. */
  seconds: number;
  actor?: { who: Actor['who']; x: number; z: number; heading: number; speed: number };
}

const height = (p: Place): number => groundAt(p.x, p.z) + p.up;

export function frameOf(shot: Shot, time: number, seconds: number, still: boolean): Frame {
  const t = still ? 0.6 : smoothstep(-0.25, 1.25, time / shot.seconds);
  const x = mix(shot.from.x, shot.to.x, t);
  const z = mix(shot.from.z, shot.to.z, t);
  // Glides, rather than following every bump.
  const y = Math.max(mix(height(shot.from), height(shot.to), t), groundAt(x, z) + 0.6);
  const end = shot.lookTo ?? shot.look;
  const at = { x: mix(shot.look.x, end.x, t), z: mix(shot.look.z, end.z, t), y: mix(height(shot.look), height(end), t) };
  const frame: Frame = {
    shot, x, y, z, seconds,
    yaw: Math.atan2(x - at.x, z - at.z), pitch: Math.atan2(at.y - y, Math.hypot(at.x - x, at.z - z)),
    lens: shot.lens ?? 50, hour: shot.hour, mist: shot.mist ?? 0,
  };
  if (shot.actor) {
    const { who, from, to, facing } = shot.actor;
    const gone = to ? Math.min(1, time / shot.seconds) : 0;
    const p = to ? { x: mix(from.x, to.x, gone), z: mix(from.z, to.z, gone) } : from;
    frame.actor = { who, ...p, heading: to ? directionTo(from, to) : facing ?? 0, speed: to ? Math.hypot(to.x - from.x, to.z - from.z) / shot.seconds : 0 };
  }
  return frame;
}
