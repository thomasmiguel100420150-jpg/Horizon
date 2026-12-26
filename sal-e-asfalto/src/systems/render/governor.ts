const FLOOR = 0.6;

/** Trims the render resolution when frames run long, and gives it back slowly once they are comfortable. */
export class Governor {
  /** Multiplies the pixel ratio. */
  scale = 1;
  private average = 0;
  private slow = 0;
  private fast = 0;
  /** Seconds before the resolution may rise again after a cut, so it does not bounce. */
  private hold = 0;

  /** One frame of `ms` against the budget `target`. True when the scale changed. */
  update(ms: number, target: number): boolean {
    const dt = ms / 1000;
    this.average = this.average ? this.average + (ms - this.average) * 0.08 : ms;
    this.hold = Math.max(0, this.hold - dt);
    this.slow = this.average > target * 1.2 ? this.slow + dt : 0;
    this.fast = this.average < target * 1.08 && this.hold === 0 ? this.fast + dt : 0;
    if (this.slow > 1.5 && this.scale > FLOOR) {
      this.scale = Math.max(FLOOR, this.scale - 0.1);
      this.slow = 0;
      this.hold = 10;
      return true;
    }
    if (this.fast > 4 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.fast = 0;
      return true;
    }
    return false;
  }
}
