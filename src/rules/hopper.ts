import { Animal } from './animal';
import { directionTo, distance, mix, type Point } from './maths';
import type { Species } from './species';

interface Feeding { sizes: readonly [number, number]; grazeSpeed: number; hop: number; nibbleSeconds: readonly [number, number]; feedsWithin: number }

/** A small animal that feeds in short hops. */
export abstract class Hopper extends Animal {
  private nibbleLeft = 0;
  private hopTo: Point | undefined;
  /** Seconds spent on this hop, in case something is in the way. */
  private hopFor = 0;

  constructor(species: Species, at: Point, random: () => number, private readonly feeding: Feeding) {
    super(species, at.x, at.z, random, mix(...feeding.sizes, random()));
  }

  protected override distracted(): void { this.hopTo = undefined; }

  /** One short hop, then a nibble, over and over. */
  protected feed(at: Point, seconds: number): void {
    this.pose = 'graze';
    this.look(this.heading, seconds, 4);
    if (this.hopTo) {
      this.hopFor += seconds;
      this.moveTo(this.hopTo, this.feeding.grazeSpeed, seconds, 7);
      if (distance(this, this.hopTo) > 0.04 && this.hopFor < 2) return;
      this.hopTo = undefined;
      this.nibbleLeft = mix(...this.feeding.nibbleSeconds, this.random());
    }
    this.speed = 0;
    this.nibbleLeft -= seconds;
    if (this.nibbleLeft > 0) return;
    // It turns a little each time, and back towards the middle when it strays.
    const strayed = distance(this, at) > this.feeding.feedsWithin - 1;
    const way = strayed ? directionTo(this, at) + (this.random() - 0.5) : this.heading + (this.random() - 0.5) * 2.4;
    this.hopFor = 0;
    this.hopTo = { x: this.x + Math.sin(way) * this.feeding.hop, z: this.z + Math.cos(way) * this.feeding.hop };
  }
}
