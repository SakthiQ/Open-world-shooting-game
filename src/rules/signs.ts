import { tuning } from '../settings/tuning';
import type { Organ } from './body';
import { distance, type Point } from './maths';
import { grassAt, creekAt } from './meadow';

interface Mark extends Point {
  /** Which way the animal was going. */
  heading: number;
  /** When it was left, in game hours, and how long it lasts. */
  at: number;
  lasts: number;
}
export interface Print extends Mark { kind: 'print'; running: boolean; size: number; mud: boolean }
export interface Dropping extends Mark { kind: 'dropping' }
export interface Blood extends Mark { kind: 'blood'; organ: Organ; spread: number; /** Lies on the ground, not caught in the grass. */ pooled?: boolean }
export type Sign = Print | Dropping | Blood;

const { signs } = tuning;
const inWater = (x: number, z: number): boolean => Math.abs(z - creekAt(x)) < 2.6;
const isMud = (x: number, z: number): boolean => Math.abs(z - creekAt(x)) < 9 && grassAt(x, z) < 0.45;

export interface Walker extends Point { heading: number; speed: number; pose: string; size: number; bleeding: Organ | undefined }

/** Everything the deer leaves behind. */
export class Signs {
  list: Sign[] = [];
  private walked = 0;
  private side = 1;
  private bled = 0;
  private bledSoFar = 0;
  private nextDropping = 0.4;
  private last: Point | undefined;

  tick(hours: number, now: number, walker: Walker, random: () => number): void {
    const moved = this.last ? distance(this.last, walker) : 0;
    this.last = { x: walker.x, z: walker.z };
    const { x, z, heading, size } = walker;
    const running = walker.pose === 'run';
    const mud = isMud(x, z);
    const lasts = mud ? signs.mudHours : signs.groundHours;

    this.walked += moved;
    // Shuffling about while it feeds leaves far fewer clear prints than walking somewhere.
    const stride = running ? signs.bound : walker.speed > 0.8 ? signs.stride : signs.shuffle;
    if (this.walked >= stride) {
      this.walked = 0;
      this.side = -this.side;
      const step = (ahead: number, side: number): void => {
        if (inWater(x, z)) return;
        this.list.push({
          kind: 'print', heading, at: now, lasts, running, size, mud,
          x: x + Math.sin(heading) * ahead + Math.cos(heading) * side * 0.11,
          z: z + Math.cos(heading) * ahead - Math.sin(heading) * side * 0.11,
        });
      };
      // A bounding deer lands all four feet close together.
      if (running) for (const [a, s] of [[0.35, 1], [0.3, -1], [-0.2, 0.7], [-0.3, -0.7]] as const) step(a, s);
      else step(0, this.side);
    }

    if (walker.pose === 'graze' || walker.pose === 'rest') this.nextDropping -= hours;
    if (this.nextDropping <= 0) {
      this.nextDropping = signs.droppingHours * (0.6 + random() * 0.8);
      this.list.push({ kind: 'dropping', x: x - Math.sin(heading) * 0.8, z: z - Math.cos(heading) * 0.8, heading, at: now, lasts: signs.groundHours * 2 });
    }

    this.bleed(moved, now, walker, random);
    if (this.list.length > 0 && random() < 0.002) this.list = this.list.filter((s) => now - s.at < s.lasts);
  }

  private bleed(moved: number, now: number, walker: Walker, random: () => number): void {
    const organ = walker.bleeding;
    if (!organ) { this.bledSoFar = 0; this.bled = Infinity; return; }
    this.bled += moved;
    this.bledSoFar += moved;
    if (organ === 'muscle' && this.bledSoFar > signs.muscleBleeds) return;
    if (this.bled < signs.bloodEvery[organ] * (0.7 + random() * 0.6)) return;
    this.bled = 0;
    this.list.push({
      kind: 'blood', organ, heading: walker.heading, at: now, lasts: signs.groundHours,
      x: walker.x + (random() - 0.5) * 0.35, z: walker.z + (random() - 0.5) * 0.35, spread: 0.7 + random() * 0.6,
    });
  }

  /** A pool where it lay or fell. */
  pool(at: Point, now: number, organ: Organ, random: () => number): void {
    for (let i = 0; i < 4; i++) {
      this.list.push({
        kind: 'blood', organ, heading: 0, at: now, lasts: signs.groundHours * 2, spread: 0.9 + random() * 0.5, pooled: true,
        x: at.x + (random() - 0.5) * 0.5, z: at.z + (random() - 0.5) * 0.5,
      });
    }
  }

  nearest(to: Point, within: number, now: number): Sign | undefined {
    let best: Sign | undefined;
    let closest = within;
    for (const s of this.list) {
      if (now - s.at >= s.lasts) continue;
      // Blood matters most, then droppings, so they win over a print beside them.
      const d = distance(s, to) - (s.kind === 'blood' ? 0.5 : s.kind === 'dropping' ? 0.3 : 0);
      if (d < closest) { closest = d; best = s; }
    }
    return best;
  }
}

const compass = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The sun rises over +x, so that is east, and +z is north. */
export const compassPoint = (direction: number): string =>
  compass[(Math.round((direction / (Math.PI * 2)) * 8) % 8 + 8) % 8]!;

const age = (hours: number): string =>
  hours < 0.25 ? 'Minutes old' : hours < 1.5 ? 'About an hour old' : hours < 5 ? 'A few hours old' : hours < 14 ? 'Half a day old' : 'More than a day old';

const bloodLooks: Record<Organ, string> = {
  heart: 'Heavy and dark red',
  lungs: 'Bright red, full of tiny bubbles',
  liver: 'Dark, almost brown, in steady drops',
  spine: 'Only a little, all in one place',
  muscle: 'A few thin drops, far apart',
};

/** What a careful look tells you. It describes, and leaves the conclusion to the player. */
export function read(sign: Sign, now: number): { title: string; detail: string } {
  const hours = now - sign.at;
  if (sign.kind === 'blood') return { title: bloodLooks[sign.organ], detail: `${age(hours)}, heading ${compassPoint(sign.heading)}` };
  if (sign.kind === 'dropping') {
    return { title: hours < 1 ? 'Droppings, still warm' : hours < 5 ? 'Droppings, soft inside' : 'Droppings, dry', detail: `Whitetail deer. ${age(hours)}` };
  }
  const edge = hours < 1.5 ? 'crisp edges' : hours < 5 ? 'edges starting to dry' : 'crumbling edges';
  const depth = sign.size > 1.12 ? 'Deep, a heavy buck' : sign.size > 0.98 ? 'A good-sized buck' : 'Shallow, a light buck';
  return {
    title: `${sign.running ? 'Running' : 'Walking'} ${compassPoint(sign.heading)}`,
    detail: `${depth}. ${age(hours)}, ${edge}`,
  };
}
