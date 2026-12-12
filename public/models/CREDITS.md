# 3D model credits

## nike-air-max-tavas-red.glb

Generated from the store product photograph `public/products/nike-air-max-tavas-red.webp`
using **Stable Fast 3D (SF3D)** (`stabilityai/stable-fast-3d`):

- Horizontally grounded and aligned to the homepage stage axes (`toe +X`, `sole -Y`, `lateral +Z`).
- Sealed interior sockliner and outsole boundaries into a watertight manifold.
- Packed with `KHR_mesh_quantization` and `EXT_texture_webp` (2048² baseColor + 1024² normal map, ~1.1 MB).

## raven-sneaker.glb (legacy)

Derived from **"Materials Variants Shoe"** by **Shopify**, from the Khronos
glTF Sample Assets collection:
https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/MaterialsVariantsShoe

Licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**:
https://creativecommons.org/licenses/by/4.0/

### Changes made for RAVEN

- Kept only the "Street" colour variant (black knit, white sole) and removed
  the `KHR_materials_variants` data for the other two.
- Re-coloured the coral accent stripes and tongue mark to RAVEN red `#E01B24`,
  preserving the original texture shading.
- Down-sampled textures from 2048² JPEG to 1024² WebP (`EXT_texture_webp`).
- Welded, quantized (`KHR_mesh_quantization`) and meshopt-compressed
  (`EXT_meshopt_compression`) the geometry.

Result: 7.8 MB → ~0.6 MB. Tooling: glTF-Transform 4 + sharp + meshoptimizer.
