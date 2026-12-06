"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
} from "three";

interface StudioEnvironmentProps {
  /** Brand accent, used for the rim strip that shows up in reflections. */
  accent: string;
  /** Brand ink, the studio's walls. */
  ink: string;
}

/**
 * Image-based lighting without downloading an HDR: a tiny "photo studio" of
 * emissive softboxes is rendered once into a prefiltered (PMREM) environment
 * map. White softboxes give the knit and the foam sole their sheen; a strip in
 * the brand red adds the rim reflection that ties the shoe to the hero glow.
 */
export function StudioEnvironment({ accent, ink }: StudioEnvironmentProps) {
  const get = useThree((s) => s.get);

  useEffect(() => {
    const { gl, scene } = get();
    const studio = new Scene();
    studio.background = new Color(ink);

    const geometry = new PlaneGeometry(1, 1);
    const materials: MeshBasicMaterial[] = [];
    const softbox = (
      color: string,
      intensity: number,
      position: [number, number, number],
      size: [number, number],
    ) => {
      const material = new MeshBasicMaterial({
        color: new Color(color).multiplyScalar(intensity),
        side: DoubleSide,
        toneMapped: false,
      });
      materials.push(material);
      const mesh = new Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(size[0], size[1], 1);
      mesh.lookAt(0, 0, 0);
      studio.add(mesh);
    };

    softbox("#ffffff", 2.2, [0, 6, 1], [7, 4]); // overhead key
    softbox("#ffffff", 3.2, [-5, 1.2, 3.5], [1.2, 5]); // front-left strip
    softbox("#ffffff", 1.4, [5, 0.5, 2.5], [1, 4]); // right fill strip
    softbox(accent, 5, [3, 1.5, -5], [5, 1.1]); // brand-red back rim
    softbox(accent, 2.2, [-3.5, -1.5, -4], [3, 0.8]); // low red kicker

    const pmrem = new PMREMGenerator(gl);
    const target = pmrem.fromScene(studio, 0.04);
    pmrem.dispose();
    geometry.dispose();
    materials.forEach((m) => m.dispose());

    scene.environment = target.texture;

    return () => {
      if (scene.environment === target.texture) scene.environment = null;
      target.dispose();
    };
  }, [get, accent, ink]);

  return null;
}
