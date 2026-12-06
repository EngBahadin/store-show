"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { NeutralToneMapping, PerspectiveCamera, type Group } from "three";

import type { BrandPalette } from "@/lib/hero-shoe/palette";
import { QUALITY, type QualityTier } from "@/lib/hero-shoe/quality";
import { ScrollVelocityTracker } from "@/lib/hero-shoe/scroll-velocity";
import { ShoeMotion } from "@/lib/hero-shoe/shoe-motion";
import { heroScrollProgress, type StageMetrics } from "@/lib/hero-shoe/stage-metrics";

import { useSneaker } from "./sneaker";
import { StageFloor, type StageFloorHandle } from "./stage-floor";
import { StudioEnvironment } from "./studio-environment";

/** Long-lens product photography: little perspective distortion. */
const FOV = 26;
const CAMERA_DISTANCE = 10;
/** Floor height in model units (shoe normalised to length 1, centred). */
const FLOOR_Y = -0.5;
/**
 * The area the composition needs, in model units, fitted into the CSS stage:
 * shoe plus float headroom, floor pool and reflection.
 */
const STAGE_FIT = { width: 1.3, height: 1.02, centerY: -0.12 };
const MAX_DT = 1 / 20;

export interface ShoeCanvasProps {
  metrics: RefObject<StageMetrics>;
  /** Mirrors the composition for right-to-left layouts. */
  dir: "ltr" | "rtl";
  reducedMotion: boolean;
  /** False while the hero is off screen: the loop is paused entirely. */
  active: boolean;
  tier: QualityTier;
  palette: BrandPalette;
  onReady: () => void;
  onError: () => void;
}

interface ExperienceProps {
  metrics: RefObject<StageMetrics>;
  mirror: 1 | -1;
  reducedMotion: boolean;
  reflection: boolean;
  palette: BrandPalette;
  onReady: () => void;
  onSlow: () => void;
}

function Experience({ metrics, mirror, reducedMotion, reflection, palette, onReady, onSlow }: ExperienceProps) {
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
  const ready = useRef(false);
  const perf = useRef({ time: 0, frames: 0, warmup: 2 });

  // Compile every shader before the first visible frame (asynchronously where
  // KHR_parallel_shader_compile exists), then fade in: no hitch on reveal.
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

  // On-demand mode (reduced motion) only draws when asked: redraw on re-layout.
  useEffect(() => {
    const listeners = metrics.current.listeners;
    const redraw = () => invalidate();
    listeners.add(redraw);
    return () => {
      listeners.delete(redraw);
    };
  }, [metrics, invalidate]);

  useFrame((state, delta) => {
    const m = metrics.current;
    if (m.width === 0 || m.height === 0) return;
    const camera = state.camera as PerspectiveCamera;
    const dt = Math.min(delta, MAX_DT);

    // ---- Motion -----------------------------------------------------------
    const scrollY = window.scrollY;
    const velocity = tracker.sample(scrollY, delta);
    const pose = ready.current
      ? motion.update({
          dt,
          velocity,
          progress: heroScrollProgress(m, scrollY),
          reducedMotion,
        })
      : motion.pose;

    // ---- Shoe + reflection ------------------------------------------------
    // Right-to-left layouts get the mirror image of the LTR pose. It is made
    // by rotation (yaw → π − yaw, roll → −roll) rather than a negative scale,
    // so lettering on the sole and tongue never reads backwards.
    const yaw = mirror === 1 ? pose.yaw : Math.PI - pose.yaw;
    const roll = pose.roll * mirror;
    for (const [float, turn] of [
      [floatGroup.current, pivot.current],
      [reflectionFloat.current, reflectionPivot.current],
    ] as const) {
      if (!float || !turn) continue;
      float.position.y = pose.lift;
      turn.rotation.set(roll, yaw, pose.pitch);
      turn.scale.setScalar(pose.scale);
    }
    floor.current?.update(yaw, pose.lift);

    // ---- Placement: fit the composition into the CSS stage ----------------
    // px per world unit at the shoe's distance, then model units → px.
    const pxPerUnit = m.height / (2 * CAMERA_DISTANCE * Math.tan((FOV * Math.PI) / 360));
    const pxPerModel = Math.min(m.stageWidth / STAGE_FIT.width, m.stageHeight / STAGE_FIT.height);
    const stageScale = pxPerModel / pxPerUnit;
    rig.current?.scale.setScalar(stageScale);

    sneaker.setReflectionFloor(FLOOR_Y * stageScale, 0.28 * stageScale);

    // Lens shift puts the shoe's centre on the stage element; scroll progress
    // drifts it gently toward the middle of the hero and lets it lag behind
    // the page (parallax), all in screen space so the orbit stays centred.
    const towardCenter = Math.sign(m.width / 2 - m.stageX);
    const originX = m.stageX + towardCenter * pose.progress * 0.07 * m.stageWidth;
    const originY = m.stageY + STAGE_FIT.centerY * pxPerModel + pose.progress * 0.12 * m.stageHeight;
    camera.setViewOffset(m.width, m.height, m.width / 2 - originX, m.height / 2 - originY, m.width, m.height);

    // ---- Camera orbit -------------------------------------------------------
    const r = CAMERA_DISTANCE * pose.camDistance;
    const az = pose.camAzimuth * mirror;
    const el = pose.camElevation;
    camera.position.set(r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az));
    camera.lookAt(0, 0, 0);

    // ---- Adaptive quality: step down if frames are consistently slow ------
    if (!ready.current || reducedMotion || delta > 0.2) return;
    const p = perf.current;
    p.time += delta;
    p.frames++;
    if (p.time >= 2) {
      const fps = p.frames / p.time;
      p.time = 0;
      p.frames = 0;
      if (p.warmup > 0) p.warmup--;
      else if (fps < 45) {
        p.warmup = 1;
        onSlow();
      }
    }
  });

  return (
    <>
      <StudioEnvironment accent={palette.red} ink={palette.ink} />
      <group ref={rig}>
        {/* Key from the reading side, red rim from behind the shoe toward the
            hero's existing red glow; the light rig mirrors with the layout. */}
        <group scale-x={mirror}>
          <directionalLight position={[-3, 5, 4]} intensity={1.8} color={palette.paper} />
          <directionalLight position={[4, 2.5, -5]} intensity={2.5} color={palette.red} />
        </group>
        <hemisphereLight args={[palette.paper, palette.ink, 0.35]} />

        <group ref={floatGroup}>
          <group ref={pivot} rotation-order="YZX">
            <primitive object={sneaker.shoe} />
          </group>
        </group>

        {sneaker.reflection && (
          // Mirror image about the floor plane.
          <group position-y={FLOOR_Y * 2} scale-y={-1}>
            <group ref={reflectionFloat}>
              <group ref={reflectionPivot} rotation-order="YZX">
                <primitive object={sneaker.reflection} />
              </group>
            </group>
          </group>
        )}

        <StageFloor ref={floor} y={FLOOR_Y} core={palette.paper} rim={palette.red} />
      </group>
    </>
  );
}

/** Default export so the page can `next/dynamic` it: three.js loads lazily. */
export default function ShoeCanvas({
  metrics,
  dir,
  reducedMotion,
  active,
  tier,
  palette,
  onReady,
  onError,
}: ShoeCanvasProps) {
  const settings = QUALITY[tier];
  const [quality, setQuality] = useState({ maxDpr: settings.dpr[1], reflection: settings.reflection });

  // Called by the frame-rate governor: lower the resolution first, then drop
  // the reflection; past that there is nothing left worth cutting.
  const onSlow = useCallback(
    () =>
      setQuality((q) =>
        q.maxDpr > 1
          ? { ...q, maxDpr: Math.max(1, q.maxDpr - 0.25) }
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
      frameloop={reducedMotion ? "demand" : active ? "always" : "never"}
      camera={{ fov: FOV, near: 0.1, far: 60, position: [0, 1.5, CAMERA_DISTANCE] }}
      gl={{
        alpha: true,
        antialias: settings.antialias,
        powerPreference: "default",
        toneMapping: NeutralToneMapping,
        toneMappingExposure: 1.05,
      }}
      // No pointer interaction in this scene: skip R3F's scroll-time
      // re-measuring and let clicks fall through to the hero content.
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
          mirror={dir === "rtl" ? -1 : 1}
          reducedMotion={reducedMotion}
          reflection={quality.reflection}
          palette={palette}
          onReady={onReady}
          onSlow={onSlow}
        />
      </Suspense>
    </Canvas>
  );
}
