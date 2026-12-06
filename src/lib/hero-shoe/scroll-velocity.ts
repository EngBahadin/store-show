import { clamp, damp } from "./math";

/**
 * Turns per-frame `window.scrollY` samples into a smoothed, signed scroll
 * velocity in px/s (positive = scrolling down).
 *
 * It is sampled from inside the render loop instead of a scroll listener:
 * that costs no extra event work, and the velocity decays to zero on its own
 * when scrolling stops (a listener would leave the last value stuck because
 * no further events arrive).
 */
export class ScrollVelocityTracker {
  /** Smoothed velocity, px/s. */
  velocity = 0;

  private lastY: number | null = null;

  constructor(
    /** Smoothing response, 1/s. Scroll events arrive at ~60 Hz while the
     *  display may run at 120 Hz, so raw deltas alternate between 0 and 2×. */
    private readonly response = 9,
    /** Clamp for outliers such as an anchor jump or a restored position. */
    private readonly maxSpeed = 7000,
  ) {}

  sample(scrollY: number, dt: number): number {
    // First frame, or the loop was paused (tab hidden / hero off screen):
    // re-anchor instead of reading the whole gap as one giant flick.
    if (this.lastY === null || dt <= 0 || dt > 0.2) {
      this.lastY = scrollY;
      this.velocity = 0;
      return 0;
    }
    const raw = clamp((scrollY - this.lastY) / dt, -this.maxSpeed, this.maxSpeed);
    this.lastY = scrollY;
    this.velocity = damp(this.velocity, raw, this.response, dt);
    if (Math.abs(this.velocity) < 1) this.velocity = 0;
    return this.velocity;
  }

  reset() {
    this.lastY = null;
    this.velocity = 0;
  }
}
