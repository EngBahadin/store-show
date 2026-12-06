/**
 * Where the shoe should sit, measured from the DOM.
 *
 * The canvas covers the whole hero, but CSS decides where the shoe stands: a
 * "stage" element is laid out with ordinary responsive (and RTL-aware,
 * logical-property) classes, and the 3D camera is lens-shifted so the shoe
 * lands on that element. Layout stays in Tailwind; the scene just follows.
 *
 * Values live in a mutable object read by the render loop every frame, so a
 * resize never re-renders React.
 */
export interface StageMetrics {
  /** Canvas (= hero) size, CSS px. */
  width: number;
  height: number;
  /** Stage centre relative to the canvas' top-left corner, CSS px. */
  stageX: number;
  stageY: number;
  stageWidth: number;
  stageHeight: number;
  /** Hero offset from the top of the document and its height, CSS px. */
  heroTop: number;
  heroHeight: number;
  /** Called after every re-measure (e.g. to request a frame on demand). */
  listeners: Set<() => void>;
}

export function createStageMetrics(): StageMetrics {
  return {
    width: 0,
    height: 0,
    stageX: 0,
    stageY: 0,
    stageWidth: 0,
    stageHeight: 0,
    heroTop: 0,
    heroHeight: 0,
    listeners: new Set(),
  };
}

export function measureStage(metrics: StageMetrics, hero: HTMLElement, stage: HTMLElement) {
  const h = hero.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  metrics.width = h.width;
  metrics.height = h.height;
  metrics.stageX = s.left - h.left + s.width / 2;
  metrics.stageY = s.top - h.top + s.height / 2;
  metrics.stageWidth = s.width;
  metrics.stageHeight = s.height;
  metrics.heroTop = h.top + window.scrollY;
  metrics.heroHeight = h.height;
  metrics.listeners.forEach((listener) => listener());
}

/** How far the hero has scrolled out of the viewport: 0 → 1. */
export function heroScrollProgress(metrics: StageMetrics, scrollY: number) {
  if (metrics.heroHeight <= 0) return 0;
  const p = (scrollY - metrics.heroTop) / metrics.heroHeight;
  return p < 0 ? 0 : p > 1 ? 1 : p;
}
