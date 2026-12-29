/** How stiff the spring is, and how quickly it stops swinging. */
const stiff = 210;
const damp = 17;

/** The jolt of a shot. The view jumps, then swings back like a spring. */
export class Kick {
  pitch = 0;
  roll = 0;
  private up = 0;
  private side = 0;

  hit(strength: number): void {
    this.up += strength;
    this.side += strength * (Math.random() < 0.5 ? -0.45 : 0.45);
  }

  update(seconds: number): void {
    // Small steps, so a slow computer never makes it swing wildly.
    for (let left = Math.min(seconds, 0.25); left > 0; left -= 1 / 240) {
      const s = Math.min(left, 1 / 240);
      this.up += (-stiff * this.pitch - damp * this.up) * s;
      this.side += (-stiff * this.roll - damp * this.side) * s;
      this.pitch += this.up * s;
      this.roll += this.side * s;
    }
  }
}
