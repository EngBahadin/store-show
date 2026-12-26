import { clamp, damp, easeOutCubic, lerp, saturate, smootherstep, smoothstep } from "./math";

/**
 * Full-page 3D sneaker "video" motion model — pure numbers, no three.js, no React.
 *
 * Drives a directed 8-shot cinematic camera/shoe timeline across the entire
 * homepage (`progress` 0 → 1), while blending dual-regime scroll physics:
 *
 *  - Idle: subtle floating breath + slow ambient turntable drift so the
 *    background feels alive like a looping 3D product film.
 *  - Slow scroll: tight, silky keyframe scrubbing with micro-parallax and
 *    minimal distortion — moving down advances shots 0 → 7, moving up
 *    rewinds shots 7 → 0 cleanly.
 *  - Fast scroll: weighted flywheel spin boost (forward when scrolling down,
 *    reverse when scrolling up), aerodynamic banking (pitch/roll), vertical
 *    inertia lag, camera FOV speed-zoom + pullback, and crimson rim-light flare.
 *  - Stop after flick: fast attack, smooth flywheel coast-down back to idle.
 */

export interface VideoShot {
  /** Normalised full-page scroll position (0 = top hero, 1 = bottom visit). */
  at: number;
  /** Logical horizontal offset from viewport centre, fraction of viewport width (mirrored in RTL). */
  screenX: number;
  /** Vertical offset from viewport centre, fraction of viewport height (+ = lower). */
  screenY: number;
  /** Relative scale multiplier around the viewport base fit. */
  scale: number;
  /** Directed turntable yaw in radians (monotonically advances full 360° top → bottom). */
  yaw: number;
  /** Nose-up pitch in radians. */
  pitch: number;
  /** Lateral bank roll in radians. */
  roll: number;
  /** Camera orbit azimuth in radians. */
  camAzimuth: number;
  /** Camera orbit elevation in radians. */
  camElevation: number;
  /** Camera distance multiplier around base distance. */
  camDistance: number;
  /** Vertical camera field of view in degrees. */
  fov: number;
  /** Brand-red rim light base intensity. */
  rimIntensity: number;
  /** Studio floor glow, shadow & reflection strength (0–1). */
  floorStrength: number;
}

/**
 * Eight cinematic keyframes mapped across every homepage section:
 * Hero → Featured → Categories → New Arrivals → Sale → Why Lodestar → Brands → Visit.
 */
export const VIDEO_SHOTS: readonly VideoShot[] = [
  // 0. Hero — signature 3/4 showcase parked on the reading-opposite side
  {
    at: 0.0,
    screenX: 0.24,
    screenY: 0.02,
    scale: 1.0,
    yaw: -0.52,
    pitch: 0.12,
    roll: 0.06,
    camAzimuth: 0.0,
    camElevation: 0.15,
    camDistance: 1.0,
    fov: 26,
    rimIntensity: 2.6,
    floorStrength: 1.0,
  },
  // 1. Featured — sleek lateral glide toward the left side of the grid
  {
    at: 0.15,
    screenX: -0.22,
    screenY: 0.03,
    scale: 1.18,
    yaw: 0.52,
    pitch: 0.04,
    roll: -0.09,
    camAzimuth: -0.18,
    camElevation: 0.09,
    camDistance: 0.94,
    fov: 27,
    rimIntensity: 3.1,
    floorStrength: 0.52,
  },
  // 2. Categories — elevated top-quarter orbit highlighting knit & red tongue
  {
    at: 0.3,
    screenX: 0.22,
    screenY: -0.03,
    scale: 1.14,
    yaw: 1.62,
    pitch: 0.24,
    roll: 0.13,
    camAzimuth: 0.22,
    camElevation: 0.46,
    camDistance: 0.96,
    fov: 29,
    rimIntensity: 2.9,
    floorStrength: 0.34,
  },
  // 3. New Arrivals — bold low-angle launch showcasing the sculpted white sole
  {
    at: 0.46,
    screenX: -0.19,
    screenY: 0.05,
    scale: 1.32,
    yaw: 2.78,
    pitch: -0.18,
    roll: -0.17,
    camAzimuth: -0.24,
    camElevation: -0.16,
    camDistance: 0.86,
    fov: 31,
    rimIntensity: 3.8,
    floorStrength: 0.26,
  },
  // 4. Sale — aggressive angled bank with heightened crimson rim flare
  {
    at: 0.62,
    screenX: 0.21,
    screenY: 0.0,
    scale: 1.28,
    yaw: 3.88,
    pitch: 0.26,
    roll: 0.22,
    camAzimuth: 0.26,
    camElevation: 0.14,
    camDistance: 0.88,
    fov: 32,
    rimIntensity: 5.0,
    floorStrength: 0.42,
  },
  // 5. Why Lodestar — close macro-craft sweep through the centre
  {
    at: 0.76,
    screenX: -0.1,
    screenY: 0.02,
    scale: 1.4,
    yaw: 4.72,
    pitch: 0.06,
    roll: -0.11,
    camAzimuth: -0.1,
    camElevation: 0.05,
    camDistance: 0.79,
    fov: 25,
    rimIntensity: 3.3,
    floorStrength: 0.32,
  },
  // 6. Brands — wide airy sweep across the open logo strip
  {
    at: 0.89,
    screenX: 0.12,
    screenY: -0.02,
    scale: 1.2,
    yaw: 5.36,
    pitch: 0.15,
    roll: 0.08,
    camAzimuth: 0.14,
    camElevation: 0.23,
    camDistance: 1.0,
    fov: 27,
    rimIntensity: 3.0,
    floorStrength: 0.62,
  },
  // 7. Visit — grounded finale completing a full 360° cycle back to 3/4 view
  {
    at: 1.0,
    screenX: 0.18,
    screenY: 0.05,
    scale: 1.1,
    yaw: Math.PI * 2 - 0.52,
    pitch: 0.1,
    roll: 0.05,
    camAzimuth: 0.02,
    camElevation: 0.15,
    camDistance: 0.98,
    fov: 26,
    rimIntensity: 3.1,
    floorStrength: 1.0,
  },
];

export interface MotionInput {
  /** Seconds since previous frame (already clamped by caller). */
  dt: number;
  /** Fast smoothed scroll velocity, px/s (+ = down, - = up). */
  velocity: number;
  /** Sustained scroll velocity, px/s (+ = down, - = up). */
  sustainedVelocity: number;
  /** Smoothed scroll acceleration, px/s². */
  acceleration: number;
  /** Normalised full-page scroll progress (0 = top, 1 = bottom). */
  progress: number;
  /** Normalised hero exit (0 = at hero, 1 = past hero). */
  heroExit: number;
  reducedMotion: boolean;
}

export interface MotionPose {
  /** Turntable angle around vertical axis, radians. */
  yaw: number;
  /** Nose-up tilt around width axis, radians. */
  pitch: number;
  /** Bank around length axis, radians. */
  roll: number;
  /** Float height in model units (shoe normalised to length 1). */
  lift: number;
  /** Combined intro + shot scale multiplier. */
  scale: number;
  /** Smoothed full-page scroll progress, 0–1. */
  progress: number;
  /** Smoothed hero-to-viewport blend factor, 0–1. */
  heroBlend: number;
  /** Logical horizontal viewport offset (−0.5..+0.5, mirrored in RTL). */
  screenX: number;
  /** Vertical viewport offset (−0.5..+0.5). */
  screenY: number;
  /** Camera orbit azimuth, radians. */
  camAzimuth: number;
  /** Camera orbit elevation, radians. */
  camElevation: number;
  /** Camera distance multiplier around base distance. */
  camDistance: number;
  /** Dynamic camera vertical field of view, degrees. */
  fov: number;
  /** Brand-red rim light intensity. */
  rimIntensity: number;
  /** Floor glow / shadow / reflection visibility multiplier, 0–1. */
  floorStrength: number;
  /** 0–1 normalised scroll speed (0 = idle, ~0.2 = slow, 1 = very fast flick). */
  energy: number;
  /** Signed −1..+1 scroll sweep (+ = scrolling down, − = scrolling up). */
  sweep: number;
  /** Signed angular flywheel velocity, rad/s (for secondary ring spin). */
  spinRate: number;
  /** Elapsed animation clock, seconds. */
  time: number;
}

/** Tuning constants in one place. */
export const MOTION = {
  /** rad/s — subtle ambient turntable (~35 s/turn) so the background lives at idle. */
  idleSpin: 0.18,
  /** px/s below which scroll is treated as gentle frame-by-frame slow scrubbing. */
  slowThreshold: 220,
  /** px/s where fast-scroll flywheel effects engage cleanly. */
  fastThreshold: 1200,
  /** rad/s — ceiling of extra spin added by a hard fast scroll flick. */
  maxFastSpin: 5.6,
  /** px/s knee for the hyperbolic-tangent spin ceiling. */
  spinKnee: 2400,
  /** 1/s — fast attack when accelerating into a scroll flick. */
  spinAttack: 7.5,
  /** 1/s — silky flywheel coast-down once the scroll stops. */
  spinRelease: 1.45,
  /** px/s where aerodynamic banking reaches ~76%. */
  sweepKnee: 1650,
  /** Extra camera FOV (degrees) at peak fast-scroll energy. */
  maxFovWarp: 7.5,
  /** Extra red rim intensity at peak fast-scroll energy. */
  maxRimBoost: 3.0,
  /** Seconds for the initial rise-in intro reveal. */
  introSeconds: 1.45,
} as const;

function sampleShots(progress: number, out: VideoShot): VideoShot {
  const p = clamp(progress, 0, 1);
  const last = VIDEO_SHOTS.length - 1;
  if (p <= VIDEO_SHOTS[0].at) {
    Object.assign(out, VIDEO_SHOTS[0]);
    return out;
  }
  if (p >= VIDEO_SHOTS[last].at) {
    Object.assign(out, VIDEO_SHOTS[last]);
    return out;
  }
  let idx = 0;
  for (let i = 0; i < last; i++) {
    if (p >= VIDEO_SHOTS[i].at && p <= VIDEO_SHOTS[i + 1].at) {
      idx = i;
      break;
    }
  }
  const a = VIDEO_SHOTS[idx];
  const b = VIDEO_SHOTS[idx + 1];
  const local = (p - a.at) / Math.max(b.at - a.at, 1e-6);
  const t = smootherstep(local);

  out.at = p;
  out.screenX = lerp(a.screenX, b.screenX, t);
  out.screenY = lerp(a.screenY, b.screenY, t);
  out.scale = lerp(a.scale, b.scale, t);
  out.yaw = lerp(a.yaw, b.yaw, t);
  out.pitch = lerp(a.pitch, b.pitch, t);
  out.roll = lerp(a.roll, b.roll, t);
  out.camAzimuth = lerp(a.camAzimuth, b.camAzimuth, t);
  out.camElevation = lerp(a.camElevation, b.camElevation, t);
  out.camDistance = lerp(a.camDistance, b.camDistance, t);
  out.fov = lerp(a.fov, b.fov, t);
  out.rimIntensity = lerp(a.rimIntensity, b.rimIntensity, t);
  out.floorStrength = lerp(a.floorStrength, b.floorStrength, t);
  return out;
}

export class ShoeMotion {
  private time = 0;
  private spinYaw = 0;
  private spin: number = MOTION.idleSpin;
  private sweep = 0;
  private impulse = 0;
  private energy = 0;
  private progress = 0;
  private heroBlend = 0;
  private intro = 0;
  private readonly shot: VideoShot = { ...VIDEO_SHOTS[0] };

  readonly pose: MotionPose = {
    yaw: VIDEO_SHOTS[0].yaw,
    pitch: VIDEO_SHOTS[0].pitch,
    roll: VIDEO_SHOTS[0].roll,
    lift: 0,
    scale: 1,
    progress: 0,
    heroBlend: 0,
    screenX: VIDEO_SHOTS[0].screenX,
    screenY: VIDEO_SHOTS[0].screenY,
    camAzimuth: VIDEO_SHOTS[0].camAzimuth,
    camElevation: VIDEO_SHOTS[0].camElevation,
    camDistance: VIDEO_SHOTS[0].camDistance,
    fov: VIDEO_SHOTS[0].fov,
    rimIntensity: VIDEO_SHOTS[0].rimIntensity,
    floorStrength: VIDEO_SHOTS[0].floorStrength,
    energy: 0,
    sweep: 0,
    spinRate: MOTION.idleSpin,
    time: 0,
  };

  /** Initialise progress immediately on mount (e.g. if user reloaded mid-page). */
  snapProgress(progress: number, heroExit: number) {
    this.progress = clamp(progress, 0, 1);
    this.heroBlend = smootherstep(clamp(heroExit, 0, 1));
  }

  /** Calm stationary pose for `prefers-reduced-motion: reduce`. */
  rest(progress = 0, heroExit = 0): MotionPose {
    const s = sampleShots(progress, this.shot);
    const p = this.pose;
    p.yaw = s.yaw;
    p.pitch = s.pitch;
    p.roll = s.roll;
    p.lift = 0;
    p.scale = s.scale;
    p.progress = clamp(progress, 0, 1);
    p.heroBlend = smootherstep(clamp(heroExit, 0, 1));
    p.screenX = s.screenX;
    p.screenY = s.screenY;
    p.camAzimuth = s.camAzimuth;
    p.camElevation = s.camElevation;
    p.camDistance = s.camDistance;
    p.fov = s.fov;
    p.rimIntensity = s.rimIntensity;
    p.floorStrength = s.floorStrength;
    p.energy = 0;
    p.sweep = 0;
    p.spinRate = 0;
    this.intro = 1;
    return p;
  }

  update({
    dt,
    velocity,
    sustainedVelocity,
    acceleration,
    progress,
    heroExit,
    reducedMotion,
  }: MotionInput): MotionPose {
    if (reducedMotion) return this.rest(progress, heroExit);

    this.time += dt;
    const t = this.time;

    // 1. Intro reveal once model shaders have compiled.
    this.intro = Math.min(1, this.intro + dt / MOTION.introSeconds);
    const enter = easeOutCubic(this.intro);

    // 2. Separate slow careful scrubbing from fast energetic flicks.
    const absVel = Math.abs(velocity);
    const fastWeight = smoothstep(MOTION.slowThreshold, MOTION.fastThreshold, absVel);
    const signedSpeed = saturate(velocity, MOTION.spinKnee);
    const sustainedSigned = saturate(sustainedVelocity, MOTION.sweepKnee);

    // Slow scroll: tiny extra nudge so shots scrub with cinema accuracy.
    // Fast scroll: strong signed flywheel spin (+ down, - up) that coasts down.
    const slowBoost = 0.32 * signedSpeed * (1 - fastWeight);
    const fastBoost = MOTION.maxFastSpin * signedSpeed * fastWeight;
    const targetSpin = MOTION.idleSpin + slowBoost + fastBoost;
    const speedingUp =
      Math.abs(targetSpin - MOTION.idleSpin) > Math.abs(this.spin - MOTION.idleSpin);
    this.spin = damp(
      this.spin,
      targetSpin,
      speedingUp ? MOTION.spinAttack : MOTION.spinRelease,
      dt,
    );
    this.spinYaw += this.spin * dt;
    if (this.spinYaw > Math.PI * 4) this.spinYaw -= Math.PI * 2;
    if (this.spinYaw < -Math.PI * 4) this.spinYaw += Math.PI * 2;

    // 3. Aerodynamic banking & speed energy (weighty attack, smooth release).
    const rawSweep = clamp(sustainedSigned * (0.35 + 0.65 * fastWeight), -1, 1);
    this.sweep = damp(this.sweep, rawSweep, 4.4, dt);
    this.impulse = damp(this.impulse, saturate(acceleration, 14000) * fastWeight, 7.0, dt);

    const targetEnergy = clamp(Math.abs(signedSpeed) * (0.25 + 0.75 * fastWeight), 0, 1);
    const energyLambda = targetEnergy > this.energy ? 5.5 : 1.9;
    this.energy = damp(this.energy, targetEnergy, energyLambda, dt);

    // 4. Adaptive scroll-timeline damping:
    //    Slow scroll tracks smoothly (~6.0/s); fast scroll stays responsive (~9.2/s)
    //    and eases softly into the target frame as momentum decays (~4.8/s).
    const targetProgress = clamp(progress, 0, 1);
    const progressLambda = lerp(4.8, 9.2, fastWeight) + (absVel > 15 ? 1.2 : 0);
    this.progress = damp(this.progress, targetProgress, progressLambda, dt);

    const targetHeroBlend = smootherstep(clamp(heroExit, 0, 1));
    this.heroBlend = damp(this.heroBlend, targetHeroBlend, 6.5, dt);

    // 5. Sample directed shot keyframe at the smoothed timeline position.
    const s = sampleShots(this.progress, this.shot);

    // Subtle organic idle motion dampened slightly while fast-scrolling.
    const calm = 1 - this.energy * 0.45;
    const idleFloat =
      (0.03 * Math.sin(t * 1.12) + 0.009 * Math.sin(t * 2.24 + 0.8)) * calm;
    const idlePitch = 0.03 * Math.sin(t * 0.79) * calm;
    const idleRoll = 0.026 * Math.sin(t * 0.58 + 1.25) * calm;

    // 6. Compose final pose.
    const p = this.pose;
    p.yaw = s.yaw + this.spinYaw - (1 - enter) * 1.15;
    p.pitch = s.pitch + idlePitch + this.sweep * 0.25 + this.impulse * 0.07;
    p.roll = s.roll + idleRoll - this.sweep * 0.17 - this.impulse * 0.05;
    p.lift = idleFloat + this.energy * 0.085 - (1 - enter) * 0.2;
    p.scale = s.scale * (0.88 + 0.12 * enter) * (1 - this.energy * 0.04);
    p.progress = this.progress;
    p.heroBlend = this.heroBlend;
    // Slight vertical inertia lag opposite to scroll direction for tangible weight.
    p.screenX = s.screenX + Math.sin(t * 0.34) * 0.008 * calm;
    p.screenY = s.screenY - this.sweep * 0.055 - this.impulse * 0.015;
    p.camAzimuth = s.camAzimuth + this.sweep * 0.11 + 0.022 * Math.sin(t * 0.35) * calm;
    p.camElevation = s.camElevation - this.sweep * 0.05 + 0.012 * Math.sin(t * 0.27 + 2.0) * calm;
    p.camDistance = s.camDistance + this.energy * 0.14;
    p.fov = s.fov + this.energy * MOTION.maxFovWarp;
    p.rimIntensity = s.rimIntensity + this.energy * MOTION.maxRimBoost;
    p.floorStrength = s.floorStrength * (1 - this.energy * 0.32);
    p.energy = this.energy;
    p.sweep = this.sweep;
    p.spinRate = this.spin;
    p.time = t;
    return p;
  }
}
