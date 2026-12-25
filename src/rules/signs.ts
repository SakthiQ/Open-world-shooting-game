import { tuning } from '../settings/tuning';
import type { Organ } from './body';
import { distance, type Point } from './maths';
import { byWater, grassAt, inWater, oldPines } from './meadow';
import { species, type Kind, type Species } from './species';

interface Mark extends Point {
  /** Which way the animal was going. */
  heading: number;
  /** When it was left, in game hours, and how long it lasts. */
  at: number;
  lasts: number;
}
/** Tracks and droppings show which kind of animal left them. The deer's need not say. */
interface Left { by?: Kind }
export interface Print extends Mark, Left { kind: 'print'; running: boolean; size: number; mud: boolean }
export interface Dropping extends Mark, Left { kind: 'dropping' }
export interface Blood extends Mark { kind: 'blood'; organ: Organ; spread: number; /** Lies on the ground, not caught in the grass. */ pooled?: boolean }
export type Sign = Print | Dropping | Blood;

const { signs } = tuning;
const isMud = (x: number, z: number): boolean => byWater(x, z) && grassAt(x, z) < 0.45;

export interface Walker extends Point { heading: number; speed: number; pose: string; size: number; bleeding: Organ | undefined; species?: Species; up?: number }

/** How far along one animal is to its next print, drop of blood and dropping. */
interface Trail { walked: number; side: number; bled: number; bledSoFar: number; nextDropping: number; last?: Point }

/** Everything the animals leave behind. */
export class Signs {
  list: Sign[] = [];
  private soaked = 0;
  private readonly trails = new Map<Walker, Trail>();

  tick(hours: number, now: number, walker: Walker, random: () => number): void {
    let trail = this.trails.get(walker);
    if (!trail) this.trails.set(walker, trail = { walked: 0, side: 1, bled: 0, bledSoFar: 0, nextDropping: 0.4 });
    const { kind: by, together, ways: { tracks } } = walker.species ?? species.deer;
    const moved = trail.last ? distance(trail.last, walker) : 0;
    trail.last = { x: walker.x, z: walker.z };
    // Nothing reaches the ground from up a tree, so its trail simply stops at the trunk.
    if ((walker.up ?? 0) > 0) return;
    const { x, z, heading, size } = walker;
    const running = walker.pose === 'run';
    const mud = isMud(x, z);
    const lasts = mud ? signs.mudHours : signs.groundHours;

    trail.walked += moved;
    // Shuffling about while it feeds leaves far fewer clear prints than walking somewhere.
    const stride = running ? tracks.bound : walker.speed > 0.8 ? tracks.stride : tracks.shuffle;
    if (trail.walked >= stride) {
      trail.walked = 0;
      trail.side = -trail.side;
      const step = (ahead: number, side: number): void => {
        if (inWater(x, z)) return;
        this.list.push({
          kind: 'print', by, heading, at: now, lasts, running, size, mud,
          x: x + Math.sin(heading) * ahead + Math.cos(heading) * side * tracks.apart,
          z: z + Math.cos(heading) * ahead - Math.sin(heading) * side * tracks.apart,
        });
      };
      // A bounding deer lands all four feet close together.
      if (together) step(0, 0);
      else if (running) for (const [a, s] of [[0.35, 1], [0.3, -1], [-0.2, 0.7], [-0.3, -0.7]] as const) step(a * (tracks.apart / species.deer.ways.tracks.apart), s);
      else step(0, trail.side);
    }

    if (walker.pose === 'graze' || walker.pose === 'rest') trail.nextDropping -= hours;
    if (trail.nextDropping <= 0) {
      trail.nextDropping = tracks.droppingHours * (0.6 + random() * 0.8);
      this.list.push({ kind: 'dropping', by, x: x - Math.sin(heading) * tracks.droppingBehind, z: z - Math.cos(heading) * tracks.droppingBehind, heading, at: now, lasts: signs.groundHours * 2 });
    }

    this.bleed(trail, moved, now, walker, random);
    if (this.list.length > 0 && random() < 0.002) this.list = this.list.filter((s) => now - s.at < s.lasts);
  }

  private bleed(trail: Trail, moved: number, now: number, walker: Walker, random: () => number): void {
    const organ = walker.bleeding;
    if (!organ) { trail.bledSoFar = 0; trail.bled = Infinity; return; }
    trail.bled += moved;
    trail.bledSoFar += moved;
    if (organ === 'muscle' && trail.bledSoFar > signs.muscleBleeds) return;
    if (trail.bled < signs.bloodEvery[organ] * (0.7 + random() * 0.6)) return;
    trail.bled = 0;
    this.list.push({
      kind: 'blood', organ, heading: walker.heading, at: now, lasts: signs.groundHours,
      x: walker.x + (random() - 0.5) * 0.35, z: walker.z + (random() - 0.5) * 0.35, spread: 0.7 + random() * 0.6,
    });
  }

  /** Rain uses up what is left of every track, faster than time alone. */
  wash(hours: number): void {
    this.soaked += hours * (tuning.rain.washes - 1);
    // Going through them all is only worth it now and then.
    if (this.soaked < 0.1) return;
    for (const s of this.list) s.lasts -= this.soaked;
    this.soaked = 0;
  }

  /** Its old tracks stay, but it will leave no more. */
  forget(walker: Walker): void { this.trails.delete(walker); }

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
    return { title: hours < 1 ? 'Droppings, still warm' : hours < 5 ? 'Droppings, soft inside' : 'Droppings, dry', detail: `${species[sign.by ?? 'deer'].name}. ${age(hours)}` };
  }
  const edge = hours < 1.5 ? 'crisp edges' : hours < 5 ? 'edges starting to dry' : 'crumbling edges';
  const { gait, weight } = species[sign.by ?? 'deer'];
  const climbed = sign.by === 'squirrel' && oldPines.some((t) => distance(t, sign) < 1.1);
  return {
    title: `${sign.running ? 'Running' : gait} ${compassPoint(sign.heading)}`,
    detail: `${weight(sign.size)}. ${age(hours)}, ${edge}${climbed ? '. They stop at the tree' : ''}`,
  };
}
