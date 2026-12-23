import { tuning } from '../settings/tuning';
import { isTallGrass, keepClear } from './meadow';
import type { Presence } from './senses';

export interface Steps {
  /** Which way the hunter wants to go, already turned to match the view. */
  x: number;
  z: number;
  run: boolean;
  crouch: boolean;
}

const { noise, crouchSpeed, walkSpeed, runSpeed } = tuning.hunter;

export class Hunter implements Presence {
  crouched = false;
  moving = false;
  running = false;
  inTallGrass = false;
  noise: number = noise.still;
  speed = 0;
  private vx = 0;
  private vz = 0;

  constructor(public x: number, public z: number) {}

  tick(seconds: number, steps: Steps): void {
    this.crouched = steps.crouch;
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
    this.noise = !this.moving ? noise.still : this.crouched ? noise.crouch : this.running ? noise.run : noise.walk;
  }
}
