import type { Localized, Product, ProductColor } from "@/data/products";
import type { Locale } from "@/lib/i18n/config";

/**
 * The colors offered when setting up a product. Each carries its own name in
 * every language, so a product keeps reading right even if this list changes.
 */
const SOLID_COLORS: ProductColor[] = [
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

/** Two-tone colorways. Each id is its two solid colors' ids joined by a dash. */
const TWO_TONE_COLORS: ProductColor[] = [
  {
    id: "red-black",
    hex: "#dc2626",
    hex2: "#111111",
    name: { en: "Red / Black", ku: "سوور / ڕەش", ar: "أحمر / أسود" },
  },
  {
    id: "orange-white",
    hex: "#f97316",
    hex2: "#ffffff",
    name: { en: "Orange / White", ku: "پرتەقاڵی / سپی", ar: "برتقالي / أبيض" },
  },
  {
    id: "green-black",
    hex: "#16a34a",
    hex2: "#111111",
    name: { en: "Green / Black", ku: "سەوز / ڕەش", ar: "أخضر / أسود" },
  },
  {
    id: "green-grey",
    hex: "#16a34a",
    hex2: "#9ca3af",
    name: { en: "Green / Grey", ku: "سەوز / خۆڵەمێشی", ar: "أخضر / رمادي" },
  },
  {
    id: "grey-orange",
    hex: "#9ca3af",
    hex2: "#f97316",
    name: { en: "Grey / Orange", ku: "خۆڵەمێشی / پرتەقاڵی", ar: "رمادي / برتقالي" },
  },
  {
    id: "white-pink",
    hex: "#ffffff",
    hex2: "#ec4899",
    name: { en: "White / Pink", ku: "سپی / پەمەیی", ar: "أبيض / وردي" },
  },
];

export const PRESET_COLORS: ProductColor[] = [...SOLID_COLORS, ...TWO_TONE_COLORS];

/** The CSS background for a color's swatch: flat, or a blend for a two-tone colorway. */
export function colorSwatch(color: Pick<ProductColor, "hex" | "hex2">): string {
  return color.hex2
    ? `linear-gradient(135deg, ${color.hex} 0%, ${color.hex} 30%, ${color.hex2} 70%, ${color.hex2} 100%)`
    : color.hex;
}

/** Whether a check mark drawn on the swatch should be dark. */
export function isLightSwatch(color: Pick<ProductColor, "hex" | "hex2">): boolean {
  return isLightColor(color.hex) && isLightColor(color.hex2 ?? color.hex);
}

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
export function customColor(name: string, hex: string, hex2?: string): ProductColor {
  const label = name.trim();
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const name_: Localized = { en: label, ku: label, ar: label };
  const id = `c-${slug || "color"}-${Date.now().toString(36)}`;
  // A second tone the same as the first is just a flat color.
  return hex2 && hex2.toLowerCase() !== hex.toLowerCase()
    ? { id, name: name_, hex, hex2 }
    : { id, name: name_, hex };
}

/* ------------------------------------------------ placeholder color stock */

function hashOf(text: string) {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 1_000_003;
  return hash;
}

/** Words in a slug or colorway that mean a preset color. */
const COLOR_WORDS: Record<string, string[]> = {
  grey: ["grey", "gray", "charcoal"],
  beige: ["beige", "cream", "sail", "tan"],
  navy: ["navy"],
};

/** Where a preset color is first named in `text`, or -1 when it isn't. */
function firstMention(text: string, solidId: string): number {
  let best = -1;
  for (const word of COLOR_WORDS[solidId] ?? [solidId]) {
    const match = new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).exec(text);
    if (!match) continue;
    const at = match.index + match[1].length;
    if (best === -1 || at < best) best = at;
  }
  return best;
}

/**
 * The color of a catalogue product's own photo, for a product written without
 * colors: the preset its English colorway names first ("Black / Tour Yellow"
 * → black; "True Red / Black" → the red/black two-tone), else the first one its
 * slug names. Only that one color is listed, because it is the only color with
 * a photo; the shop adds others, each with its own photo, from the admin.
 */
export function placeholderColorsFor(product: Pick<Product, "slug" | "colorway">): ProductColor[] {
  const pick = (text: string): ProductColor | undefined => {
    let best: { color: ProductColor; at: number } | undefined;
    // Two-tones first, so they win a tie with their own first tone.
    for (const color of [...TWO_TONE_COLORS, ...SOLID_COLORS]) {
      const tones = color.id.split("-");
      const at = tones.map((id) => firstMention(text, id));
      if (at.some((i) => i === -1)) continue;
      const first = Math.min(...at);
      if (!best || first < best.at) best = { color, at: first };
    }
    return best?.color;
  };
  const color =
    pick((product.colorway?.en ?? "").toLowerCase()) ??
    pick(product.slug.toLowerCase().replace(/-/g, " ")) ??
    SOLID_COLORS[hashOf(product.slug) % SOLID_COLORS.length];
  return [color];
}

/**
 * The 3–4 made-up colors catalogue products used to get, none with a photo of
 * its own. Kept only so saved shops can recognise and drop them.
 */
export function legacyPlaceholderColorIds(product: Pick<Product, "slug" | "colorway">): string[] {
  const text = `${product.slug} ${product.colorway?.en ?? ""}`.toLowerCase();
  const legacyWords: Record<string, string[]> = { ...COLOR_WORDS, grey: ["grey", "gray"] };
  const mentions = (solidId: string) =>
    (legacyWords[solidId] ?? [solidId]).some((word) =>
      new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(text),
    );
  const named = [
    ...TWO_TONE_COLORS.filter((c) => c.id.split("-").every(mentions)),
    ...SOLID_COLORS.filter((c) => mentions(c.id)),
  ];
  const hash = hashOf(product.slug);
  const count = Math.max(named.length, 3 + (hash % 2));
  const rest = SOLID_COLORS.map((_, i) => SOLID_COLORS[(i * 5 + hash) % SOLID_COLORS.length]).filter(
    (c, i, all) => !named.includes(c) && all.indexOf(c) === i,
  );
  return [...named, ...rest].slice(0, count).map((c) => c.id);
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
