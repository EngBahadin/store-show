"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { getProduct, type Product } from "@/data/products";
import { useDiscountPricing, type PriceQuote } from "@/lib/store/discounts";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";
import { useCatalogue } from "@/lib/store/seller-store";
import { deliveryFeeFor, useStoreSettings } from "@/lib/store/store-settings";

export type CartItem = {
  /** The product, which for a shoe sold as one product per color is also the color variant. */
  slug: string;
  size: number;
  /** Color id, for products stocked in colors: pairs are counted per size and color. */
  color?: string;
  qty: number;
};

/** What tells two cart lines apart: the product, the EU size and the color. */
export type CartLine = Pick<CartItem, "slug" | "size" | "color">;

export const sameLine = (a: CartLine, b: CartLine) =>
  a.slug === b.slug && a.size === b.size && (a.color ?? null) === (b.color ?? null);

/** A stable React key for a cart line. */
export const lineKey = (line: CartLine) => `${line.slug}|${line.size}|${line.color ?? ""}`;

type CartState = {
  items: CartItem[];
  note: string;
};

type CartContextValue = {
  items: CartItem[];
  add: (slug: string, size: number, qty?: number, color?: string) => void;
  remove: (line: CartLine) => void;
  setQty: (line: CartLine, qty: number) => void;
  clear: () => void;
  count: number;
  /** One pair of a cart line: its price after any running discount, and the price it replaces. */
  priceOf: (slug: string, size: number) => PriceQuote | null;
  /** The live product of a cart line (the seller's own products included). */
  productOf: (slug: string) => Product | undefined;
  subtotal: number;
  deliveryFee: number;
  total: number;
  note: string;
  setNote: (note: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  hydrated: boolean;
};

const CartContext = createContext<CartContextValue | null>(null);

const store = createPersistedStore<CartState>({
  key: "raven.cart",
  version: 1,
  initial: { items: [], note: "" },
  parse: (payload) =>
    Array.isArray(payload.items)
      ? {
          items: payload.items as CartItem[],
          note: typeof payload.note === "string" ? payload.note : "",
        }
      : null,
});

export function CartProvider({ children }: { children: ReactNode }) {
  const { value: state, hydrated } = usePersistedStore(store);
  const { items, note } = state;

  // Purely ephemeral — the cart sheet should never reopen itself on reload.
  const [isOpen, setIsOpen] = useState(false);

  const add = useCallback((slug: string, size: number, qty = 1, color?: string) => {
    const line: CartLine = { slug, size, ...(color ? { color } : {}) };
    store.update((prev) => {
      const index = prev.items.findIndex((i) => sameLine(i, line));
      if (index > -1) {
        const next = [...prev.items];
        next[index] = { ...next[index], qty: next[index].qty + qty };
        return { ...prev, items: next };
      }
      return { ...prev, items: [...prev.items, { ...line, qty }] };
    });
    setIsOpen(true);
  }, []);

  const remove = useCallback((line: CartLine) => {
    store.update((prev) => ({
      ...prev,
      items: prev.items.filter((i) => !sameLine(i, line)),
    }));
  }, []);

  const setQty = useCallback(
    (line: CartLine, qty: number) => {
      if (qty <= 0) {
        remove(line);
        return;
      }
      store.update((prev) => ({
        ...prev,
        items: prev.items.map((i) => (sameLine(i, line) ? { ...i, qty } : i)),
      }));
    },
    [remove],
  );

  const clear = useCallback(() => {
    store.update(() => ({ items: [], note: "" }));
  }, []);

  const setNote = useCallback((note: string) => {
    store.update((prev) => ({ ...prev, note }));
  }, []);

  const count = useMemo(
    () => items.reduce((acc, item) => acc + item.qty, 0),
    [items],
  );

  // The seller's live prices (not the catalogue file's), less any discount running on the website.
  const { products } = useCatalogue();
  const { quoteOf } = useDiscountPricing("website");
  const productOf = useCallback(
    (slug: string) => products.find((p) => p.slug === slug) ?? getProduct(slug),
    [products],
  );
  const priceOf = useCallback(
    (slug: string, size: number) => {
      const product = productOf(slug);
      return product ? quoteOf(product, size) : null;
    },
    [productOf, quoteOf],
  );

  const subtotal = useMemo(
    () => items.reduce((acc, item) => acc + (priceOf(item.slug, item.size)?.price ?? 0) * item.qty, 0),
    [items, priceOf],
  );

  const { settings } = useStoreSettings();
  const deliveryFee = useMemo(
    () => (subtotal === 0 ? 0 : deliveryFeeFor(subtotal, settings)),
    [subtotal, settings],
  );

  const total = useMemo(() => subtotal + deliveryFee, [subtotal, deliveryFee]);

  const value = useMemo(
    () => ({
      items,
      add,
      remove,
      setQty,
      clear,
      count,
      priceOf,
      productOf,
      subtotal,
      deliveryFee,
      total,
      note,
      setNote,
      isOpen,
      setIsOpen,
      hydrated,
    }),
    [
      items,
      add,
      remove,
      setQty,
      clear,
      count,
      priceOf,
      productOf,
      subtotal,
      deliveryFee,
      total,
      note,
      setNote,
      isOpen,
      hydrated,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
