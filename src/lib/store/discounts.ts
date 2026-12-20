"use client";

import { useCallback, useMemo } from "react";

import { catalogueDate, type Gender, type Product } from "@/data/products";
import { createCollection } from "@/lib/admin/collection";
import { useClock } from "@/lib/store/persisted";

/**
 * Discounts: price rules the seller sets up under Admin → Discounts. Each one
 * takes an amount off (a percentage, a flat amount, or a fixed sale price) for
 * the pairs it covers — the whole store, the products matching some brands,
 * categories and genders, or a hand-picked list — optionally only in some EU
 * sizes, only on some channels, and only between two dates.
 *
 * Discounts never stack: when several cover the same pair, the one giving the
 * lowest price wins (the newest on a tie). A product's own `compareAt` is left
 * alone; a discount always starts from the product's current `price`.
 */

export type DiscountKind = "percent" | "amount" | "fixed";
/** Where a discount is honoured: the online store, the in-store register, orders entered in the panel. */
export type DiscountChannel = "website" | "pos" | "orders";
export type DiscountScope = "all" | "filters" | "products";
export type DiscountStatus = "active" | "scheduled" | "expired" | "paused";

export const DISCOUNT_CHANNELS: readonly DiscountChannel[] = ["website", "pos", "orders"];
/** The channels a discount can be set up for in the panel: panel orders and the in-store register. */
export const EDITABLE_CHANNELS: readonly DiscountChannel[] = ["orders", "pos"];
export const DISCOUNT_STATUSES: readonly DiscountStatus[] = ["active", "scheduled", "paused", "expired"];

export type Discount = {
  id: string;
  name: string;
  /** Internal note, never shown to shoppers. */
  note: string;
  kind: DiscountKind;
  /** Percent (1–99) for "percent", IQD per pair for "amount" and "fixed". */
  value: number;
  /** Rounding step in stored IQD. Legacy and dinar offers use 250. */
  priceStep?: number;
  scope: DiscountScope;
  /** scope "filters": each list narrows the match; an empty list matches everything. */
  brands: string[];
  categories: string[];
  genders: Gender[];
  /** scope "products": the product slugs covered. */
  products: string[];
  /** Only these EU sizes are discounted; empty means every size. */
  sizes: number[];
  /** scope "all" and "filters": products left out even though they match. */
  excluded: string[];
  channels: DiscountChannel[];
  /**
   * Coupon code: when set, the discount prices only orders and register
   * sales where this code is typed in. Empty (or missing on discounts saved
   * before this existed) means it applies without a code.
   */
  code?: string;
  /** ISO; null starts at once. */
  startsAt: string | null;
  /** ISO; null runs until it is paused or deleted. */
  endsAt: string | null;
  /** false = paused by hand, whatever the dates say. */
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Sale prices land on whole 250 IQD steps, the smallest note in use. */
const STEP = 250;

/* ---------------------------------------------------------------- rules */

export function discountStatus(d: Discount, now: number): DiscountStatus {
  if (d.endsAt && new Date(d.endsAt).getTime() <= now) return "expired";
  if (!d.enabled) return "paused";
  if (d.startsAt && new Date(d.startsAt).getTime() > now) return "scheduled";
  return "active";
}

/** Whether the discount covers the product at all (before sizes are considered). */
export function coversProduct(d: Discount, p: Product): boolean {
  if (d.scope === "products") return d.products.includes(p.slug);
  if (d.excluded.includes(p.slug)) return false;
  if (d.scope === "all") return true;
  // Filters with nothing picked match nothing, not the whole store.
  if (d.brands.length === 0 && d.categories.length === 0 && d.genders.length === 0) return false;
  return (
    (d.brands.length === 0 || d.brands.includes(p.brand)) &&
    (d.categories.length === 0 || d.categories.includes(p.category)) &&
    (d.genders.length === 0 || d.genders.includes(p.gender))
  );
}

/** Coupon codes compare without spaces, case or Arabic-Indic digits mattering. */
export function normaliseCode(code: string | null | undefined): string {
  return (code ?? "")
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, "")
    .toUpperCase();
}

/** Whether the discount applies with this coupon code (one without a code always does). */
export function coversCode(d: Pick<Discount, "code">, code?: string | null): boolean {
  const own = normaliseCode(d.code);
  return own === "" || own === normaliseCode(code);
}

export function coversSize(d: Discount, size: number): boolean {
  return d.sizes.length === 0 || d.sizes.includes(size);
}

/** The sizes of a product this discount applies to. */
export function coveredSizes(d: Discount, p: Product): number[] {
  if (!coversProduct(d, p)) return [];
  return p.sizes.filter((s) => coversSize(d, s));
}

/**
 * The price of one pair once the discount is taken off `base`. Never above
 * `base`, and never free: a price of 0 means "ask for the price" in the shop,
 * so a cut that would take the whole price leaves the pair alone.
 */
export function applyDiscount(d: Pick<Discount, "kind" | "value" | "priceStep">, base: number): number {
  if (base <= 0) return base;
  let price: number;
  if (d.kind === "percent") price = base * (1 - Math.min(100, Math.max(0, d.value)) / 100);
  else if (d.kind === "amount") price = base - d.value;
  else price = d.value;
  const step = d.priceStep ?? STEP;
  const rounded = Math.round(price / step) * step;
  return rounded <= 0 ? base : Math.min(base, rounded);
}

export type PriceQuote = {
  /** What one pair costs. */
  price: number;
  /** The product's own price before any discount. */
  base: number;
  /** The discount that set `price`, if any. */
  discount: Discount | null;
};

/**
 * The best price for one pair, from discounts already filtered to the live
 * ones for a channel (see `liveDiscounts`). Without a size, sizes are ignored:
 * use `productSale` for "the lowest price this product sells for".
 */
export function quote(p: Product, size: number | undefined, live: readonly Discount[]): PriceQuote {
  const base = p.price;
  let best: PriceQuote = { price: base, base, discount: null };
  if (base <= 0) return best;
  for (const d of live) {
    if (!coversProduct(d, p)) continue;
    if (size !== undefined && !coversSize(d, size)) continue;
    const price = applyDiscount(d, base);
    if (price >= base) continue;
    if (
      price < best.price ||
      (price === best.price && best.discount && d.createdAt > best.discount.createdAt)
    ) {
      best = { price, base, discount: d };
    }
  }
  return best;
}

export type ProductSale = {
  /** Lowest price among the sizes still for sale. */
  price: number;
  base: number;
  discount: Discount;
  /** The discounted sizes, among those for sale. */
  sizes: number[];
  /** Every size for sale is discounted (else the card's price is a "from" price). */
  allSizes: boolean;
};

/** Sizes worth pricing: the ones still for sale, or every size when it's sold out. */
function sellableSizes(p: Product) {
  const sold = new Set(p.soldOutSizes ?? []);
  const open = p.sizes.filter((s) => !sold.has(s));
  return open.length > 0 ? open : p.sizes;
}

/** How a product is on sale through the live discounts, or null when it isn't. */
export function productSale(p: Product, live: readonly Discount[]): ProductSale | null {
  if (p.price <= 0 || live.length === 0) return null;
  const sizes = sellableSizes(p);
  if (sizes.length === 0) {
    const q = quote(p, undefined, live);
    return q.discount ? { price: q.price, base: q.base, discount: q.discount, sizes: [], allSizes: true } : null;
  }
  let best: PriceQuote | null = null;
  const onSale: number[] = [];
  for (const s of sizes) {
    const q = quote(p, s, live);
    if (!q.discount) continue;
    onSale.push(s);
    if (!best || q.price < best.price) best = q;
  }
  if (!best?.discount) return null;
  return {
    price: best.price,
    base: best.base,
    discount: best.discount,
    sizes: onSale,
    allSizes: onSale.length === sizes.length,
  };
}

/**
 * The product as shoppers should see it: `price` is the sale price (for one
 * size when given, else the lowest), and `compareAt` the price it replaces.
 */
export function pricedProduct(p: Product, live: readonly Discount[], size?: number): Product {
  if (size !== undefined) {
    const q = quote(p, size, live);
    return q.discount ? { ...p, price: q.price, compareAt: Math.max(p.compareAt ?? 0, q.base) } : p;
  }
  const sale = productSale(p, live);
  return sale ? { ...p, price: sale.price, compareAt: Math.max(p.compareAt ?? 0, sale.base) } : p;
}

/** "-15%", "-10,000", "= 45,000": the discount's value in a few characters. */
export function discountValueLabel(d: Pick<Discount, "kind" | "value">, format: (n: number) => string) {
  if (d.kind === "percent") return `-${d.value}%`;
  if (d.kind === "amount") return `-${format(d.value)}`;
  return `= ${format(d.value)}`;
}

/* ---------------------------------------------------------------- store */

const DAY = 24 * 60 * 60 * 1000;
const at = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString();

/** Demo discounts; the demo orders and sales inside their dates are priced with them. */
export const seedDiscounts: Discount[] = [
  {
    id: "dsc-winter-running",
    name: "Winter running sale",
    note: "Clear the running wall before the spring drop.",
    kind: "percent",
    value: 15,
    scope: "filters",
    brands: [],
    categories: ["running"],
    genders: [],
    products: [],
    sizes: [],
    excluded: [],
    channels: ["website", "pos", "orders"],
    startsAt: at(2026, 12, 1),
    endsAt: at(2027, 1, 15),
    enabled: true,
    createdAt: at(2026, 11, 28),
    updatedAt: at(2026, 11, 28),
  },
  {
    id: "dsc-big-sizes",
    name: "Big sizes clearance",
    note: "EU 45 and up sit on the shelf longest.",
    kind: "amount",
    value: 10000,
    scope: "filters",
    brands: [],
    categories: [],
    genders: ["men"],
    products: [],
    sizes: [45, 46, 47],
    excluded: [],
    channels: ["website", "pos"],
    startsAt: at(2026, 11, 20),
    endsAt: null,
    enabled: true,
    createdAt: at(2026, 11, 20),
    updatedAt: at(2026, 11, 20),
  },
  {
    id: "dsc-womens-day",
    name: "Women's Day",
    note: "",
    kind: "percent",
    value: 20,
    scope: "filters",
    brands: [],
    categories: [],
    genders: ["women"],
    products: [],
    sizes: [],
    excluded: [],
    channels: ["website", "pos", "orders"],
    startsAt: at(2027, 3, 1),
    endsAt: at(2027, 3, 9),
    enabled: true,
    createdAt: at(2026, 12, 2),
    updatedAt: at(2026, 12, 2),
  },
  {
    id: "dsc-black-friday",
    name: "Black Friday",
    note: "Store-wide, four days.",
    kind: "percent",
    value: 25,
    scope: "all",
    brands: [],
    categories: [],
    genders: [],
    products: [],
    sizes: [],
    excluded: [],
    channels: ["website", "pos", "orders"],
    startsAt: at(2026, 11, 27),
    endsAt: new Date(Date.UTC(2026, 10, 27) + 4 * DAY).toISOString(),
    enabled: true,
    createdAt: at(2026, 11, 20),
    updatedAt: at(2026, 11, 20),
  },
];

export const useDiscounts = createCollection<Discount>("raven.discounts", seedDiscounts);

/**
 * Live discounts honoured on a channel at `now`, read outside React. A coupon
 * counts only when its `code` is given.
 */
export function liveDiscounts(
  channel: DiscountChannel,
  now = Date.now(),
  code?: string | null,
): Discount[] {
  return useDiscounts
    .getItems()
    .filter(
      (d) =>
        d.channels.includes(channel) &&
        discountStatus(d, now) === "active" &&
        coversCode(d, code),
    );
}

/** Pre-rendered pages price against the catalogue's own date, then the real clock takes over. */
const SERVER_NOW = new Date(catalogueDate).getTime();

/**
 * Prices with the live discounts of one channel, re-checked every minute so a
 * sale that starts or ends while the page is open takes effect.
 */
export function useDiscountPricing(channel: DiscountChannel = "website", code?: string | null) {
  const { items, hydrated } = useDiscounts();
  const now = useClock(SERVER_NOW);

  const live = useMemo(
    () =>
      items.filter(
        (d) =>
          d.channels.includes(channel) &&
          discountStatus(d, now) === "active" &&
          coversCode(d, code),
      ),
    [items, now, channel, code],
  );

  const quoteOf = useCallback((p: Product, size?: number) => quote(p, size, live), [live]);
  const saleOf = useCallback((p: Product) => productSale(p, live), [live]);
  const priced = useCallback((p: Product, size?: number) => pricedProduct(p, live, size), [live]);

  return { live, now, hydrated, quoteOf, saleOf, priced };
}
