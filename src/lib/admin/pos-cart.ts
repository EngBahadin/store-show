"use client";

import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";
import { newId, type SaleItem } from "@/lib/admin/types";
import type { Product, ProductColor } from "@/data/products";
import { liveDiscounts, quote } from "@/lib/store/discounts";
import { getCatalogue } from "@/lib/store/seller-store";

/**
 * The register's open cart. It is shared by the sale page (where items are
 * picked) and the cart page (where prices, customer, coupon and payment are set), and
 * kept in localStorage so a reload mid-sale doesn't lose it.
 */
export type CartLine = SaleItem & { key: string };

const store = createPersistedStore<{ lines: CartLine[] }>({
  key: "raven.admin.posCart",
  version: 1,
  initial: { lines: [] },
  parse: (payload) => (Array.isArray(payload.lines) ? { lines: payload.lines as CartLine[] } : null),
});

const setLines = (updater: (prev: CartLine[]) => CartLine[]) =>
  store.update((prev) => {
    const lines = updater(prev.lines);
    return lines === prev.lines ? prev : { lines };
  });

/**
 * The register's price for one pair: the catalogue price less the biggest
 * discount running at the register for that size. The discount is recorded
 * on the line so the sale shows what it saved.
 */
function registerPrice(product: Product, size: number) {
  const q = quote(product, size, liveDiscounts("pos", Date.now(), cartCoupon));
  return {
    catalogPrice: q.price,
    discountId: q.discount?.id,
    discountName: q.discount?.name,
    listPrice: q.discount ? q.base : undefined,
  };
}

/** The coupon code typed on the cart page; coupon discounts price lines only with it. */
let cartCoupon: string | null = null;

/** Line price fields, charged at the register price, leaving out the discount ones when none applies. */
function withPrice(price: ReturnType<typeof registerPrice>) {
  return {
    catalogPrice: price.catalogPrice,
    unitPrice: price.catalogPrice,
    ...(price.discountId
      ? { discountId: price.discountId, discountName: price.discountName, listPrice: price.listPrice }
      : {}),
  };
}

/** A sale line for `qty` pairs of a product, at today's register price (used for exchanges). */
export function saleLineFor(product: Product, size: number, qty: number, color?: ProductColor): SaleItem {
  return {
    slug: product.slug,
    code: product.code,
    name: product.name,
    image: product.image,
    size,
    ...(color ? { color } : {}),
    qty,
    ...withPrice(registerPrice(product, size)),
  };
}

/** Whether a line holds this product, size and color (no color = a product without colors). */
export const isLineFor = (line: CartLine, slug: string, size: number, colorId?: string) =>
  line.slug === slug && line.size === size && line.color?.id === colorId;

/**
 * Adds `qty` pairs (one by default) of `product` in `size` (and `color`), or
 * bumps the existing line. The line never holds more than `max` pairs.
 */
function add(product: Product, size: number, max: number, color?: ProductColor, qty = 1) {
  setLines((prev) => {
    const existing = prev.find((l) => isLineFor(l, product.slug, size, color?.id));
    if (existing) {
      if (existing.qty >= max) return prev;
      const next = Math.min(max, existing.qty + Math.max(1, qty));
      return prev.map((l) => (l.key === existing.key ? { ...l, qty: next } : l));
    }
    if (max <= 0) return prev;
    return [
      ...prev,
      {
        key: newId("pos"),
        slug: product.slug,
        code: product.code,
        name: product.name,
        image: product.image,
        size,
        ...(color ? { color } : {}),
        qty: Math.min(max, Math.max(1, qty)),
        ...withPrice(registerPrice(product, size)),
      },
    ];
  });
}

/** Sets a line's quantity; zero or less removes it. */
function setQty(key: string, qty: number) {
  setLines((prev) =>
    qty <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, qty } : l)),
  );
}

function setPrice(key: string, unitPrice: number) {
  setLines((prev) => prev.map((l) => (l.key === key ? { ...l, unitPrice: Math.max(0, unitPrice) } : l)));
}

/**
 * Moves a line to another size and/or color, merging into a line that already
 * has that pair (capped at `max`, the stock of the new size and color).
 */
function setVariant(key: string, size: number, color: ProductColor | undefined, max: number) {
  setLines((prev) => {
    const target = prev.find((l) => l.key === key);
    if (!target || max <= 0) return prev;
    if (target.size === size && target.color?.id === color?.id) return prev;
    const duplicate = prev.find((l) => l.key !== key && isLineFor(l, target.slug, size, color?.id));
    if (duplicate) {
      return prev
        .filter((l) => l.key !== key)
        .map((l) => (l.key === duplicate.key ? { ...l, qty: Math.min(max, l.qty + target.qty) } : l));
    }
    // A new size can have another discount: re-price, keeping a price the cashier typed in.
    const product = getCatalogue().find((p) => p.slug === target.slug);
    return prev.map((l) => {
      if (l.key !== key) return l;
      const { color: _old, ...rest } = l;
      void _old;
      const moved = { ...rest, size, ...(color ? { color } : {}), qty: Math.min(max, l.qty) };
      if (!product) return moved;
      const { discountId: _d, discountName: _n, listPrice: _l, ...plain } = moved;
      void _d;
      void _n;
      void _l;
      const custom = l.unitPrice !== l.catalogPrice;
      return {
        ...plain,
        ...withPrice(registerPrice(product, size)),
        ...(custom ? { unitPrice: l.unitPrice } : {}),
      };
    });
  });
}

/**
 * Sets the sale's coupon code and re-prices every line, so a coupon discount
 * kicks in (or drops out). Prices typed by hand stay.
 */
function setCoupon(code: string | null) {
  cartCoupon = code;
  const catalogue = getCatalogue();
  setLines((prev) => {
    let changed = false;
    const next = prev.map((l) => {
      const product = catalogue.find((p) => p.slug === l.slug);
      if (!product) return l;
      const price = registerPrice(product, l.size);
      if (price.catalogPrice === l.catalogPrice && price.discountId === l.discountId) return l;
      changed = true;
      const { discountId: _d, discountName: _n, listPrice: _l, ...plain } = l;
      void _d;
      void _n;
      void _l;
      const custom = l.unitPrice !== l.catalogPrice;
      return { ...plain, ...withPrice(price), ...(custom ? { unitPrice: l.unitPrice } : {}) };
    });
    return changed ? next : prev;
  });
}

const remove = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));
const clear = () => setLines(() => []);

export function usePosCart() {
  const { value, hydrated } = usePersistedStore(store);
  return { lines: value.lines, hydrated, add, setQty, setPrice, setVariant, setCoupon, remove, clear };
}
