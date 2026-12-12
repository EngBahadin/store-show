"use client";

import { useCallback, useMemo } from "react";

import { brands as builtinBrands, type BrandId, type BrandItem } from "@/data/products";
import { createEditableList, slugify } from "@/lib/store/editable-list";

/** Products whose brand is unknown or removed fall back here; it can't be deleted. */
export const FALLBACK_BRAND: BrandId = "other";

const list = createEditableList<BrandItem>({
  key: "raven.brands",
  defaults: builtinBrands,
  isItem: (value): value is BrandItem =>
    !!value &&
    typeof (value as BrandItem).id === "string" &&
    typeof (value as BrandItem).name === "string" &&
    ((value as BrandItem).image === undefined || typeof (value as BrandItem).image === "string"),
});

export const resetBrands = list.reset;

export function addBrand(name: string, image = ""): BrandItem {
  const clean = name.trim();
  const brand: BrandItem = { id: list.uniqueId(slugify(clean, "brand")), name: clean, image };
  list.add(brand);
  return brand;
}

/** `image: ""` removes an uploaded logo (built-ins fall back to their own mark). */
export function updateBrand(id: BrandId, changes: { name: string; image: string }) {
  list.update(id, { name: changes.name.trim(), image: changes.image });
}

export function removeBrand(id: BrandId) {
  if (id !== FALLBACK_BRAND) list.remove(id);
}

/**
 * Built-in brands with the admin's renames, plus brands created under
 * Admin → Brands. "Other" is always listed last.
 */
export function useBrands() {
  const { items, hydrated } = list.useList();

  const brands = useMemo(
    () => [
      ...items.filter((b) => b.id !== FALLBACK_BRAND),
      ...items.filter((b) => b.id === FALLBACK_BRAND),
    ],
    [items],
  );

  const nameOf = useCallback(
    (id: BrandId) => items.find((b) => b.id === id)?.name ?? id,
    [items],
  );

  return {
    brands,
    hydrated,
    nameOf,
    isBuiltin: list.isBuiltin,
    addBrand,
    updateBrand,
    removeBrand,
  };
}
