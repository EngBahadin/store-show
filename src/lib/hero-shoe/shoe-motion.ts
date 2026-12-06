import { clamp, damp, easeOutCubic, saturate } from "./math";

/**
 * The hero sneaker's motion model — pure numbers, no three.js, no React.
 *
 * Inputs per frame: elapsed time, smoothed scroll velocity (px/s) and how far
 * the hero has scrolled out of view (0–1). Output: a pose the scene applies.
 *
 * Behaviour:
 *  - idle: slow continuous turntable spin + two-harmonic float + gentle sway
 *  - slow scroll: the spin picks up a little and the camera drifts gently
 *  - fast scroll: spin accelerates (soft-capped), the shoe banks into the
 *    motion, lifts, and the camera pulls back for a sense of speed
 *  - scroll up: velocity is signed, so the spin reverses and the
 *    progress-driven pose plays backwards
 *  - scroll stops: the extra spin glides back to idle like a flywheel
 *    (fast attack, slow release) instead of stopping dead
 */

export interface MotionInput {
  /** Seconds since the previous frame (already clamped by the caller). */
  dt: number;
  /** Smoothed scroll velocity, px/s. Positive = scrolling down. */
  velocity: number;
  /** 0 when the hero is fully in view, 1 once it has scrolled away. */
  progress: number;
  reducedMotion: boolean;
}

export interface MotionPose {
  /** Turntable angle around the vertical axis, radians. */
  yaw: number;
  /** Nose-up tilt around the shoe's width axis, radians. */
  pitch: number;
  /** Bank around the shoe's length axis, radians. */
  roll: number;
  /** Float height in model units (the shoe is normalised to length 1). */
  lift: number;
  /** Intro scale multiplier (0.9 → 1). */
  scale: number;
  /** Smoothed scroll progress, 0–1, for parallax. */
  progress: number;
  /** Camera orbit around the shoe, radians. */
  camAzimuth: number;
  camElevation: number;
  /** Camera distance multiplier around the base distance. */
  camDistance: number;
  /** 0–1 normalised scroll speed, for secondary effects. */
  energy: number;
}

/** Tuning, in one place. */
export const MOTION = {
  /** Hero angle: toe toward the viewer, ¾ view. */
  baseYaw: -0.5,
  basePitch: 0.13,
  baseRoll: 0.07,
  /** rad/s — one full turn about every 20 s when nobody is scrolling. */
  idleSpin: 0.31,
  /** rad/s — ceiling of the extra spin a very fast scroll can add. */
  maxScrollSpin: 5.2,
  /** px/s where scroll spin reaches ~76% of its ceiling. A slow scroll
   *  (~300 px/s) adds ~0.6 rad/s; a hard flick (~3000 px/s) adds ~4.3. */
  spinKnee: 2600,
  /** 1/s — how fast a scroll gesture takes hold of the spin. */
  spinAttack: 6,
  /** 1/s — how gently the spin glides back to idle after scrolling stops. */
  spinRelease: 1.35,
  /** px/s where the bank/lift response reaches ~76%. */
  sweepKnee: 1800,
  /** Total turn added by scrolling the hero out of view (storytelling). */
  progressYaw: 1.15,
  introSeconds: 1.6,
} as const;

export class ShoeMotion {
  private time = 0;
  private yaw: number = MOTION.baseYaw;
  private spin: number = MOTION.idleSpin;
  private sweep = 0;
  private energy = 0;
  private progress = 0;
  private intro = 0;

  readonly pose: MotionPose = {
    yaw: MOTION.baseYaw,
    pitch: MOTION.basePitch,
    roll: MOTION.baseRoll,
    lift: 0,
    scale: 1,
    progress: 0,
    camAzimuth: 0,
    camElevation: 0.15,
    camDistance: 1,
    energy: 0,
  };

  /** Snap to the resting hero pose (reduced motion, or first paint). */
  rest(): MotionPose {
    const p = this.pose;
    p.yaw = MOTION.baseYaw;
    p.pitch = MOTION.basePitch;
    p.roll = MOTION.baseRoll;
    p.lift = 0;
    p.scale = 1;
    p.progress = 0;
    p.camAzimuth = 0;
    p.camElevation = 0.15;
    p.camDistance = 1;
    p.energy = 0;
    this.intro = 1;
    return p;
  }

  update({ dt, velocity, progress, reducedMotion }: MotionInput): MotionPose {
    if (reducedMotion) return this.rest();

    this.time += dt;
    const t = this.time;

    // Intro: rise and turn into place once the model has loaded.
    this.intro = Math.min(1, this.intro + dt / MOTION.introSeconds);
    const enter = easeOutCubic(this.intro);

    // Spin: idle rate + signed, soft-capped scroll boost. Velocity (not
    // position) is what separates a slow scroll from a fast flick.
    const boost = MOTION.maxScrollSpin * Math.tanh(velocity / MOTION.spinKnee);
    const target = MOTION.idleSpin + boost;
    const speedingUp = Math.abs(target - MOTION.idleSpin) > Math.abs(this.spin - MOTION.idleSpin);
    this.spin = damp(this.spin, target, speedingUp ? MOTION.spinAttack : MOTION.spinRelease, dt);
    this.yaw += this.spin * dt;
    // Keep the accumulator small; the pose only needs the angle mod 2π.
    if (this.yaw > Math.PI * 4) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI * 4) this.yaw += Math.PI * 2;

    // Sweep: signed, smoothed "how hard are we scrolling" for bank and lift.
    this.sweep = damp(this.sweep, saturate(velocity, MOTION.sweepKnee), 3.5, dt);
    this.energy = damp(this.energy, Math.abs(saturate(velocity, MOTION.spinKnee)), 3, dt);

    // Progress is damped too, so a jump in scroll position eases instead of snapping.
    this.progress = damp(this.progress, clamp(progress, 0, 1), 5, dt);
    const pr = this.progress;

    const p = this.pose;
    p.yaw = this.yaw + pr * MOTION.progressYaw - (1 - enter) * 1.3;
    p.pitch =
      MOTION.basePitch + 0.035 * Math.sin(t * 0.83) + this.sweep * 0.2 - pr * 0.05;
    p.roll =
      MOTION.baseRoll + 0.03 * Math.sin(t * 0.61 + 1.3) - this.sweep * 0.11;
    p.lift =
      0.032 * Math.sin(t * 1.15) +
      0.01 * Math.sin(t * 2.3 + 0.7) +
      this.energy * 0.06 -
      (1 - enter) * 0.22;
    p.scale = 0.9 + 0.1 * enter;
    p.progress = pr;
    p.camAzimuth = pr * 0.3 + this.sweep * 0.07 + 0.025 * Math.sin(t * 0.37);
    p.camElevation = 0.15 - pr * 0.09 + 0.012 * Math.sin(t * 0.29 + 2);
    p.camDistance = 1 - pr * 0.09 + this.energy * 0.07;
    p.energy = this.energy;
    return p;
  }
}
