"use client";

import { useCallback } from "react";

import { productCondition, type BrandId, type CategoryId, type ColorPickerMode, type Gender, type Product, type ProductColor } from "@/data/products";
import { colorName, colorsOf } from "@/lib/colors";
import type { Locale } from "@/lib/i18n/config";
import { useSeller } from "@/lib/store/seller-store";

import { logActivity, useStock, type StockChange } from "./stores";
import type { ActivityChange } from "./types";

/**
 * One EU size and how many pairs of it are on hand. For a product stocked in
 * colors, `colors` holds the pairs of each color and `pairs` is their sum.
 */
export type SizeRow = { size: number; pairs: number; colors?: Record<string, number> };

export const SIZE_CHOICES = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];

export const rowTotal = (row: SizeRow) => row.pairs;

/** A row's pairs of one color. */
export const cellOf = (row: SizeRow, colorId: string) => row.colors?.[colorId] ?? 0;

/** Sets one color's pairs in a row and keeps the row's total in step. */
export function setCell(row: SizeRow, colors: ProductColor[], colorId: string, pairs: number): SizeRow {
  const next = { ...row.colors, [colorId]: Math.max(0, pairs) };
  return { ...row, colors: next, pairs: colors.reduce((sum, c) => sum + (next[c.id] ?? 0), 0) };
}

/**
 * Re-shapes the size rows after the product's colors change. The first color
 * added takes over every pair already counted, so nothing is lost; a color
 * added after that starts at zero, and a removed color takes its pairs with it.
 */
export function rowsForColors(rows: SizeRow[], before: ProductColor[], after: ProductColor[]): SizeRow[] {
  if (after.length === 0) return rows.map(({ size, pairs }) => ({ size, pairs }));
  return rows.map((row) => {
    const colors: Record<string, number> = {};
    for (const c of after) colors[c.id] = before.length === 0 && c.id === after[0].id ? row.pairs : cellOf(row, c.id);
    return { size: row.size, colors, pairs: after.reduce((sum, c) => sum + colors[c.id], 0) };
  });
}

/**
 * One color's sizes out of rows counted per size and color, as plain rows of
 * that color's pairs: the sizes it has pairs of, plus any size that is sold
 * out in every color (so it isn't dropped from the product).
 */
export function colorSizeRows(rows: SizeRow[], colorId: string): SizeRow[] {
  return rows
    .filter((r) => cellOf(r, colorId) > 0 || r.pairs === 0)
    .map((r) => ({ size: r.size, pairs: cellOf(r, colorId) }));
}

/** Joins each color's own size list (see colorSizeRows) back into rows counted per size and color. */
export function rowsFromColorSizes(colors: ProductColor[], byColor: Record<string, SizeRow[]>): SizeRow[] {
  const sizes = [...new Set(colors.flatMap((c) => (byColor[c.id] ?? []).map((r) => r.size)))].sort((x, y) => x - y);
  return sizes.map((size) => {
    const cells = Object.fromEntries(
      colors.map((c) => [c.id, byColor[c.id]?.find((r) => r.size === size)?.pairs ?? 0]),
    );
    return { size, colors: cells, pairs: colors.reduce((sum, c) => sum + cells[c.id], 0) };
  });
}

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
  colorway?: string;
  description: string;
  videoUrl?: string;
  featured: boolean;
  /** Main photo reference (catalogue basename, path, URL or data URL). */
  image: string;
  images?: string[];
  /** Colors the product is stocked in; empty or missing counts pairs per size only. */
  colors?: ProductColor[];
  colorPicker?: ColorPickerMode;
  condition?: Product["condition"];
};

/**
 * The fields a save changes, as raw values (ids, numbers, "true"/"false");
 * the product page translates them when it shows the log. Photos are compared
 * by count, plus a "main photo replaced" line, since their sources are long URLs.
 */
function productChanges(
  original: Product,
  input: ProductInput,
  sizes: number[],
  extras: string[],
  colors: ProductColor[] | undefined,
  colorway: Product["colorway"],
  locale: Locale,
): ActivityChange[] {
  const out: ActivityChange[] = [];
  const add = (field: string, from: string, to: string) => {
    if (from !== to) out.push({ field, from, to });
  };
  add("name", original.name, input.name.trim() || original.name);
  add("code", original.code, input.code.trim() || original.code);
  add("price", String(original.price), String(input.price));
  add("compareAt", String(original.compareAt ?? ""), String(input.compareAt ?? ""));
  add("brand", original.brand, input.brand);
  add("category", original.category, input.category);
  add("gender", original.gender, input.gender);
  add("colorway", original.colorway[locale] ?? "", colorway[locale] ?? "");
  add("description", original.description[locale] ?? "", input.description.trim() || original.description[locale] || "");
  add("videoUrl", original.videoUrl ?? "", input.videoUrl?.trim() ?? "");
  add("featured", String(Boolean(original.featured)), String(input.featured));
  if (input.condition) add("condition", productCondition(original), input.condition);
  const nextMain = input.image === original.slug ? undefined : input.image;
  if ((original.image ?? "") !== (nextMain ?? "")) out.push({ field: "image", from: "", to: "" });
  add("images", String(original.images?.length ?? 0), String(extras.length));
  add("sizes", original.sizes.join(", "), sizes.join(", "));
  const names = (list: ProductColor[]) => list.map((c) => colorName(c, locale)).join(", ");
  add("colors", names(colorsOf(original)), names(colors ?? []));
  return out;
}

/** One stock change per size, or per size and color when the product has colors. */
function rowChanges(product: Product, rows: SizeRow[], reason: StockChange["reason"], note: string): StockChange[] {
  const colors = colorsOf(product);
  return rows.flatMap((row): StockChange[] =>
    colors.length > 0
      ? colors.map((c) => ({ product, size: row.size, color: c.id, qty: cellOf(row, c.id), reason, note }))
      : [{ product, size: row.size, qty: row.pairs, reason, note }],
  );
}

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
    en: "",
    ku: "",
    ar: "",
  },
} as const;

/** Typed copy goes in every language until someone translates it. */
function localized(text: string, fallback: Record<Locale, string>): Record<Locale, string> {
  const t = text.trim();
  return { en: t || fallback.en, ku: t || fallback.ku, ar: t || fallback.ar };
}

const sortedRows = (rows: SizeRow[]) => [...rows].sort((x, y) => x.size - y.size);

/**
 * Creating and saving products together with their per-size pair
 * counts. Stock changes are applied first and the product fields last, so the
 * form's size list is what ends up on the product.
 */
export function useProductActions() {
  const { products, addProduct, updateProduct } = useSeller();
  const { applyStock, qtyOf } = useStock();

  /** The current pairs of every size (and color) of a product, ready for the size editor. */
  const rowsOf = useCallback(
    (product: Product): SizeRow[] => {
      const colors = colorsOf(product);
      return sortedRows(
        product.sizes.map((size) => ({
          size,
          pairs: qtyOf(product, size),
          ...(colors.length > 0 && {
            colors: Object.fromEntries(colors.map((c) => [c.id, qtyOf(product, size, c.id)])),
          }),
        })),
      );
    },
    [qtyOf],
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
    const colors = input.colors?.length ? input.colors : undefined;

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
      colorway: input.colorway?.trim()
        ? localized(input.colorway, fallbackCopy.colorway)
        : { ...(colors?.[0]?.name ?? fallbackCopy.colorway) },
      description: localized(input.description, fallbackCopy.description),
      sizes,
      soldOutSizes,
      colors,
      colorPicker: input.colorPicker,
      condition: input.condition,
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
    applyStock(rowChanges(blank, ordered, "restock", product.code));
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
    const colors = input.colors?.length ? input.colors : undefined;
    const keptColorIds = new Set((colors ?? []).map((c) => c.id));
    const droppedColors = colorsOf(original).filter((c) => !keptColorIds.has(c.id));
    const next: Product = { ...original, colors };

    // Every cell is sent as an absolute count; applyStock only logs real changes.
    // Removed sizes and colors are emptied first so they don't reappear if added back later.
    applyStock([
      ...removed.map(
        (size): StockChange => ({
          product: original,
          size,
          qty: 0,
          reason: "correction",
          note: input.code,
        }),
      ),
      ...original.sizes
        .filter((s) => sizes.includes(s))
        .flatMap((size) =>
          droppedColors.map(
            (c): StockChange => ({
              product: original,
              size,
              color: c.id,
              qty: 0,
              reason: "correction",
              note: input.code,
            }),
          ),
        ),
      ...rowChanges(next, ordered, "correction", input.code),
    ]);

    const extras = (input.images ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4);
    // A product whose color changed takes the new color's name as its colorway.
    const newColor = colors?.[0];
    const colorChanged = Boolean(newColor) && colorsOf(original)[0]?.id !== newColor?.id;
    const typedColorway = input.colorway?.trim();
    const colorway = colorChanged && newColor && !typedColorway
      ? { ...newColor.name }
      : typedColorway === undefined
        ? original.colorway
        : { ...original.colorway, [locale]: typedColorway || newColor?.name[locale] || "" };
    updateProduct(original.slug, {
      name: input.name.trim(),
      code: input.code.trim() || original.code,
      price: input.price,
      compareAt: input.compareAt,
      brand: input.brand,
      category: input.category,
      gender: input.gender,
      colorway,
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
      colors,
      colorPicker: input.colorPicker ?? original.colorPicker,
      condition: input.condition ?? original.condition,
      stock: sizes.length - soldOutSizes.length,
      updatedAt: new Date().toISOString(),
    });
    logActivity({
      module: "products",
      action: "update",
      target: input.name.trim() || original.name,
      targetId: original.slug,
      changes: productChanges(original, input, sizes, extras, colors, colorway, locale),
    });
  };

  return { rowsOf, createProduct, saveProduct };
}
