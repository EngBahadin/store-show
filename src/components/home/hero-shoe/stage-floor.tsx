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

/** Soft studio light pool on the floor: paper-white core, faint red rim. */
const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uRim;
  uniform float uStrength;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float core = pow(1.0 - smoothstep(0.0, 0.9, r), 2.2);
    float ring = smoothstep(0.25, 0.6, r) * (1.0 - smoothstep(0.6, 1.0, r));
    float wc = core * 0.16;
    float wr = ring * 0.10;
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
  /** Turn the shadow with the shoe and soften it as the shoe floats higher. */
  update(yaw: number, lift: number): void;
}

interface StageFloorProps {
  ref?: Ref<StageFloorHandle>;
  y: number;
  core: string;
  rim: string;
}

const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];

export function StageFloor({ ref, y, core, rim }: StageFloorProps) {
  const shadowGroup = useRef<Group>(null);

  const materials = useMemo(() => {
    const glow = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      uniforms: {
        uCore: { value: new Color(core) },
        uRim: { value: new Color(rim) },
        uStrength: { value: 1 },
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
  }, [core, rim]);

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
      update(yaw, lift) {
        const group = shadowGroup.current;
        if (!group) return;
        group.rotation.y = yaw;
        // lift ≈ -0.25 (intro, low) … +0.1 (fast scroll, high)
        const h = Math.min(1, Math.max(0, (lift + 0.08) / 0.2));
        group.scale.setScalar(1 + h * 0.18);
        materials.contact.uniforms.uOpacity.value = 0.62 - h * 0.28;
        materials.penumbra.uniforms.uOpacity.value = 0.32 - h * 0.1;
      },
    }),
    [materials],
  );

  return (
    <group position-y={y}>
      <mesh rotation={FLAT} scale={[2.8, 2.8, 1]} material={materials.glow} renderOrder={1}>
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
