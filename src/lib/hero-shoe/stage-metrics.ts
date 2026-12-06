import { clamp } from "./math";

/**
 * Full-page viewport & opening hero stage metrics measured from the DOM.
 *
 * The WebGL canvas is fixed to the full viewport (`inset-0`) so the 3D sneaker
 * plays behind every homepage section. At the very top of the page, the shoe
 * anchors cleanly into the hero's responsive (and RTL-mirrored) stage slot; as
 * the visitor scrolls down, it smoothly lifts off the hero slot and glides
 * across the viewport through all remaining sections (and rewinds when
 * scrolling back to the top).
 *
 * Stored in a mutable object read per frame so resizes never re-render React.
 */
export interface StageMetrics {
  /** Fixed viewport canvas size, CSS px. */
  width: number;
  height: number;
  /** True when the opening hero stage box has a non-zero layout size. */
  hasHeroStage: boolean;
  /** Hero stage centre in document coordinates, CSS px. */
  heroStageX: number;
  heroStageDocY: number;
  /** Hero stage dimensions, CSS px. */
  heroStageWidth: number;
  heroStageHeight: number;
  /** Hero offset from top of document & height, CSS px. */
  heroTop: number;
  heroHeight: number;
  /** Scroll range covered by the homepage container, CSS px. */
  pageStart: number;
  pageEnd: number;
  /** Called after every re-measure (e.g. to request a frame on demand). */
  listeners: Set<() => void>;
}

export function createStageMetrics(): StageMetrics {
  return {
    width: 0,
    height: 0,
    hasHeroStage: false,
    heroStageX: 0,
    heroStageDocY: 0,
    heroStageWidth: 0,
    heroStageHeight: 0,
    heroTop: 0,
    heroHeight: 0,
    pageStart: 0,
    pageEnd: 1,
    listeners: new Set(),
  };
}

export function measureStage(
  metrics: StageMetrics,
  page: HTMLElement | null,
  hero: HTMLElement | null,
  heroStage: HTMLElement | null,
) {
  const scrollY = window.scrollY;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  metrics.width = vw;
  metrics.height = vh;

  if (hero) {
    const h = hero.getBoundingClientRect();
    metrics.heroTop = h.top + scrollY;
    metrics.heroHeight = Math.max(h.height, 1);
  } else {
    metrics.heroTop = 0;
    metrics.heroHeight = Math.max(vh * 0.7, 1);
  }

  if (heroStage) {
    const s = heroStage.getBoundingClientRect();
    metrics.hasHeroStage = s.width > 16 && s.height > 16;
    metrics.heroStageX = s.left + s.width / 2;
    metrics.heroStageDocY = s.top + scrollY + s.height / 2;
    metrics.heroStageWidth = s.width;
    metrics.heroStageHeight = s.height;
  } else {
    metrics.hasHeroStage = false;
  }

  const docMaxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
  if (page) {
    const p = page.getBoundingClientRect();
    const pageBottomScroll = p.bottom + scrollY - vh;
    metrics.pageStart = 0;
    metrics.pageEnd = Math.max(1, Math.min(docMaxScroll, pageBottomScroll > 120 ? pageBottomScroll : docMaxScroll));
  } else {
    metrics.pageStart = 0;
    metrics.pageEnd = docMaxScroll;
  }

  metrics.listeners.forEach((listener) => listener());
}

/** Normalised scroll progress across the entire homepage: 0 (top) → 1 (bottom). */
export function pageScrollProgress(metrics: StageMetrics, scrollY: number): number {
  const span = Math.max(1, metrics.pageEnd - metrics.pageStart);
  return clamp((scrollY - metrics.pageStart) / span, 0, 1);
}

/** How far the opening hero has exited the top of the viewport: 0 → 1. */
export function heroExitProgress(metrics: StageMetrics, scrollY: number): number {
  if (metrics.heroHeight <= 0) return 1;
  return clamp((scrollY - Math.max(0, metrics.heroTop - 96)) / (metrics.heroHeight * 0.75), 0, 1);
}
