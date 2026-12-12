import type { Localized, Product, ProductColor } from "@/data/products";
import type { Locale } from "@/lib/i18n/config";

/**
 * The colors offered when setting up a product. Each carries its own name in
 * every language, so a product keeps reading right even if this list changes.
 */
export const PRESET_COLORS: ProductColor[] = [
  { id: "black", hex: "#111111", name: { en: "Black", ku: "ڕەش", ar: "أسود" } },
  { id: "white", hex: "#ffffff", name: { en: "White", ku: "سپی", ar: "أبيض" } },
  { id: "red", hex: "#dc2626", name: { en: "Red", ku: "سوور", ar: "أحمر" } },
  { id: "blue", hex: "#2563eb", name: { en: "Blue", ku: "شین", ar: "أزرق" } },
  { id: "navy", hex: "#1e3a8a", name: { en: "Navy", ku: "شینی تۆخ", ar: "كحلي" } },
  { id: "grey", hex: "#9ca3af", name: { en: "Grey", ku: "خۆڵەمێشی", ar: "رمادي" } },
  { id: "green", hex: "#16a34a", name: { en: "Green", ku: "سەوز", ar: "أخضر" } },
  { id: "olive", hex: "#6b7a3a", name: { en: "Olive", ku: "زەیتونی", ar: "زيتي" } },
  { id: "brown", hex: "#7c4a2d", name: { en: "Brown", ku: "قاوەیی", ar: "بني" } },
  { id: "beige", hex: "#d9c7a7", name: { en: "Beige", ku: "بێژ", ar: "بيج" } },
  { id: "pink", hex: "#ec4899", name: { en: "Pink", ku: "پەمەیی", ar: "وردي" } },
  { id: "purple", hex: "#7c3aed", name: { en: "Purple", ku: "مۆر", ar: "بنفسجي" } },
  { id: "yellow", hex: "#facc15", name: { en: "Yellow", ku: "زەرد", ar: "أصفر" } },
  { id: "orange", hex: "#f97316", name: { en: "Orange", ku: "پرتەقاڵی", ar: "برتقالي" } },
];

/** The colors a product is stocked in, in the order they were added. */
export const colorsOf = (product: Pick<Product, "colors">): ProductColor[] => product.colors ?? [];

export const hasColors = (product: Pick<Product, "colors">) => colorsOf(product).length > 0;

export const colorName = (color: Pick<ProductColor, "name">, locale: Locale) =>
  color.name[locale] || color.name.en;

/** Whether dark text (or a dark check mark) reads better on top of `hex`. */
export function isLightColor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160;
}

/** A color the admin typed in: the same name in every language until someone translates it. */
export function customColor(name: string, hex: string): ProductColor {
  const label = name.trim();
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const name_: Localized = { en: label, ku: label, ar: label };
  return { id: `c-${slug || "color"}-${Date.now().toString(36)}`, name: name_, hex };
}

/* ------------------------------------------------ placeholder color stock */

function hashOf(text: string) {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1_000_003;
  return hash;
}

/** Words in a slug or colorway that mean a preset color. */
const COLOR_WORDS: Record<string, string[]> = {
  grey: ["grey", "gray"],
  beige: ["beige", "cream", "sail", "tan"],
  navy: ["navy"],
};

/**
 * Placeholder colors for a catalogue product that has none: the preset colors
 * its slug or English colorway name (black, red, cream…), then others picked
 * from the slug, 3 or 4 in all. Always the same for the same product.
 */
export function placeholderColorsFor(product: Pick<Product, "slug" | "colorway">): ProductColor[] {
  const text = `${product.slug} ${product.colorway?.en ?? ""}`.toLowerCase();
  const named = PRESET_COLORS.filter((c) =>
    (COLOR_WORDS[c.id] ?? [c.id]).some((word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text)),
  );
  const hash = hashOf(product.slug);
  const count = Math.max(named.length, 3 + (hash % 2));
  const rest = PRESET_COLORS.map((_, i) => PRESET_COLORS[(i * 5 + hash) % PRESET_COLORS.length]).filter(
    (c, i, all) => !named.includes(c) && all.indexOf(c) === i,
  );
  return [...named, ...rest].slice(0, count);
}

/**
 * Splits a size's pairs between its colors with placeholder weights, so every
 * color gets its own count and they add up to `total`. Always the same for the
 * same product, size and colors.
 */
export function placeholderColorSplit(
  slug: string,
  size: number,
  total: number,
  colors: Pick<ProductColor, "id">[],
): Record<string, number> {
  const weights = colors.map((c) => 1 + (hashOf(`${slug}:${size}:${c.id}`) % 4));
  const sum = weights.reduce((a, b) => a + b, 0);
  const split = weights.map((w) => Math.floor((total * w) / sum));
  // Hand out what rounding left over, heaviest weights first.
  let left = total - split.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => [w, i] as const).sort((x, y) => y[0] - x[0]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) split[order[k][1]]++;
  return Object.fromEntries(colors.map((c, i) => [c.id, split[i]]));
}
