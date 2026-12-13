import type { BrandItem, CategoryItem, Product } from "@/data/products";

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
