/**
 * Kept free of three.js imports so the page can reference the asset (e.g. to
 * start downloading it early) without pulling the 3D bundle into its chunk.
 *
 * Baked from the Khronos "MaterialsVariantsShoe" sample (© Shopify, CC BY 4.0):
 * "Street" variant, accents shifted to RAVEN red, WebP textures, meshopt
 * geometry, ~0.6 MB. Attribution and provenance: public/models/CREDITS.md.
 */
export const SNEAKER_MODEL_URL = "/models/raven-sneaker.glb";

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
