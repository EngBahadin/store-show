"use client";

import { useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  Box3,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { SNEAKER_MODEL_URL } from "@/lib/hero-shoe/assets";

const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

export interface SneakerModel {
  /** Unit-length shoe: toe +X, sole −Y, centred on its bounding box. */
  shoe: Object3D;
  /** Same geometry with a fading, translucent material; place it mirrored. */
  reflection: Object3D | null;
  /** World-space floor height and the distance over which the reflection fades. */
  setReflectionFloor(floorY: number, fadeDistance: number): void;
  /** Modulates reflection opacity during aerial shots and theme switches. */
  setReflectionOpacity(opacity: number): void;
}

/** Normalisation is computed once per loaded asset and reused on remounts. */
const normalisation = new WeakMap<GLTF, { scale: number; center: Vector3 }>();

function normalise(gltf: GLTF) {
  let entry = normalisation.get(gltf);
  if (!entry) {
    const box = new Box3().setFromObject(gltf.scene);
    const length = box.getSize(new Vector3()).x;
    entry = { scale: 1 / Math.max(length, 1e-6), center: box.getCenter(new Vector3()) };
    normalisation.set(gltf, entry);
  }
  return entry;
}

function eachMaterial(root: Object3D, fn: (m: MeshStandardMaterial, mesh: Mesh) => void) {
  root.traverse((child) => {
    if (child instanceof Mesh && child.material instanceof MeshStandardMaterial) {
      fn(child.material, child);
    }
  });
}

function buildSneaker(gltf: GLTF, maxAnisotropy: number, withReflection: boolean) {
  const { scale, center } = normalise(gltf);
  const owned: Material[] = [];

  // Clone the hierarchy (geometry and textures stay shared with the loader
  // cache) so the cached original is never re-parented or mutated.
  const shoe = gltf.scene.clone(true);
  shoe.scale.setScalar(scale);
  shoe.position.copy(center).multiplyScalar(-scale);

  eachMaterial(shoe, (source, mesh) => {
    const material = source.clone();
    for (const tex of [material.map, material.normalMap, material.roughnessMap] as (Texture | null)[]) {
      if (tex) tex.anisotropy = Math.min(8, maxAnisotropy);
    }
    material.envMapIntensity = 1.1;
    mesh.material = material;
    owned.push(material);
  });

  const reflectionUniforms = {
    uFloorY: { value: 0 },
    uFadeDistance: { value: 1 },
  };
  const reflectionMaterials: MeshStandardMaterial[] = [];

  let reflection: Object3D | null = null;
  if (withReflection) {
    reflection = shoe.clone(true);
    eachMaterial(reflection, (source, mesh) => {
      const material = source.clone();
      material.transparent = true;
      material.depthWrite = false;
      material.opacity = 0.16;
      // The mirrored sole faces up into the key light; a real reflection of
      // the underside is much dimmer, so darken it to read as gloss, not a stain.
      material.color.multiplyScalar(0.5);
      material.envMapIntensity = 0.4;
      // Fade out with distance below the floor, in world space.
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uFloorY = reflectionUniforms.uFloorY;
        shader.uniforms.uFadeDistance = reflectionUniforms.uFadeDistance;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying float vReflectY;")
          .replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nvReflectY = (modelMatrix * vec4(transformed, 1.0)).y;",
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            "#include <common>\nuniform float uFloorY;\nuniform float uFadeDistance;\nvarying float vReflectY;",
          )
          .replace(
            "#include <dithering_fragment>",
            "#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(uFloorY - uFadeDistance, uFloorY, vReflectY);",
          );
      };
      material.customProgramCacheKey = () => "raven-sneaker-reflection";
      mesh.material = material;
      mesh.renderOrder = 2;
      owned.push(material);
      reflectionMaterials.push(material);
    });
  }

  const model: SneakerModel = {
    shoe,
    reflection,
    setReflectionFloor(floorY, fadeDistance) {
      reflectionUniforms.uFloorY.value = floorY;
      reflectionUniforms.uFadeDistance.value = fadeDistance;
    },
    setReflectionOpacity(opacity) {
      for (let i = 0; i < reflectionMaterials.length; i++) {
        reflectionMaterials[i].opacity = opacity;
      }
      if (reflection) reflection.visible = opacity > 0.004;
    },
  };
  return { model, owned };
}

/** Loads (suspending) and prepares the sneaker. Disposes what it created. */
export function useSneaker(withReflection: boolean): SneakerModel {
  const gltf = useLoader(GLTFLoader, SNEAKER_MODEL_URL, withMeshopt);
  const maxAnisotropy = useThree((s) => s.gl.capabilities.getMaxAnisotropy());

  const built = useMemo(
    () => buildSneaker(gltf, maxAnisotropy, withReflection),
    [gltf, maxAnisotropy, withReflection],
  );

  useEffect(() => () => built.owned.forEach((m) => m.dispose()), [built]);

  return built.model;
}
