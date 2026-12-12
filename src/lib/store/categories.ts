"use client";

import { useCallback } from "react";

import {
  categories as defaultCategories,
  type CategoryId,
  type CategoryItem,
  type Localized,
} from "@/data/products";
import type { Locale } from "@/lib/i18n/config";
import { createEditableList, slugify } from "@/lib/store/editable-list";

/**
 * Same storage key and version as before: payloads written when only custom
 * categories could be created ({ custom }) are read as-is.
 */
const list = createEditableList<CategoryItem>({
  key: "raven.categories",
  defaults: defaultCategories,
  isItem: (value): value is CategoryItem => {
    const c = value as CategoryItem;
    return (
      !!c &&
      typeof c.id === "string" &&
      !!c.label &&
      typeof c.label.en === "string" &&
      typeof c.label.ku === "string" &&
      typeof c.label.ar === "string"
    );
  },
});

export const resetCategories = list.reset;

function normalize(label: Partial<Localized> & { fallback: string }): Localized {
  const fallback = label.fallback.trim();
  return {
    en: label.en?.trim() || fallback,
    ku: label.ku?.trim() || fallback,
    ar: label.ar?.trim() || fallback,
  };
}

export function addCategory(label: Partial<Localized> & { fallback: string }): CategoryItem {
  const normalized = normalize(label);
  const created: CategoryItem = {
    id: list.uniqueId(slugify(normalized.en || label.fallback, "cat")),
    label: normalized,
  };
  list.add(created);
  return created;
}

export function updateCategory(id: CategoryId, label: Partial<Localized> & { fallback: string }) {
  list.update(id, { label: normalize(label) });
}

export function removeCategory(id: CategoryId) {
  list.remove(id);
}

/**
 * Built-in catalogue categories with the admin's edits, plus categories
 * created in the panel (from Admin → Categories or the product forms).
 */
export function useCategories() {
  const { items, hydrated } = list.useList();

  const labelOf = useCallback(
    (id: CategoryId, locale: Locale): string =>
      items.find((c) => c.id === id)?.label[locale] ?? id,
    [items],
  );

  return {
    categories: items,
    hydrated,
    isBuiltin: list.isBuiltin,
    addCategory,
    updateCategory,
    removeCategory,
    labelOf,
    reset: resetCategories,
  };
}
