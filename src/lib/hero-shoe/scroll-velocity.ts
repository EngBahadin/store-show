import { clamp, damp } from "./math";

export interface VelocitySample {
  /** Fast-responding smoothed scroll velocity, px/s (+ = down, - = up). */
  velocity: number;
  /** Weightier sustained scroll velocity, px/s, for camera/flywheel inertia. */
  sustained: number;
  /** Smoothed scroll acceleration, px/s², for flick impulse feel. */
  acceleration: number;
  /** Current scroll direction: 1 (down), -1 (up), 0 (resting). */
  direction: -1 | 0 | 1;
}

/**
 * Turns per-frame `window.scrollY` samples into smoothed, signed scroll
 * velocity and acceleration in px/s (positive = scrolling down toward bottom,
 * negative = scrolling up toward top).
 *
 * Sampled inside the render loop instead of a scroll listener so velocity
 * naturally decays to zero when scrolling stops with zero extra event work.
 */
export class ScrollVelocityTracker {
  velocity = 0;
  sustained = 0;
  acceleration = 0;
  direction: -1 | 0 | 1 = 0;

  private lastY: number | null = null;
  private lastVelocity = 0;

  private readonly out: VelocitySample = {
    velocity: 0,
    sustained: 0,
    acceleration: 0,
    direction: 0,
  };

  constructor(
    /** Primary smoothing rate (1/s). Absorbs 60 Hz scroll vs 120 Hz display jitter. */
    private readonly response = 9.5,
    /** Slower smoothing rate (1/s) for weighty cinematic coasting. */
    private readonly sustainedResponse = 4.2,
    /** Clamp for sudden outliers (anchor jump / programmatic scroll jump). */
    private readonly maxSpeed = 7500,
  ) {}

  sample(scrollY: number, dt: number): VelocitySample {
    // First frame, or resumed after a pause (hidden tab): re-anchor so the gap
    // isn't mistaken for an enormous flick.
    if (this.lastY === null || dt <= 0 || dt > 0.2) {
      this.lastY = scrollY;
      this.lastVelocity = 0;
      this.velocity = 0;
      this.sustained = 0;
      this.acceleration = 0;
      this.direction = 0;
      return this.writeOut();
    }

    const raw = clamp((scrollY - this.lastY) / dt, -this.maxSpeed, this.maxSpeed);
    this.lastY = scrollY;

    this.velocity = damp(this.velocity, raw, this.response, dt);
    this.sustained = damp(this.sustained, this.velocity, this.sustainedResponse, dt);

    const rawAccel = clamp((this.velocity - this.lastVelocity) / dt, -28000, 28000);
    this.lastVelocity = this.velocity;
    this.acceleration = damp(this.acceleration, rawAccel, 6.5, dt);

    if (Math.abs(this.velocity) < 1.5 && Math.abs(raw) < 1.5) this.velocity = 0;
    if (Math.abs(this.sustained) < 1.5 && this.velocity === 0) this.sustained = 0;
    if (Math.abs(this.acceleration) < 5 && this.velocity === 0) this.acceleration = 0;

    if (this.sustained > 12) this.direction = 1;
    else if (this.sustained < -12) this.direction = -1;
    else this.direction = 0;

    return this.writeOut();
  }

  reset() {
    this.lastY = null;
    this.lastVelocity = 0;
    this.velocity = 0;
    this.sustained = 0;
    this.acceleration = 0;
    this.direction = 0;
  }

  private writeOut(): VelocitySample {
    this.out.velocity = this.velocity;
    this.out.sustained = this.sustained;
    this.out.acceleration = this.acceleration;
    this.out.direction = this.direction;
    return this.out;
  }
}
