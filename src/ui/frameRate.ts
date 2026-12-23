/** Averages frame times, so the number on screen is steady enough to read. */
export class FrameRate {
  private frames = 0;
  private elapsed = 0;
  fps = 0;

  /** Adds one frame. Returns true when the average has just been updated. */
  tick(seconds: number, every = 0.5): boolean {
    this.frames++;
    this.elapsed += seconds;
    if (this.elapsed < every) return false;
    this.fps = Math.round(this.frames / this.elapsed);
    this.frames = 0;
    this.elapsed = 0;
    return true;
  }
}
