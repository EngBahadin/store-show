"use client";

import dynamic from "next/dynamic";
import {
  Component,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { preloadSneakerModel } from "@/lib/hero-shoe/assets";
import { readBrandPalette, type BrandPalette } from "@/lib/hero-shoe/palette";
import {
  detectQualityTier,
  prefersSaveData,
  probeWebGL,
  type QualityTier,
} from "@/lib/hero-shoe/quality";
import { createStageMetrics, measureStage } from "@/lib/hero-shoe/stage-metrics";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

// three.js + react-three-fiber live in their own lazy client chunk so SSR and
// initial HTML paint stay instant.
const ShoeCanvas = dynamic(() => import("./shoe-canvas"), { ssr: false });

/** A failed model load or WebGL error must never take the homepage down. */
class SceneBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function subscribeDarkClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

/** Tracks `next-themes`'s `.dark` class without hydration mismatch. */
function useIsDarkTheme(): boolean {
  return useSyncExternalStore(
    subscribeDarkClass,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function useTabVisible(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => !document.hidden,
    () => true,
  );
}

type Status = "pending" | "loading" | "ready" | "unavailable";

export interface HomeShoeBackdropProps {
  /** Wrapper holding all homepage sections, used to compute 0 → 1 scroll progress. */
  pageRef: RefObject<HTMLElement | null>;
  /** Opening hero section, used to blend out of the hero stage on scroll. */
  heroRef: RefObject<HTMLElement | null>;
  /** Empty responsive slot inside the hero where the sneaker starts at scrollY = 0. */
  heroStageRef: RefObject<HTMLDivElement | null>;
}

/**
 * Full-page, scroll-choreographed 3D sneaker video backdrop (`fixed inset-0 z-0`).
 *
 * Plays continuously behind every section of the homepage:
 *  - Anchors cleanly in the hero stage at `scrollY = 0` (mirrored in ku/ar RTL).
 *  - Scrubs forward (top → bottom) and backward (bottom → top) across 8 camera shots.
 *  - Separates slow careful scrolling (silky frame scrubbing) from fast flicks
 *    (signed flywheel spin, aerodynamic bank, FOV speed-zoom, red rim flare,
 *    and directional velocity streaks).
 *  - Adapts lighting, floor reflection & studio ambience to light and dark modes.
 *  - Respects `prefers-reduced-motion`, `Save-Data`, hidden tabs, and low-end GPUs.
 */
export const HomeShoeBackdrop = memo(function HomeShoeBackdrop({
  pageRef,
  heroRef,
  heroStageRef,
}: HomeShoeBackdropProps) {
  const { dir } = useI18n();
  const reducedMotion = usePrefersReducedMotion();
  const isDark = useIsDarkTheme();
  const tabVisible = useTabVisible();

  const metrics = useRef(createStageMetrics());
  const spotlightRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<Status>("pending");
  const [device, setDevice] = useState<{ tier: QualityTier; palette: BrandPalette } | null>(
    null,
  );

  // Capability check + lazy start, off the critical path.
  useEffect(() => {
    const start = () => {
      if (prefersSaveData()) {
        setStatus("unavailable");
        return;
      }
      const probe = probeWebGL();
      if (!probe.supported) {
        setStatus("unavailable");
        return;
      }
      preloadSneakerModel();
      setDevice({
        tier: detectQualityTier(probe.hardware),
        palette: readBrandPalette(),
      });
      setStatus("loading");
    };

    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 900 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 120);
    return () => clearTimeout(id);
  }, []);

  // Measure viewport, hero anchor slot, and full-page scroll span without re-rendering React.
  useEffect(() => {
    const m = metrics.current;
    const measure = () =>
      measureStage(m, pageRef.current, heroRef.current, heroStageRef.current);

    measure();
    const observer = new ResizeObserver(measure);
    if (pageRef.current) observer.observe(pageRef.current);
    if (heroRef.current) observer.observe(heroRef.current);
    if (heroStageRef.current) observer.observe(heroStageRef.current);
    observer.observe(document.documentElement);

    window.addEventListener("resize", measure);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [pageRef, heroRef, heroStageRef]);

  const onReady = useCallback(() => setStatus("ready"), []);
  const onError = useCallback(() => setStatus("unavailable"), []);

  const mounted = device && (status === "loading" || status === "ready");
  const ready = status === "ready";

  return (
    <>
      {/* Fixed full-viewport 3D studio stage sitting behind all homepage sections */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none transition-colors duration-500 bg-[#F3F2EE] dark:bg-[#060608]"
      >
        {/* Subtle studio cove gradient vignette */}
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-500",
            "bg-[radial-gradient(ellipse_90%_75%_at_50%_40%,rgba(255,255,255,0.85)_0%,rgba(232,229,223,0.45)_62%,rgba(214,210,203,0.55)_100%)]",
            "dark:bg-[radial-gradient(ellipse_90%_75%_at_50%_40%,rgba(24,24,27,0.55)_0%,rgba(6,6,8,0.92)_68%,rgba(0,0,0,1)_100%)]",
          )}
        />

        {/* Subtle architectural studio grid for depth parallax */}
        <div
          className="absolute inset-0 opacity-[0.032] dark:opacity-[0.045]"
          style={{
            backgroundImage:
              "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
            backgroundSize: "72px 72px",
          }}
        />

        {/* Volumetric brand-red spotlight tracking the sneaker's live screen position */}
        <div
          ref={spotlightRef}
          className="absolute top-0 left-0 h-[34rem] w-[34rem] sm:h-[44rem] sm:w-[44rem] rounded-full will-change-transform blur-3xl"
          style={{
            transform: "translate3d(72vw, 46vh, 0) translate(-50%, -50%)",
            opacity: isDark ? 0.36 : 0.2,
            background:
              "radial-gradient(circle, rgba(224,27,36,0.42) 0%, rgba(224,27,36,0.14) 38%, rgba(224,27,36,0) 72%)",
          }}
        />

        {/* Quiet ambient secondary glow anchoring the opposite corner */}
        <div className="absolute -bottom-32 -start-24 h-80 w-80 rounded-full bg-[#E01B24]/8 dark:bg-[#E01B24]/14 blur-3xl" />

        {/* Live 3D sneaker WebGL canvas */}
        {mounted && (
          <div
            className={cn(
              "absolute inset-0 transition-opacity duration-1000 ease-out",
              ready ? "opacity-100" : "opacity-0",
            )}
          >
            <SceneBoundary onError={onError}>
              <ShoeCanvas
                metrics={metrics}
                spotlightRef={spotlightRef}
                progressBarRef={progressBarRef}
                dir={dir}
                isDark={isDark}
                reducedMotion={reducedMotion}
                active={tabVisible}
                tier={device.tier}
                palette={device.palette}
                onReady={onReady}
                onError={onError}
              />
            </SceneBoundary>
          </div>
        )}
      </div>

      {/* Razor-thin cinema scroll-video timeline indicator right under the sticky header */}
      {ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-16 inset-x-0 z-30 h-[2px] bg-foreground/[0.06] dark:bg-white/[0.06]"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full bg-[#E01B24] will-change-transform ltr:origin-left rtl:origin-right shadow-[0_0_10px_rgba(224,27,36,0.65)]"
            style={{ transform: "scaleX(0)", opacity: 0.45 }}
          />
        </div>
      )}
    </>
  );
});
