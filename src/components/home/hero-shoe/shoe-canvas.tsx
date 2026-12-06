"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  NeutralToneMapping,
  PerspectiveCamera,
  type DirectionalLight,
  type Group,
} from "three";

import { clamp, lerp } from "@/lib/hero-shoe/math";
import type { BrandPalette } from "@/lib/hero-shoe/palette";
import { QUALITY, type QualityTier } from "@/lib/hero-shoe/quality";
import { ScrollVelocityTracker } from "@/lib/hero-shoe/scroll-velocity";
import { ShoeMotion } from "@/lib/hero-shoe/shoe-motion";
import {
  heroExitProgress,
  pageScrollProgress,
  type StageMetrics,
} from "@/lib/hero-shoe/stage-metrics";

import { OrbitalRings, VelocityParticles, type AtmosphereHandle } from "./atmosphere";
import { useSneaker } from "./sneaker";
import { StageFloor, type StageFloorHandle } from "./stage-floor";
import { StudioEnvironment } from "./studio-environment";

const BASE_FOV = 26;
const CAMERA_DISTANCE = 10;
/** Floor height in model units (shoe normalised to length 1, centred). */
const FLOOR_Y = -0.5;
/** Composition footprint inside the opening hero stage box (model units). */
const STAGE_FIT = { width: 1.28, height: 1.0, centerY: -0.1 };
const MAX_DT = 1 / 20;

export interface ShoeCanvasProps {
  metrics: RefObject<StageMetrics>;
  /** Optional ambient radial glow element tracked behind the shoe (zero React re-renders). */
  spotlightRef: RefObject<HTMLDivElement | null>;
  /** Optional 2px cinema scroll-video timeline bar updated per frame. */
  progressBarRef: RefObject<HTMLDivElement | null>;
  /** Mirrors lateral choreography for right-to-left layouts (ku / ar). */
  dir: "ltr" | "rtl";
  /** True when `.dark` theme is active on `<html>`. */
  isDark: boolean;
  reducedMotion: boolean;
  /** False while the browser tab is hidden: pauses the loop completely. */
  active: boolean;
  tier: QualityTier;
  palette: BrandPalette;
  onReady: () => void;
  onError: () => void;
}

interface ExperienceProps {
  metrics: RefObject<StageMetrics>;
  spotlightRef: RefObject<HTMLDivElement | null>;
  progressBarRef: RefObject<HTMLDivElement | null>;
  mirror: 1 | -1;
  isDark: boolean;
  reducedMotion: boolean;
  active: boolean;
  reflection: boolean;
  particleCount: number;
  rings: boolean;
  palette: BrandPalette;
  onReady: () => void;
  onSlow: () => void;
}

function Experience({
  metrics,
  spotlightRef,
  progressBarRef,
  mirror,
  isDark,
  reducedMotion,
  active,
  reflection,
  particleCount,
  rings,
  palette,
  onReady,
  onSlow,
}: ExperienceProps) {
  const sneaker = useSneaker(reflection);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);

  const motion = useMemo(() => new ShoeMotion(), []);
  const tracker = useMemo(() => new ScrollVelocityTracker(), []);

  const rig = useRef<Group>(null);
  const floatGroup = useRef<Group>(null);
  const pivot = useRef<Group>(null);
  const reflectionFloat = useRef<Group>(null);
  const reflectionPivot = useRef<Group>(null);
  const floor = useRef<StageFloorHandle>(null);
  const particlesRef = useRef<AtmosphereHandle>(null);
  const ringsRef = useRef<AtmosphereHandle>(null);
  const keyLight = useRef<DirectionalLight>(null);
  const rimLight = useRef<DirectionalLight>(null);

  const ready = useRef(false);
  const perf = useRef({ time: 0, frames: 0, warmup: 2 });

  // Snap to the current scroll offset on mount so reloading mid-page starts on frame.
  useEffect(() => {
    const m = metrics.current;
    const sy = window.scrollY;
    motion.snapProgress(pageScrollProgress(m, sy), heroExitProgress(m, sy));
  }, [metrics, motion]);

  // Reset velocity tracking whenever the tab resumes so pause gaps aren't treated as flicks.
  useEffect(() => {
    if (active) tracker.reset();
  }, [active, tracker]);

  // Compile all shaders before reveal to prevent a first-frame hitch.
  useEffect(() => {
    let cancelled = false;
    const { gl, scene, camera } = get();
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => {
        if (cancelled) return;
        ready.current = true;
        invalidate();
        onReady();
      });
    return () => {
      cancelled = true;
    };
  }, [get, invalidate, onReady]);

  // Redraw on layout changes (and passive scroll when reduced motion uses on-demand mode).
  useEffect(() => {
    const listeners = metrics.current.listeners;
    const redraw = () => invalidate();
    listeners.add(redraw);
    if (reducedMotion) {
      window.addEventListener("scroll", redraw, { passive: true });
    }
    return () => {
      listeners.delete(redraw);
      if (reducedMotion) {
        window.removeEventListener("scroll", redraw);
      }
    };
  }, [metrics, invalidate, reducedMotion]);

  // Re-trigger one frame if theme changes in reduced-motion on-demand mode.
  useEffect(() => {
    invalidate();
  }, [isDark, mirror, invalidate]);

  useFrame((state, delta) => {
    const m = metrics.current;
    if (m.width === 0 || m.height === 0) return;

    const camera = state.camera as PerspectiveCamera;
    const dt = Math.min(Math.max(delta, 1 / 240), MAX_DT);

    // ---- Scroll sampling (top ↔ bottom, slow vs fast) ---------------------
    const scrollY = window.scrollY;
    const vel = tracker.sample(scrollY, delta);
    const rawProgress = pageScrollProgress(m, scrollY);
    const rawHeroExit = heroExitProgress(m, scrollY);

    const pose = ready.current
      ? motion.update({
          dt,
          velocity: vel.velocity,
          sustainedVelocity: vel.sustained,
          acceleration: vel.acceleration,
          progress: rawProgress,
          heroExit: rawHeroExit,
          reducedMotion,
        })
      : motion.rest(rawProgress, rawHeroExit);

    // ---- Sneaker + mirrored floor reflection ------------------------------
    // RTL mirrors by rotation (yaw → π − yaw, roll → −roll) rather than a
    // negative X scale so sole/tongue marks never flip backwards.
    const yaw = mirror === 1 ? pose.yaw : Math.PI - pose.yaw;
    const roll = pose.roll * mirror;

    for (const [float, turn] of [
      [floatGroup.current, pivot.current],
      [reflectionFloat.current, reflectionPivot.current],
    ] as const) {
      if (!float || !turn) continue;
      float.position.y = pose.lift;
      turn.rotation.set(roll, yaw, pose.pitch);
    }

    floor.current?.update(yaw, pose.lift, pose.floorStrength, pose.energy);

    // ---- Dynamic studio lighting ------------------------------------------
    if (rimLight.current) {
      rimLight.current.intensity = pose.rimIntensity * (isDark ? 1 : 0.85);
      rimLight.current.position.set(
        4 + Math.sin(pose.progress * Math.PI * 2) * 1.4,
        2.4 + pose.sweep * 1.2,
        -5,
      );
    }
    if (keyLight.current) {
      keyLight.current.intensity = (isDark ? 1.85 : 2.35) + pose.energy * 0.3;
      keyLight.current.position.set(
        -3 + Math.cos(pose.progress * Math.PI) * 1.1,
        5.0,
        4.2,
      );
    }

    // ---- Placement: anchor to Hero at top, glide full-viewport below ------
    const isCompact = m.width < 1024;
    const latScale = isCompact ? 0.36 : 1.0;

    const bgBasePx = isCompact
      ? Math.min(m.width * 0.68, m.height * 0.44)
      : Math.min(m.width * 0.48, m.height * 0.54);
    const bgOriginX = m.width * (0.5 + pose.screenX * mirror * latScale);
    const bgOriginY = m.height * (0.5 + pose.screenY);

    let originX = bgOriginX;
    let originY = bgOriginY;
    let pxPerModel = bgBasePx * pose.scale;

    if (m.hasHeroStage) {
      const heroBasePx = Math.min(
        m.heroStageWidth / STAGE_FIT.width,
        m.heroStageHeight / STAGE_FIT.height,
        m.width * 0.56,
        m.height * 0.64,
      );
      const heroOriginX = m.heroStageX;
      const heroOriginY = clamp(
        m.heroStageDocY - scrollY + STAGE_FIT.centerY * heroBasePx,
        m.height * 0.18,
        m.height * 0.86,
      );
      const b = pose.heroBlend;
      originX = lerp(heroOriginX, bgOriginX, b);
      originY = lerp(heroOriginY, bgOriginY, b);
      pxPerModel = lerp(heroBasePx, bgBasePx, b) * pose.scale;
    }

    const pxPerUnit =
      m.height / (2 * CAMERA_DISTANCE * Math.tan((pose.fov * Math.PI) / 360));
    const stageScale = Math.max(0.01, pxPerModel / pxPerUnit);
    rig.current?.scale.setScalar(stageScale);

    sneaker.setReflectionFloor(FLOOR_Y * stageScale, 0.28 * stageScale);
    sneaker.setReflectionOpacity((isDark ? 0.2 : 0.085) * pose.floorStrength);

    // Update FOV + screen-space lens shift in a single projection matrix rebuild.
    camera.fov = pose.fov;
    camera.setViewOffset(
      m.width,
      m.height,
      m.width / 2 - originX,
      m.height / 2 - originY,
      m.width,
      m.height,
    );

    // ---- Camera orbit -----------------------------------------------------
    const r = CAMERA_DISTANCE * pose.camDistance;
    const az = pose.camAzimuth * mirror;
    const el = pose.camElevation;
    camera.position.set(
      r * Math.cos(el) * Math.sin(az),
      r * Math.sin(el),
      r * Math.cos(el) * Math.cos(az),
    );
    camera.lookAt(0, 0, 0);

    // ---- Secondary 3D atmosphere (rings + velocity streaks) ---------------
    if (!reducedMotion) {
      const atmo = {
        dt,
        time: pose.time,
        velocity: vel.sustained,
        energy: pose.energy,
        sweep: pose.sweep,
        spinRate: pose.spinRate,
        progress: pose.progress,
        mirror,
      };
      particlesRef.current?.update(atmo);
      ringsRef.current?.update(atmo);
    }

    // ---- Synced CSS studio spotlight & cinema progress bar ----------------
    const spot = spotlightRef.current;
    if (spot) {
      const spotScale = (isCompact ? 0.82 : 1.0) * (1 + pose.energy * 0.34);
      spot.style.transform = `translate3d(${originX.toFixed(1)}px, ${originY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${spotScale.toFixed(3)})`;
      spot.style.opacity = (
        (isDark ? 0.42 : 0.24) +
        pose.energy * (isDark ? 0.36 : 0.22)
      ).toFixed(3);
    }

    const bar = progressBarRef.current;
    if (bar) {
      bar.style.transform = `scaleX(${pose.progress.toFixed(4)})`;
      bar.style.opacity = (0.45 + pose.energy * 0.55).toFixed(3);
    }

    // ---- Adaptive frame-rate governor -------------------------------------
    if (!ready.current || reducedMotion || delta > 0.2) return;
    const p = perf.current;
    p.time += delta;
    p.frames++;
    if (p.time >= 2.2) {
      const fps = p.frames / p.time;
      p.time = 0;
      p.frames = 0;
      if (p.warmup > 0) p.warmup--;
      else if (fps < 42) {
        p.warmup = 1;
        onSlow();
      }
    }
  });

  return (
    <>
      <StudioEnvironment
        accent={palette.red}
        ink={palette.ink}
        paper={palette.paper}
        isDark={isDark}
      />

      {!reducedMotion && particleCount > 0 && (
        <VelocityParticles
          ref={particlesRef}
          count={particleCount}
          accent={palette.red}
          ink={palette.ink}
          paper={palette.paper}
          isDark={isDark}
        />
      )}

      <group ref={rig}>
        {/* Directional studio lights mirror with LTR/RTL layout. */}
        <group scale-x={mirror}>
          <directionalLight
            ref={keyLight}
            position={[-3, 5, 4.2]}
            intensity={isDark ? 1.85 : 2.35}
            color={palette.paper}
          />
          <directionalLight
            ref={rimLight}
            position={[4, 2.4, -5]}
            intensity={isDark ? 2.6 : 2.2}
            color={palette.red}
          />
          {!isDark && (
            <directionalLight
              position={[3.5, -2.5, 3.5]}
              intensity={0.75}
              color="#ffffff"
            />
          )}
        </group>

        <hemisphereLight
          args={[
            palette.paper,
            isDark ? palette.ink : "#d9d6cf",
            isDark ? 0.38 : 0.82,
          ]}
        />

        {!reducedMotion && rings && (
          <OrbitalRings
            ref={ringsRef}
            accent={palette.red}
            ink={palette.ink}
            paper={palette.paper}
            isDark={isDark}
          />
        )}

        <group ref={floatGroup}>
          <group ref={pivot} rotation-order="YZX">
            <primitive object={sneaker.shoe} />
          </group>
        </group>

        {sneaker.reflection && (
          <group position-y={FLOOR_Y * 2} scale-y={-1}>
            <group ref={reflectionFloat}>
              <group ref={reflectionPivot} rotation-order="YZX">
                <primitive object={sneaker.reflection} />
              </group>
            </group>
          </group>
        )}

        <StageFloor
          ref={floor}
          y={FLOOR_Y}
          core={palette.paper}
          rim={palette.red}
          isDark={isDark}
        />
      </group>
    </>
  );
}

/** Default export so `HomeShoeBackdrop` can `next/dynamic` it off the SSR bundle. */
export default function ShoeCanvas({
  metrics,
  spotlightRef,
  progressBarRef,
  dir,
  isDark,
  reducedMotion,
  active,
  tier,
  palette,
  onReady,
  onError,
}: ShoeCanvasProps) {
  const settings = QUALITY[tier];
  const [quality, setQuality] = useState({
    maxDpr: settings.dpr[1],
    particles: settings.particles,
    rings: settings.rings,
    reflection: settings.reflection,
  });

  // Step down cost gradually if real-world FPS stays below 42.
  const onSlow = useCallback(
    () =>
      setQuality((q) =>
        q.maxDpr > 1
          ? { ...q, maxDpr: Math.max(1, q.maxDpr - 0.25) }
          : q.particles > 0
            ? { ...q, particles: 0 }
            : q.rings
              ? { ...q, rings: false }
              : q.reflection
                ? { ...q, reflection: false }
                : q,
      ),
    [],
  );

  return (
    <Canvas
      aria-hidden
      dpr={[settings.dpr[0], quality.maxDpr]}
      frameloop={!active ? "never" : reducedMotion ? "demand" : "always"}
      camera={{ fov: BASE_FOV, near: 0.1, far: 60, position: [0, 1.5, CAMERA_DISTANCE] }}
      gl={{
        alpha: true,
        antialias: settings.antialias,
        powerPreference: "high-performance",
        toneMapping: NeutralToneMapping,
        toneMappingExposure: isDark ? 1.08 : 1.12,
      }}
      resize={{ scroll: false }}
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onError();
        });
      }}
    >
      <Suspense fallback={null}>
        <Experience
          metrics={metrics}
          spotlightRef={spotlightRef}
          progressBarRef={progressBarRef}
          mirror={dir === "rtl" ? -1 : 1}
          isDark={isDark}
          reducedMotion={reducedMotion}
          active={active}
          reflection={quality.reflection}
          particleCount={quality.particles}
          rings={quality.rings}
          palette={palette}
          onReady={onReady}
          onSlow={onSlow}
        />
      </Suspense>
    </Canvas>
  );
}
