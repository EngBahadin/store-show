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
  /** Brand ink, the studio's walls in dark mode. */
  ink: string;
  /** Brand paper, the studio's soft cove walls in light mode. */
  paper: string;
  /** True when the `.dark` theme is active. */
  isDark: boolean;
}

/**
 * Procedural image-based lighting (no HDR download): a compact photo studio of
 * emissive softboxes rendered once per theme into a prefiltered PMREM map.
 * Adapts between an obsidian neon studio (dark mode) and a crisp gallery cove
 * (light mode) so the black knit upper & white sole read cleanly in both.
 */
export function StudioEnvironment({ accent, ink, paper, isDark }: StudioEnvironmentProps) {
  const get = useThree((s) => s.get);

  useEffect(() => {
    const { gl, scene } = get();
    const studio = new Scene();
    studio.background = new Color(isDark ? ink : paper).multiplyScalar(isDark ? 1 : 0.72);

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

    if (isDark) {
      softbox("#ffffff", 2.3, [0, 6, 1], [7, 4]); // overhead key
      softbox("#ffffff", 3.3, [-5, 1.2, 3.5], [1.2, 5]); // front-left strip
      softbox("#ffffff", 1.5, [5, 0.5, 2.5], [1, 4]); // right fill strip
      softbox(accent, 5.2, [3, 1.5, -5], [5.5, 1.2]); // brand-red back rim
      softbox(accent, 2.4, [-3.5, -1.5, -4], [3.2, 0.85]); // low red kicker
    } else {
      softbox("#ffffff", 2.8, [0, 6, 1.5], [8, 5]); // broad bright gallery key
      softbox("#ffffff", 2.5, [-5, 1.6, 3.8], [2.2, 5.5]); // crisp side highlight on black knit
      softbox("#f4f3ef", 1.8, [5, 1.0, 3.0], [2.0, 4.5]); // warm balanced fill
      softbox("#ffffff", 1.4, [0, -4.5, 2.0], [6, 3.5]); // floor bounce for low-angle sole shots
      softbox(accent, 4.4, [3.2, 1.6, -5], [5.2, 1.25]); // vibrant brand-red rim streak
      softbox(accent, 1.9, [-3.6, -1.2, -4], [3.0, 0.8]); // subtle low red accent
    }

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
  }, [get, accent, ink, paper, isDark]);

  return null;
}
