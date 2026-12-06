export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Frame-rate independent exponential approach toward `target`.
 * `lambda` is the response rate in 1/s: ~1 feels floaty, ~10 feels snappy.
 * Unlike a fixed lerp factor it behaves identically at 30, 60 and 120 fps.
 */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

/** Soft saturation: linear for small inputs, approaching ±1 for large ones. */
export const saturate = (value: number, knee: number) => Math.tanh(value / knee);
