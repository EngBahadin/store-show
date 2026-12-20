import type { BrandItem, CategoryItem, Product } from "@/data/products";
import type { MessageKey, Translator } from "@/lib/i18n/dictionaries";

export type SortOption = "newest" | "price-asc" | "price-desc" | "popular";

export const SORT_OPTIONS: readonly SortOption[] = [
  "newest",
  "price-asc",
  "price-desc",
  "popular",
];

export function isSortOption(value: string | null): value is SortOption {
  return value !== null && (SORT_OPTIONS as readonly string[]).includes(value);
}

/** Arabic-Indic (٠-٩) and Persian/Kurdish (۰-۹) digits, mapped to 0-9. */
const EASTERN_DIGITS = /[٠-٩۰-۹]/g;

/**
 * Folds text so that what a shopper types matches what the catalogue stores:
 * case, accents, Arabic diacritics and tatweel are ignored, Eastern digits
 * count as Latin ones, the Arabic/Kurdish letter variants are unified, and
 * dashes or runs of spaces collapse to a single space.
 */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // Latin accents
    .replace(/[ً-ٰٟـ]/g, "") // Arabic harakat + tatweel
    .replace(EASTERN_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10))
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىيێ]/g, "ی")
    .replace(/[كک]/g, "ک")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[-_/.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Everything a product can be found by, folded once. */
function haystackOf(
  product: Product,
  brands: readonly BrandItem[],
  categories: readonly CategoryItem[],
): string {
  const brand = brands.find((b) => b.id === product.brand);
  const category = categories.find((c) => c.id === product.category);
  const parts = [
    product.name,
    product.code,
    // The code also without its dash, so "rv2418" finds "RV-2418".
    product.code.replace(/[^a-z0-9]/gi, ""),
    product.brand,
    brand?.name ?? "",
    product.category,
    ...(category ? Object.values(category.label) : []),
    ...Object.values(product.colorway ?? {}),
    ...(product.colors ?? []).flatMap((c) => Object.values(c.name)),
  ];
  return normalizeSearch(parts.join(" "));
}

/**
 * Builds a matcher for a search query: every word typed must appear somewhere
 * in the product (name, code, brand, category, colour), in any order. A word
 * that is a shoe size (35–50) also matches a product stocked in that size.
 */
export function createQueryMatcher(
  query: string,
  brands: readonly BrandItem[],
  categories: readonly CategoryItem[],
): (product: Product) => boolean {
  const tokens = normalizeSearch(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return () => true;

  return (product) => {
    const haystack = haystackOf(product, brands, categories);
    return tokens.every((token) => {
      if (haystack.includes(token)) return true;
      const size = /^\d{2}(\.5)?$/.test(token) ? Number(token) : NaN;
      return size >= 35 && size <= 50 && product.sizes.includes(size);
    });
  };
}

const timeOf = (p: Product) => {
  const t = new Date(p.addedAt).getTime();
  return Number.isFinite(t) ? t : 0;
};

/**
 * Sorts a copy of `products`. `priceOf` should return what the shopper pays
 * (discounts applied). A price of 0 means "request price" and always sorts
 * last, whichever way prices run. Ties fall back to newest first, then name,
 * so the order never jumps around between renders.
 */
export function sortProducts(
  products: readonly Product[],
  sort: SortOption,
  priceOf: (p: Product) => number,
): Product[] {
  const byNewest = (a: Product, b: Product) => timeOf(b) - timeOf(a);
  const byName = (a: Product, b: Product) => a.name.localeCompare(b.name);
  const byPrice = (dir: 1 | -1) => (a: Product, b: Product) => {
    const pa = priceOf(a) || 0;
    const pb = priceOf(b) || 0;
    if (pa <= 0 && pb <= 0) return 0;
    if (pa <= 0) return 1;
    if (pb <= 0) return -1;
    return (pa - pb) * dir;
  };

  const primary =
    sort === "price-asc"
      ? byPrice(1)
      : sort === "price-desc"
        ? byPrice(-1)
        : sort === "popular"
          ? (a: Product, b: Product) =>
              (b.popularity || 0) - (a.popularity || 0) ||
              (b.rating || 0) - (a.rating || 0)
          : byNewest;

  return [...products].sort(
    (a, b) => primary(a, b) || byNewest(a, b) || byName(a, b),
  );
}

/**
 * Price bands for the home page's "Shop by price" tiles and the shop's
 * ?price= filter. Bounds are inclusive and compare the price a shopper
 * pays (after any running discount). "Ask for price" pairs (price 0) match
 * no band.
 */
export const PRICE_BANDS = [
  { id: "under-100k", min: 1, max: 99_999 },
  { id: "100k-150k", min: 100_000, max: 150_000 },
  { id: "over-150k", min: 150_001, max: Infinity },
] as const;

export type PriceBandId = (typeof PRICE_BANDS)[number]["id"];

/** Label for each price band, on the home tiles and the shop's filter chip. */
const PRICE_BAND_LABEL: Record<PriceBandId, MessageKey> = {
  "under-100k": "shop.priceUnder100k",
  "100k-150k": "shop.price100kTo150k",
  "over-150k": "shop.priceOver150k",
};

export function priceBandLabel(id: PriceBandId, t: Translator, price: (amount: number) => string) {
  return t(PRICE_BAND_LABEL[id], { low: price(100_000), high: price(150_000) });
}

export function priceBand(id: string | null) {
  return PRICE_BANDS.find((b) => b.id === id);
}

/** EU sizes the "Shop by size" row offers, matching the 36–48 range in stock. */
export const SHOP_SIZES = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48] as const;

/** A size counts as available when the product lists it and it isn't sold out. */
export function hasSizeInStock(product: Product, size: number) {
  return product.sizes.includes(size) && !(product.soldOutSizes ?? []).includes(size);
}
