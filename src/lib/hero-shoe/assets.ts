/**
 * Kept free of three.js imports so the page can reference the asset (e.g. to
 * start downloading it early) without pulling the 3D bundle into its chunk.
 *
 * Reconstructed from public/products/nike-air-max-tavas-red.webp with SF3D:
 * aligned to stage axes (toe +X, sole −Y, lateral showcase +Z), watertight
 * insole/outsole caps, 2048px WebP PBR textures, quantized geometry (~1.1 MB).
 */
export const SNEAKER_MODEL_URL = "/models/nike-air-max-tavas-red.glb";

/** Hint the browser to fetch the model alongside the lazily-loaded 3D code. */
export function preloadSneakerModel() {
  if (document.querySelector(`link[rel="preload"][href="${SNEAKER_MODEL_URL}"]`)) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "fetch";
  link.href = SNEAKER_MODEL_URL;
  link.crossOrigin = "anonymous";
  document.head.appendChild(link);
}
