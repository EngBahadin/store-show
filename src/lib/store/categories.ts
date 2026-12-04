"use client";

import { useCallback, useMemo } from "react";

import {
  categories as defaultCategories,
  type CategoryId,
  type CategoryItem,
  type Localized,
} from "@/data/products";
import type { Locale } from "@/lib/i18n/config";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";

type CategoriesState = {
  custom: CategoryItem[];
};

const categoriesStore = createPersistedStore<CategoriesState>({
  key: "raven.categories",
  version: 1,
  initial: { custom: [] },
  parse: (payload) =>
    Array.isArray(payload.custom)
      ? {
          custom: (payload.custom as CategoryItem[]).filter(
            (c) =>
              c &&
              typeof c.id === "string" &&
              c.label &&
              typeof c.label.en === "string" &&
              typeof c.label.ku === "string" &&
              typeof c.label.ar === "string",
          ),
        }
      : null,
});

function slugifyCategory(input: string): string {
  const ascii = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || `cat-${Date.now().toString(36)}`;
}

export function resetCategories() {
  categoriesStore.update(() => ({ custom: [] }));
}

/**
 * Built-in catalogue categories merged with any categories created by the admin
 * from the Add/Edit Product forms (persisted in localStorage).
 */
export function useCategories() {
  const { value, hydrated } = usePersistedStore(categoriesStore);

  const items = useMemo<CategoryItem[]>(() => {
    const seen = new Set(defaultCategories.map((c) => c.id));
    return [
      ...defaultCategories,
      ...value.custom.filter((c) => !seen.has(c.id)),
    ];
  }, [value.custom]);

  const addCategory = useCallback(
    (label: Partial<Localized> & { fallback: string }): CategoryItem => {
      const fallback = label.fallback.trim();
      const normalized: Localized = {
        en: (label.en?.trim() || fallback),
        ku: (label.ku?.trim() || fallback),
        ar: (label.ar?.trim() || fallback),
      };

      const existingIds = new Set([
        ...defaultCategories.map((c) => c.id),
        ...categoriesStore.getSnapshot().value.custom.map((c) => c.id),
      ]);

      const base = slugifyCategory(normalized.en || fallback);
      let id: CategoryId = base;
      let suffix = 2;
      while (existingIds.has(id)) {
        id = `${base}-${suffix++}`;
      }

      const created: CategoryItem = { id, label: normalized };
      categoriesStore.update((prev) => ({
        custom: [...prev.custom, created],
      }));
      return created;
    },
    [],
  );

  const removeCategory = useCallback((id: CategoryId) => {
    categoriesStore.update((prev) => ({
      custom: prev.custom.filter((c) => c.id !== id),
    }));
  }, []);

  const labelOf = useCallback(
    (id: CategoryId, locale: Locale): string =>
      items.find((c) => c.id === id)?.label[locale] ?? id,
    [items],
  );

  return {
    categories: items,
    customCategories: value.custom,
    hydrated,
    addCategory,
    removeCategory,
    labelOf,
    reset: resetCategories,
  };
}
