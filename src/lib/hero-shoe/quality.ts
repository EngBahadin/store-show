/**
 * Device capability checks for the full-page 3D sneaker backdrop. Runs on the
 * client only (the site is a static export, so there is no request to sniff).
 */

export type QualityTier = "high" | "medium" | "low";

export interface QualitySettings {
  /** Device-pixel-ratio range handed to the renderer. */
  dpr: [number, number];
  antialias: boolean;
  /** Mirrored floor reflection: one extra draw of the shoe. */
  reflection: boolean;
  /** Atmospheric dust / velocity streak instance count. */
  particles: number;
  /** Subtle architectural orbital rings behind the sneaker. */
  rings: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: { dpr: [1, 2], antialias: true, reflection: true, particles: 64, rings: true },
  medium: { dpr: [1, 1.5], antialias: true, reflection: true, particles: 36, rings: true },
  low: { dpr: [0.75, 1], antialias: false, reflection: false, particles: 0, rings: false },
};

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

export interface WebGLProbe {
  supported: boolean;
  hardware: boolean;
}

export function detectQualityTier(hardware = true): QualityTier {
  if (!hardware) return "low";
  const nav = navigator as NavigatorHints;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  if (cores <= 2 || memory <= 2) return "low";
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse || cores <= 4 || memory <= 4) return "medium";
  return "high";
}

/** The visitor asked their browser to save data: skip the ~0.6 MB of 3D. */
export function prefersSaveData(): boolean {
  return Boolean((navigator as NavigatorHints).connection?.saveData);
}

function tryContext(failOnCaveat: boolean): boolean {
  try {
    const canvas = document.createElement("canvas");
    const opts = { failIfMajorPerformanceCaveat: failOnCaveat };
    const gl = (canvas.getContext("webgl2", opts) ||
      canvas.getContext("webgl", opts)) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Probes WebGL availability. Prefers hardware acceleration, and falls back to
 * a lightweight `"low"` tier if only a software/caveated context exists so the
 * 3D backdrop stays visible without overloading modest GPUs.
 */
export function probeWebGL(): WebGLProbe {
  if (tryContext(true)) return { supported: true, hardware: true };
  if (tryContext(false)) return { supported: true, hardware: false };
  return { supported: false, hardware: false };
}

export function canUseWebGL(): boolean {
  return probeWebGL().supported;
}
