"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import {
  AdditiveBlending,
  Color,
  InstancedMesh,
  MeshBasicMaterial,
  NormalBlending,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
  type Group,
} from "three";

export interface AtmosphereHandle {
  update(params: {
    dt: number;
    time: number;
    velocity: number;
    energy: number;
    sweep: number;
    spinRate: number;
    progress: number;
    mirror: 1 | -1;
  }): void;
}

interface VelocityParticlesProps {
  ref?: Ref<AtmosphereHandle>;
  count: number;
  accent: string;
  ink: string;
  paper: string;
  isDark: boolean;
}

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  size: number;
  driftPhase: number;
  driftSpeed: number;
  parallax: number;
  isAccent: boolean;
}

/** Deterministic PRNG so particle distribution stays pure across mounts. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPAN_Y = 7.6;
const HALF_Y = SPAN_Y / 2;

/**
 * Floating ambient dust particles that stretch into subtle vertical motion
 * streaks during fast scrolls — flowing upward when scrolling down and
 * downward when scrolling up, like camera depth parallax in a 3D product film.
 */
export function VelocityParticles({
  ref,
  count,
  accent,
  ink,
  paper,
  isDark,
}: VelocityParticlesProps) {
  const meshRef = useRef<InstancedMesh>(null);
  const scratch = useMemo(() => new Object3D(), []);

  const seeds = useMemo<ParticleSeed[]>(() => {
    const rand = mulberry32(20261206);
    const items: ParticleSeed[] = [];
    for (let i = 0; i < count; i++) {
      // Spread in a wide elliptical volume with a softer corridor around dead centre.
      const x = (rand() * 2 - 1) * 5.8;
      const y = (rand() * 2 - 1) * HALF_Y;
      const z = -4.2 + rand() * 5.6;
      const parallax = 0.55 + ((z + 4.2) / 5.6) * 0.95;
      items.push({
        x,
        y,
        z,
        size: 0.018 + rand() * 0.026,
        driftPhase: rand() * Math.PI * 2,
        driftSpeed: 0.35 + rand() * 0.65,
        parallax,
        isAccent: rand() < 0.36,
      });
    }
    return items;
  }, [count]);

  const positionsY = useMemo(() => new Float32Array(seeds.map((s) => s.y)), [seeds]);

  const geometry = useMemo(() => new PlaneGeometry(1, 1), []);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: isDark ? 0.36 : 0.28,
        depthWrite: false,
        blending: isDark ? AdditiveBlending : NormalBlending,
      }),
    [isDark],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  // Assign per-instance brand-red vs neutral colours once per theme/count.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || count <= 0) return;
    const red = new Color(accent);
    const neutral = new Color(isDark ? paper : ink);
    for (let i = 0; i < seeds.length; i++) {
      mesh.setColorAt(i, seeds[i].isAccent ? red : neutral);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, seeds, accent, ink, paper, isDark]);

  useImperativeHandle(
    ref,
    () => ({
      update({ dt, time, velocity, energy }) {
        const mesh = meshRef.current;
        if (!mesh || count <= 0) return;

        // Scroll DOWN (+velocity) pushes ambient particles UP (+Y in Three.js).
        const scrollFlow = (velocity / 900) * dt;
        const streakStretch = 1 + energy * 11.5;
        const widthThin = 1 - energy * 0.42;

        material.opacity = (isDark ? 0.24 : 0.16) + energy * (isDark ? 0.34 : 0.24);

        for (let i = 0; i < seeds.length; i++) {
          const s = seeds[i];
          let y = positionsY[i] + (0.045 * s.driftSpeed * dt + scrollFlow * s.parallax);
          if (y > HALF_Y) y -= SPAN_Y;
          else if (y < -HALF_Y) y += SPAN_Y;
          positionsY[i] = y;

          const swayX = Math.sin(time * s.driftSpeed + s.driftPhase) * 0.08;
          scratch.position.set(s.x + swayX, y, s.z);
          scratch.rotation.set(0, 0, 0);
          scratch.scale.set(
            s.size * widthThin,
            s.size * (1 + (streakStretch - 1) * s.parallax),
            1,
          );
          scratch.updateMatrix();
          mesh.setMatrixAt(i, scratch.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      },
    }),
    [count, seeds, positionsY, scratch, material, isDark],
  );

  if (count <= 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, count]}
      frustumCulled={false}
      renderOrder={0}
    />
  );
}

interface OrbitalRingsProps {
  ref?: Ref<AtmosphereHandle>;
  accent: string;
  ink: string;
  paper: string;
  isDark: boolean;
}

/**
 * Twin ultra-thin architectural rings orbiting the sneaker stage. Quiet at
 * idle, subtly tilting, expanding, and brightening with fast scroll velocity.
 */
export function OrbitalRings({ ref, accent, ink, paper, isDark }: OrbitalRingsProps) {
  const groupRef = useRef<Group>(null);
  const outerRef = useRef<Group>(null);
  const innerRef = useRef<Group>(null);
  const angleRef = useRef(0);

  const resources = useMemo(() => {
    const outerGeo = new TorusGeometry(0.86, 0.0032, 12, 96);
    const innerGeo = new TorusGeometry(0.68, 0.0022, 10, 80, Math.PI * 1.42);
    const outerMat = new MeshBasicMaterial({
      color: new Color(isDark ? paper : ink),
      transparent: true,
      opacity: isDark ? 0.1 : 0.075,
      depthWrite: false,
    });
    const innerMat = new MeshBasicMaterial({
      color: new Color(accent),
      transparent: true,
      opacity: isDark ? 0.24 : 0.19,
      depthWrite: false,
    });
    return { outerGeo, innerGeo, outerMat, innerMat };
  }, [accent, ink, paper, isDark]);

  useEffect(
    () => () => {
      resources.outerGeo.dispose();
      resources.innerGeo.dispose();
      resources.outerMat.dispose();
      resources.innerMat.dispose();
    },
    [resources],
  );

  useImperativeHandle(
    ref,
    () => ({
      update({ dt, energy, sweep, spinRate, progress, mirror }) {
        const g = groupRef.current;
        const outer = outerRef.current;
        const inner = innerRef.current;
        if (!g || !outer || !inner) return;

        angleRef.current += (0.22 + spinRate * 0.45) * dt;
        const a = angleRef.current;

        const expand = 1 + energy * 0.11;
        g.scale.setScalar(expand);
        g.rotation.set(
          Math.PI * 0.36 + Math.sin(progress * Math.PI * 2) * 0.24 + sweep * 0.28,
          (progress * Math.PI * 1.2) * mirror,
          -0.22 * mirror - sweep * 0.18,
        );

        outer.rotation.z = a * 0.55 * mirror;
        inner.rotation.z = -a * 1.15 * mirror;
        inner.rotation.x = 0.28 + sweep * 0.22;

        resources.outerMat.opacity = (isDark ? 0.08 : 0.065) + energy * 0.11;
        resources.innerMat.opacity = (isDark ? 0.22 : 0.17) + energy * 0.28;
      },
    }),
    [resources, isDark],
  );

  return (
    <group ref={groupRef} position-y={-0.02}>
      <group ref={outerRef}>
        <mesh geometry={resources.outerGeo} material={resources.outerMat} renderOrder={0} />
      </group>
      <group ref={innerRef}>
        <mesh geometry={resources.innerGeo} material={resources.innerMat} renderOrder={0} />
      </group>
    </group>
  );
}
