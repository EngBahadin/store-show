"use client";

import { useCallback } from "react";

import type { BrandId, CategoryId, Gender, Product } from "@/data/products";
import type { Locale } from "@/lib/i18n/config";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";

import { logActivity, useStock, type StockChange } from "./stores";

/** One EU size and how many pairs of it each branch holds. */
export type SizeRow = { size: number; pairs: Record<string, number> };

export const SIZE_CHOICES = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];

export function emptyPairs(fill = 0): Record<string, number> {
  return Object.fromEntries(site.branches.map((b) => [b.id, fill]));
}

export const rowTotal = (row: SizeRow) =>
  site.branches.reduce((sum, b) => sum + (row.pairs[b.id] ?? 0), 0);

/** Everything the product forms collect, apart from stock. */
export type ProductInput = {
  name: string;
  code: string;
  price: number;
  compareAt?: number;
  brand: BrandId;
  category: CategoryId;
  gender: Gender;
  /** Colorway and description in the panel's current language. */
  colorway: string;
  description: string;
  videoUrl?: string;
  featured: boolean;
  /** Main photo reference (catalogue basename, path, URL or data URL). */
  image: string;
  images?: string[];
};

export function nextProductCode(existing: Product[]) {
  let max = 2470;
  for (const p of existing) {
    const m = /^RV-(\d+)$/i.exec(p.code.trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `RV-${max + 1}`;
}

const fallbackCopy = {
  colorway: { en: "Custom Colorway", ku: "ڕەنگی تایبەت", ar: "لون مخصص" },
  description: {
    en: "Fresh addition to the RAVEN collection.",
    ku: "بەرهەمێکی نوێ بۆ کۆلێکشنەکە.",
    ar: "إضافة جديدة لمجموعة ريفن.",
  },
} as const;

/** Typed copy goes in every language until someone translates it. */
function localized(text: string, fallback: Record<Locale, string>): Record<Locale, string> {
  const t = text.trim();
  return { en: t || fallback.en, ku: t || fallback.ku, ar: t || fallback.ar };
}

const sortedRows = (rows: SizeRow[]) => [...rows].sort((x, y) => x.size - y.size);

/**
 * Creating and saving products together with their per-size, per-branch pair
 * counts. Stock changes are applied first and the product fields last, so the
 * form's size list is what ends up on the product.
 */
export function useProductActions() {
  const { products, addProduct, updateProduct } = useSeller();
  const { applyStock, qtyOfBranch } = useStock();

  /** The current pairs of every size of a product, ready for the size editor. */
  const rowsOf = useCallback(
    (product: Product): SizeRow[] =>
      sortedRows(
        product.sizes.map((size) => ({
          size,
          pairs: Object.fromEntries(
            site.branches.map((b) => [b.id, qtyOfBranch(product, size, b.id)]),
          ),
        })),
      ),
    [qtyOfBranch],
  );

  const createProduct = (input: ProductInput, rows: SizeRow[]): Product => {
    const base =
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "product";
    let slug = `${base}-${Date.now().toString(36)}`;
    while (products.some((p) => p.slug === slug)) slug += "x";

    const ordered = sortedRows(rows);
    const sizes = ordered.map((r) => r.size);
    const soldOutSizes = ordered.filter((r) => rowTotal(r) === 0).map((r) => r.size);
    const extras = (input.images ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4);

    const product: Product = {
      slug,
      image: input.image,
      images: extras.length > 0 ? extras : undefined,
      name: input.name.trim(),
      brand: input.brand,
      category: input.category,
      gender: input.gender,
      code: input.code.trim() || nextProductCode(products),
      price: input.price,
      compareAt: input.compareAt,
      colorway: localized(input.colorway, fallbackCopy.colorway),
      description: localized(input.description, fallbackCopy.description),
      sizes,
      soldOutSizes,
      stock: sizes.length - soldOutSizes.length,
      rating: 5,
      reviews: 0,
      addedAt: new Date().toISOString(),
      popularity: 90,
      featured: input.featured,
      videoUrl: input.videoUrl?.trim() || undefined,
    };

    addProduct(product);
    // Every size starts from zero, so each count is logged as received stock.
    const blank = { ...product, soldOutSizes: [...sizes] };
    applyStock(
      ordered.flatMap((row) =>
        site.branches.map(
          (b): StockChange => ({
            product: blank,
            size: row.size,
            branchId: b.id,
            qty: row.pairs[b.id] ?? 0,
            reason: "restock",
            note: product.code,
          }),
        ),
      ),
    );
    logActivity({ module: "products", action: "create", target: product.name, targetId: slug });
    return product;
  };

  const saveProduct = (
    original: Product,
    input: ProductInput,
    rows: SizeRow[],
    locale: Locale,
  ) => {
    const ordered = sortedRows(rows);
    const sizes = ordered.map((r) => r.size);
    const soldOutSizes = ordered.filter((r) => rowTotal(r) === 0).map((r) => r.size);
    const removed = original.sizes.filter((s) => !sizes.includes(s));

    // Every cell is sent as an absolute count; applyStock only logs real changes.
    // Removed sizes are emptied first so they don't reappear if added back later.
    applyStock([
      ...removed.flatMap((size) =>
        site.branches.map(
          (b): StockChange => ({
            product: original,
            size,
            branchId: b.id,
            qty: 0,
            reason: "correction",
            note: input.code,
          }),
        ),
      ),
      ...ordered.flatMap((row) =>
        site.branches.map(
          (b): StockChange => ({
            product: original,
            size: row.size,
            branchId: b.id,
            qty: row.pairs[b.id] ?? 0,
            reason: "correction",
            note: input.code,
          }),
        ),
      ),
    ]);

    const extras = (input.images ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4);
    updateProduct(original.slug, {
      name: input.name.trim(),
      code: input.code.trim() || original.code,
      price: input.price,
      compareAt: input.compareAt,
      brand: input.brand,
      category: input.category,
      gender: input.gender,
      colorway: {
        ...original.colorway,
        [locale]: input.colorway.trim() || original.colorway[locale],
      },
      description: {
        ...original.description,
        [locale]: input.description.trim() || original.description[locale],
      },
      videoUrl: input.videoUrl?.trim() || undefined,
      featured: input.featured,
      image: input.image === original.slug ? undefined : input.image,
      images: extras.length > 0 ? extras : undefined,
      sizes,
      soldOutSizes,
      stock: sizes.length - soldOutSizes.length,
    });
    logActivity({
      module: "products",
      action: "update",
      target: input.name.trim() || original.name,
      targetId: original.slug,
    });
  };

  return { rowsOf, createProduct, saveProduct };
}
