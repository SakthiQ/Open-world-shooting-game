import { tuning } from '../settings/tuning';
import { Breath } from './breath';
import { Health } from './health';
import { brushAt, isTallGrass, keepClear } from './meadow';
import type { Presence } from './senses';

export interface Steps {
  /** Which way the hunter wants to go, already turned to match the view. */
  x: number;
  z: number;
  run: boolean;
  crouch: boolean;
}

const { forest } = tuning;
const { noise, crouchSpeed, walkSpeed, runSpeed } = tuning.hunter;

export class Hunter implements Presence {
  crouched = false;
  moving = false;
  running = false;
  inTallGrass = false;
  /** On dry brush, where every step is louder. */
  onBrush = false;
  /** Seconds a cracked branch can still be heard. */
  cracking = 0;
  /** True at the moment a branch cracks. */
  cracked = false;
  noise: number = noise.still;
  speed = 0;
  readonly health = new Health();
  readonly breath = new Breath();
  /** Seconds until the skunk spray has worn off. */
  sprayed = 0;
  private brushed = 0;
  private vx = 0;
  private vz = 0;

  /** Spray smells strongest at first and slowly fades. */
  get stink(): number { return 1 + (tuning.spray.scent - 1) * (this.sprayed / tuning.spray.seconds); }

  constructor(public x: number, public z: number) {}

  /** Rain, from 0 to 1, drowns out part of every sound you make. Weak legs make every step this much louder. */
  tick(seconds: number, steps: Steps, rain = 0, stumble = 1): void {
    this.crouched = steps.crouch;
    this.sprayed = Math.max(0, this.sprayed - seconds);
    const push = Math.hypot(steps.x, steps.z);
    this.running = steps.run && !steps.crouch && push > 0.1;
    const top = this.crouched ? crouchSpeed : this.running ? runSpeed : walkSpeed;
    const scale = push > 0.001 ? top / Math.max(1, push) : 0;
    const ease = 1 - Math.exp(-seconds * 10);
    this.vx += (steps.x * scale - this.vx) * ease;
    this.vz += (steps.z * scale - this.vz) * ease;
    this.x += this.vx * seconds;
    this.z += this.vz * seconds;
    keepClear(this, 0.35, { x: this.x + this.vx, z: this.z + this.vz });

    this.speed = Math.hypot(this.vx, this.vz);
    this.moving = this.speed > 0.25;
    this.inTallGrass = isTallGrass(this.x, this.z);
    this.onBrush = brushAt(this.x, this.z) > 0.5;
    const footsteps = this.crouched ? noise.crouch : this.running ? noise.run : noise.walk;
    this.noise = !this.moving ? noise.still : footsteps * stumble * (this.onBrush ? forest.brushNoise : 1);

    // Crouched, you feel for each branch before you put your weight on it.
    this.cracking = Math.max(0, this.cracking - seconds);
    this.cracked = false;
    if (this.onBrush && this.moving && !this.crouched) this.brushed += this.speed * seconds;
    if (this.brushed >= forest.crackEvery) { this.brushed = 0; this.cracking = forest.crackSeconds; this.cracked = true; }
    if (this.cracking > 0) this.noise = Math.max(this.noise, forest.crackHeard);
    this.noise *= 1 - rain * (1 - tuning.rain.heard);
  }
}
