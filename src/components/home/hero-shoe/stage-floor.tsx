"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { Color, ShaderMaterial, type Group } from "three";

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Soft studio light pool on the floor: core highlight + brand-red rim ring. */
const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uRim;
  uniform float uStrength;
  uniform float uCoreWeight;
  uniform float uRimWeight;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float core = pow(1.0 - smoothstep(0.0, 0.9, r), 2.2);
    float ring = smoothstep(0.24, 0.58, r) * (1.0 - smoothstep(0.58, 1.0, r));
    float wc = core * uCoreWeight;
    float wr = ring * uRimWeight;
    float a = (wc + wr) * uStrength;
    vec3 col = (uCore * wc + uRim * wr) / max(wc + wr, 1e-5);
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

/** Elliptical contact shadow; the mesh scale gives it the shoe's footprint. */
const SHADOW_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uFalloff;
  varying vec2 vUv;
  void main() {
    float d = length((vUv - 0.5) * 2.0);
    float a = pow(clamp(1.0 - d, 0.0, 1.0), uFalloff) * uOpacity;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
  }
`;

export interface StageFloorHandle {
  /** Rotate shadow with the shoe, soften with lift, and scale with shot floorStrength & scroll energy. */
  update(yaw: number, lift: number, strength: number, energy: number): void;
}

interface StageFloorProps {
  ref?: Ref<StageFloorHandle>;
  y: number;
  core: string;
  rim: string;
  isDark: boolean;
}

const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];

export function StageFloor({ ref, y, core, rim, isDark }: StageFloorProps) {
  const rootGroup = useRef<Group>(null);
  const shadowGroup = useRef<Group>(null);

  const materials = useMemo(() => {
    const glow = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      uniforms: {
        uCore: { value: new Color(core) },
        uRim: { value: new Color(rim) },
        uStrength: { value: 1 },
        uCoreWeight: { value: isDark ? 0.16 : 0.05 },
        uRimWeight: { value: isDark ? 0.11 : 0.11 },
      },
      transparent: true,
      depthWrite: false,
    });
    const shadow = (falloff: number) =>
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: SHADOW_FRAGMENT,
        uniforms: { uOpacity: { value: 0.5 }, uFalloff: { value: falloff } },
        transparent: true,
        depthWrite: false,
      });
    return { glow, contact: shadow(1.6), penumbra: shadow(2.4) };
  }, [core, rim, isDark]);

  useEffect(
    () => () => {
      materials.glow.dispose();
      materials.contact.dispose();
      materials.penumbra.dispose();
    },
    [materials],
  );

  useImperativeHandle(
    ref,
    () => ({
      update(yaw, lift, strength, energy) {
        const root = rootGroup.current;
        const group = shadowGroup.current;
        if (!root || !group) return;
        const s = Math.max(0, Math.min(1, strength));
        root.visible = s > 0.01;
        if (!root.visible) return;

        group.rotation.y = yaw;
        const h = Math.min(1, Math.max(0, (lift + 0.08) / 0.22));
        group.scale.setScalar(1 + h * 0.22);

        const baseContact = isDark ? 0.62 : 0.34;
        const basePenumbra = isDark ? 0.32 : 0.19;
        materials.contact.uniforms.uOpacity.value = (baseContact - h * baseContact * 0.48) * s;
        materials.penumbra.uniforms.uOpacity.value = (basePenumbra - h * basePenumbra * 0.36) * s;
        materials.glow.uniforms.uStrength.value = s * (1 + energy * 0.45);
        materials.glow.uniforms.uRimWeight.value = (isDark ? 0.11 : 0.1) + energy * 0.12;
      },
    }),
    [materials, isDark],
  );

  return (
    <group ref={rootGroup} position-y={y}>
      <mesh rotation={FLAT} scale={[2.9, 2.9, 1]} material={materials.glow} renderOrder={1}>
        <planeGeometry />
      </mesh>
      <group ref={shadowGroup} position-y={0.002}>
        <mesh rotation={FLAT} scale={[1.55, 0.78, 1]} material={materials.penumbra} renderOrder={3}>
          <planeGeometry />
        </mesh>
        <mesh rotation={FLAT} scale={[1.02, 0.36, 1]} material={materials.contact} renderOrder={4}>
          <planeGeometry />
        </mesh>
      </group>
    </group>
  );
}
