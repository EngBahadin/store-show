"use client";

import { useCallback, useSyncExternalStore } from "react";

import { getProduct, type Product, type ProductColor } from "@/data/products";
import { colorsOf } from "@/lib/colors";
import { toLatinDigits } from "@/lib/format";

/**
 * Color variants of one shoe.
 *
 * The seller adds every color of a shoe as its own product under the same
 * name (Admin → Products → New, picking the existing name copies its details),
 * each with its own photos, price, sizes and pair counts. Older products carry
 * several colors on one product instead, with pairs counted per size and
 * color. A variant is one sellable color either way: a product, plus the
 * color when the product has any.
 */
export type Variant = {
  /** `slug`, or `slug~colorId` for a color of a product stocked in colors. */
  id: string;
  product: Product;
  color: ProductColor | null;
};

/** What makes two products the same shoe: their name, ignoring case, spacing and digit script. */
export function shoeKey(product: Pick<Product, "name">): string {
  return toLatinDigits(product.name).toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

export function sameShoe(a: Pick<Product, "name">, b: Pick<Product, "name">): boolean {
  const key = shoeKey(a);
  return key !== "" && key === shoeKey(b);
}

/**
 * Every color of the shoe `product` belongs to, across the products sharing
 * its name: oldest product first, each product's colors in the order they
 * were added. The order doesn't depend on which product the shopper opened.
 */
export function variantsOf(product: Product, catalogue: readonly Product[]): Variant[] {
  const siblings = catalogue.filter((p) => p.slug === product.slug || sameShoe(p, product));
  if (!siblings.some((p) => p.slug === product.slug)) siblings.push(product);
  siblings.sort((x, y) => x.addedAt.localeCompare(y.addedAt) || x.slug.localeCompare(y.slug));
  return siblings.flatMap((p): Variant[] => {
    const colors = colorsOf(p);
    return colors.length === 0
      ? [{ id: p.slug, product: p, color: null }]
      : colors.map((color) => ({ id: `${p.slug}~${color.id}`, product: p, color }));
  });
}

/**
 * The `?color=` value naming a variant: the color id ("black") when no other
 * variant of the shoe shares it, otherwise the full variant id.
 */
export function variantParam(variant: Variant, variants: readonly Variant[]): string {
  const { color } = variant;
  if (!color) return variant.product.slug;
  const shared = variants.filter((v) => v.color?.id === color.id).length > 1;
  return shared ? variant.id : color.id;
}

/** The variant a `?color=` value names, if any. */
export function findVariant(variants: readonly Variant[], param: string | null): Variant | undefined {
  if (!param) return undefined;
  return (
    variants.find((v) => v.id === param) ??
    variants.find((v) => v.color?.id === param) ??
    variants.find((v) => v.product.slug === param && !v.color)
  );
}

/**
 * The storefront page showing `product` (in `color`, when given), relative to
 * the locale. The site is statically exported, so only catalogue products have
 * a page of their own: a color the seller added later opens on the page of a
 * catalogue color of the same shoe, selected through `?color=`. Null when the
 * shoe has no page at all.
 */
export function productPath(
  product: Product,
  catalogue: readonly Product[],
  color?: string | null,
): string | null {
  const variants = variantsOf(product, catalogue);
  const variant =
    variants.find((v) => v.product.slug === product.slug && (!color || v.color?.id === color)) ??
    variants.find((v) => v.product.slug === product.slug);
  const host = getProduct(product.slug) ? product : variants.map((v) => v.product).find((p) => getProduct(p.slug));
  if (!host) return null;
  const query = variant && (host.slug !== product.slug || color) ? `?color=${encodeURIComponent(variantParam(variant, variants))}` : "";
  return `/product/${host.slug}/${query}`;
}

/* -------------------------------------------- ?color= in the address bar */

const COLOR_PARAM = "color";
const urlListeners = new Set<() => void>();

function subscribeUrl(listener: () => void) {
  urlListeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    urlListeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

const readColorParam = () => new URLSearchParams(window.location.search).get(COLOR_PARAM);

/**
 * The `?color=` query parameter and a setter that replaces it without a
 * navigation, so the chosen color survives a reload or a shared link. Null on
 * the server and through hydration: the page is prerendered without a query.
 */
export function useColorParam(): [string | null, (value: string) => void] {
  const value = useSyncExternalStore(subscribeUrl, readColorParam, () => null);
  const setValue = useCallback((next: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set(COLOR_PARAM, next);
    // Integrates with the Next.js router (see "Native History API" in the docs).
    window.history.replaceState(null, "", url);
    urlListeners.forEach((listener) => listener());
  }, []);
  return [value, setValue];
}
