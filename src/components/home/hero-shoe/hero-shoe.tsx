"use client";

import dynamic from "next/dynamic";
import {
  Component,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { preloadSneakerModel } from "@/lib/hero-shoe/assets";
import { readBrandPalette, type BrandPalette } from "@/lib/hero-shoe/palette";
import {
  canUseWebGL,
  detectQualityTier,
  prefersSaveData,
  type QualityTier,
} from "@/lib/hero-shoe/quality";
import { createStageMetrics, measureStage } from "@/lib/hero-shoe/stage-metrics";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

// three.js + react-three-fiber live in their own chunk, fetched only on the
// client, after hydration, once the browser is idle.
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

type Status = "pending" | "loading" | "ready" | "unavailable";

interface HeroShoeProps {
  /** The hero section: the canvas covers it, scroll progress is measured on it. */
  heroRef: RefObject<HTMLElement | null>;
}

/**
 * The homepage hero's 3D sneaker. Renders two layers into the hero:
 *  - a canvas covering the whole hero, behind the copy (z-1 < z-10), and
 *  - an empty "stage" box that CSS positions: beside the copy from `lg` up
 *    (logical `end-0`, so it mirrors in Kurdish/Arabic), below it on smaller
 *    screens. The scene lens-shifts its camera so the shoe stands there.
 * Without WebGL, with Save-Data, or on any error the hero simply keeps its
 * original look.
 */
export const HeroShoe = memo(function HeroShoe({ heroRef }: HeroShoeProps) {
  const { dir } = useI18n();
  const reducedMotion = usePrefersReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const metrics = useRef(createStageMetrics());
  const [status, setStatus] = useState<Status>("pending");
  const [device, setDevice] = useState<{ tier: QualityTier; palette: BrandPalette } | null>(null);
  const [inView, setInView] = useState(true);

  // Capability check + lazy start, off the critical path.
  useEffect(() => {
    const start = () => {
      if (prefersSaveData() || !canUseWebGL()) {
        setStatus("unavailable");
        return;
      }
      preloadSneakerModel();
      setDevice({ tier: detectQualityTier(), palette: readBrandPalette() });
      setStatus("loading");
    };
    // Safari has no requestIdleCallback; a short timeout is the fallback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 200);
    return () => clearTimeout(id);
  }, []);

  // Layout → stage metrics, kept outside React state (read every frame).
  useEffect(() => {
    const hero = heroRef.current;
    const stage = stageRef.current;
    if (!hero || !stage) return;
    const m = metrics.current;
    const measure = () => measureStage(m, hero, stage);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(hero);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [heroRef]);

  // Pause rendering entirely while the hero is off screen.
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: "80px 0px",
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [heroRef]);

  const onReady = useCallback(() => setStatus("ready"), []);
  const onError = useCallback(() => setStatus("unavailable"), []);

  const mounted = device && (status === "loading" || status === "ready");
  const ready = status === "ready";

  return (
    <>
      <div
        ref={stageRef}
        aria-hidden
        className={cn(
          "pointer-events-none relative z-0 mt-8 h-64 sm:h-80 md:h-88",
          "lg:absolute lg:inset-y-0 lg:inset-e-4 lg:mt-0 lg:h-auto lg:w-[42%] xl:w-[44%]",
          status === "unavailable" && "hidden",
        )}
      >
        {/* Brand-red halo the shoe floats in front of. */}
        <div className="absolute inset-[16%] rounded-full bg-raven-red/15 blur-3xl" />
        {/* Loading: a quiet pulse where the shoe will appear. */}
        <div
          className={cn(
            "absolute inset-0 grid place-items-center transition-opacity duration-700",
            ready ? "opacity-0" : "opacity-100",
          )}
        >
          <div className="h-14 w-14 rounded-full border border-white/20 animate-rvpulse motion-reduce:animate-none" />
        </div>
      </div>

      {mounted && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 z-1 transition-opacity duration-1000 ease-out",
            ready ? "opacity-100" : "opacity-0",
          )}
        >
          <SceneBoundary onError={onError}>
            <ShoeCanvas
              metrics={metrics}
              dir={dir}
              reducedMotion={reducedMotion}
              active={inView}
              tier={device.tier}
              palette={device.palette}
              onReady={onReady}
              onError={onError}
            />
          </SceneBoundary>
        </div>
      )}
    </>
  );
});
