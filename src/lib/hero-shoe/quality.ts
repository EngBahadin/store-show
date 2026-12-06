/**
 * Device capability checks for the hero 3D scene. Everything here runs on the
 * client only (the site is a static export, so there is no request to sniff).
 */

export type QualityTier = "high" | "medium" | "low";

export interface QualitySettings {
  /** Device-pixel-ratio range handed to the renderer. */
  dpr: [number, number];
  antialias: boolean;
  /** Mirrored floor reflection: one extra draw of the shoe. */
  reflection: boolean;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: { dpr: [1, 2], antialias: true, reflection: true },
  medium: { dpr: [1, 1.5], antialias: true, reflection: true },
  low: { dpr: [1, 1.25], antialias: false, reflection: false },
};

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

export function detectQualityTier(): QualityTier {
  const nav = navigator as NavigatorHints;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  if (cores <= 2 || memory <= 2) return "low";
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse || cores <= 4 || memory <= 4) return "medium";
  return "high";
}

/** The visitor asked their browser to save data: skip the ~1 MB of 3D. */
export function prefersSaveData(): boolean {
  return Boolean((navigator as NavigatorHints).connection?.saveData);
}

/**
 * True when a hardware-accelerated WebGL context can be created. Software
 * rasterisers report a "major performance caveat"; on those the static hero
 * is the better experience, so they get it.
 */
export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const opts = { failIfMajorPerformanceCaveat: true };
    const gl = (canvas.getContext("webgl2", opts) ||
      canvas.getContext("webgl", opts)) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
