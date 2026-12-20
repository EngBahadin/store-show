"use client";

import { useEffect } from "react";

import { getProduct, type ProductColor } from "@/data/products";
import { applyStockChanges, stockQty, useCustomers, useOrders } from "@/lib/admin/stores";
import { colorsOf } from "@/lib/colors";
import { newId, type Order, type OrderItem, type OrderLocation } from "@/lib/admin/types";
import { toLatinDigits } from "@/lib/format";
import type { CartItem } from "@/lib/store/cart";
import { liveDiscounts, quote } from "@/lib/store/discounts";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";
import { getCatalogue } from "@/lib/store/seller-store";
import { deliveryFeeFor, getStoreSettings } from "@/lib/store/store-settings";

/**
 * Storefront checkout. The site is static, so a placed order is written to the
 * same localStorage collections the seller panel reads (orders + customers),
 * tagged with the shopper's Google email so their profile can list it.
 */

export type DeliveryDetails = {
  name: string;
  phone: string;
  location: OrderLocation;
};

/* ------------------------------------------------------------ phone */

/**
 * Normalises an Iraqi mobile number to "07XXXXXXXXX". Accepts Kurdish/Arabic
 * digits, spaces and dashes, and the +964 / 00964 / 964 prefixes.
 * Returns null when it isn't a valid mobile number.
 */
export function normalizeIraqiPhone(raw: string): string | null {
  let digits = toLatinDigits(raw).replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("964")) digits = "0" + digits.slice(3);
  if (/^7\d{9}$/.test(digits)) digits = "0" + digits;
  return /^07\d{9}$/.test(digits) ? digits : null;
}

/** "07501234567" -> "0750 123 4567" */
export function formatIraqiPhone(phone: string) {
  return phone.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3");
}

/* ------------------------------------- saved delivery details per account */

type SavedState = { byEmail: Record<string, DeliveryDetails> };

const savedStore = createPersistedStore<SavedState>({
  key: "raven.checkout.saved",
  version: 1,
  initial: { byEmail: {} },
  parse: (payload) =>
    payload.byEmail && typeof payload.byEmail === "object"
      ? { byEmail: payload.byEmail as Record<string, DeliveryDetails> }
      : null,
});

/** The delivery details this account used last time, if any. */
export function useSavedDelivery(email: string | undefined) {
  const { value, hydrated } = usePersistedStore(savedStore);
  return {
    saved: email ? value.byEmail[email.toLowerCase()] : undefined,
    hydrated,
  };
}

/* ------------------------------------------------------------- orders */

/** Orders this account placed on the website, newest first. */
const DEMO_CLAIMS_KEY = "raven.demoOrders";
const DEMO_STATUSES: Order["status"][] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

/**
 * Demo data: the first time an account with no orders signs in, it takes one
 * seeded order of each status (the newest one no account owns yet), so the
 * profile's order history and its detail page have something to show. Runs
 * once per email, so orders the shopper cancels or the seller edits stay put.
 */
function claimDemoOrders(email: string) {
  let claimed: string[] = [];
  try {
    const raw = JSON.parse(localStorage.getItem(DEMO_CLAIMS_KEY) ?? "[]");
    if (Array.isArray(raw)) claimed = raw;
  } catch {
    // Unreadable flag: treat as not claimed yet.
  }
  if (claimed.includes(email)) return;

  const items = useOrders.getItems();
  if (!items.some((o) => o.accountEmail?.toLowerCase() === email)) {
    const free = items
      .filter((o) => !o.accountEmail)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const status of DEMO_STATUSES) {
      const order = free.find((o) => o.status === status);
      if (order) useOrders.update(order.id, { accountEmail: email });
    }
  }

  try {
    localStorage.setItem(DEMO_CLAIMS_KEY, JSON.stringify([...claimed, email]));
  } catch {
    // Private mode: the demo orders are simply offered again next visit.
  }
}

export function useAccountOrders(email: string | undefined) {
  const { items, hydrated } = useOrders();
  const key = email?.toLowerCase();

  useEffect(() => {
    if (hydrated && key) claimDemoOrders(key);
  }, [hydrated, key]);

  const orders = key
    ? items
        .filter((o) => o.accountEmail?.toLowerCase() === key)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  return { orders, hydrated };
}

/** Shoppers may cancel an order only until the seller confirms it. */
export function canCancelOrder(order: Order) {
  return order.status === "pending";
}

/**
 * Cancels one of this account's own orders while it is still pending, and puts
 * its pairs back in stock (each line in its own size and color). Reads the
 * stored order first, so a seller who confirmed it meanwhile wins.
 * Returns false when the order can no longer be cancelled.
 */
export function cancelOrder(orderId: string, email: string): boolean {
  const order = useOrders.getItems().find((o) => o.id === orderId);
  if (!order || order.accountEmail?.toLowerCase() !== email.toLowerCase()) return false;
  if (!canCancelOrder(order)) return false;

  useOrders.update(order.id, { status: "cancelled" });

  const catalogue = getCatalogue();
  applyStockChanges(
    order.items.flatMap((item) => {
      const product = catalogue.find((x) => x.slug === item.slug) ?? getProduct(item.slug);
      if (!product) return [];
      return [
        {
          product,
          size: item.size,
          color: item.color?.id,
          delta: item.qty,
          reason: "restock" as const,
          note: `#${order.number} cancelled by customer`,
        },
      ];
    }),
  );
  return true;
}

/** A cart line asking for more pairs than are on hand. */
export type Shortage = {
  name: string;
  size: number;
  color: ProductColor | null;
  /** Pairs on hand of that size (and color). */
  available: number;
};

/** Thrown by placeOrder when the stock changed since the shopper filled the cart. */
export class OutOfStockError extends Error {
  constructor(readonly shortages: Shortage[]) {
    super("Not enough stock");
    this.name = "OutOfStockError";
  }
}

/**
 * Writes the order (and the customer, matched by phone) into the seller
 * panel's collections, and takes its pairs out of stock: each line from its
 * own size and color only. Checks every line against the stored counts first
 * and throws OutOfStockError, placing nothing, when any is short.
 * Returns the new order.
 */
export function placeOrder({
  email,
  details,
  cart,
  note,
}: {
  email: string;
  details: DeliveryDetails;
  cart: CartItem[];
  note: string;
}): Order {
  // Same prices the cart showed: the seller's live price, less any discount running online.
  const catalogue = getCatalogue();
  const live = liveDiscounts("website");
  const shortages: Shortage[] = [];
  const lines = cart.flatMap((line) => {
    const product = catalogue.find((x) => x.slug === line.slug);
    if (!product || product.price <= 0 || !Number.isSafeInteger(line.qty) || line.qty <= 0) {
      shortages.push({ name: product?.name ?? getProduct(line.slug)?.name ?? line.slug, size: line.size, color: null, available: 0 });
      return [];
    }
    const colors = colorsOf(product);
    // Older cart lines may omit the color. A single color is unambiguous.
    const color = line.color ? colors.find((c) => c.id === line.color) ?? null : colors.length === 1 ? colors[0] : null;
    return [{ line, product, color }];
  });

  // Every line against the pairs on hand of its own size and color. Lines for
  // the same pair are added up first, so two lines can't share one pair.
  const wanted = new Map<string, { qty: number; entry: (typeof lines)[number] }>();
  for (const entry of lines) {
    const key = `${entry.product.slug}|${entry.line.size}|${entry.color?.id ?? ""}`;
    const seen = wanted.get(key);
    wanted.set(key, { qty: (seen?.qty ?? 0) + entry.line.qty, entry: seen?.entry ?? entry });
  }
  for (const { qty, entry } of wanted.values()) {
    const { product, line, color } = entry;
    const missingColor = !color && (Boolean(line.color) || colorsOf(product).length > 0);
    const available = missingColor ? 0 : stockQty(product, line.size, color?.id);
    if (qty > available) {
      shortages.push({ name: product.name, size: line.size, color, available });
    }
  }
  if (shortages.length > 0) throw new OutOfStockError(shortages);

  const items: OrderItem[] = lines.map(({ line, product: p, color }) => {
    const q = quote(p, line.size, live);
    return {
      slug: p.slug,
      name: p.name,
      size: line.size,
      ...(color ? { color } : {}),
      qty: line.qty,
      price: q.price,
      ...(q.discount
        ? { discountId: q.discount.id, discountName: q.discount.name, listPrice: q.base }
        : {}),
    };
  });
  if (items.length === 0) throw new Error("Cart is empty");

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryFee = deliveryFeeFor(subtotal, getStoreSettings());
  const now = new Date().toISOString();
  const city = details.location.city?.trim() || "Sulaymaniyah";
  const address = details.location.address?.trim() ?? "";

  // Reuse the customer record when the seller already knows this phone.
  const existing = useCustomers.getItems().find((c) => c.phone === details.phone);
  let customerId: string;
  if (existing) {
    customerId = existing.id;
    useCustomers.update(existing.id, { name: details.name, city, address });
  } else {
    customerId = newId("cus");
    useCustomers.create({
      id: customerId,
      name: details.name,
      phone: details.phone,
      city,
      address,
      note: email,
      vip: false,
      createdAt: now,
    });
  }

  const number = Math.max(1000, ...useOrders.getItems().map((o) => o.number)) + 1;
  const order: Order = {
    id: newId("ord"),
    number,
    customerId,
    items,
    status: "pending",
    channel: "website",
    deliveryFee,
    discount: 0,
    note: note.trim(),
    location: {
      lat: details.location.lat,
      lng: details.location.lng,
      city,
      address,
      label: details.location.label?.trim() || undefined,
    },
    accountEmail: email,
    createdAt: now,
  };
  useOrders.create(order);

  applyStockChanges(
    lines.map(({ line, product, color }) => ({
      product,
      size: line.size,
      color: color?.id,
      delta: -line.qty,
      reason: "sale" as const,
      note: `#${number}`,
    })),
  );

  savedStore.update((prev) => ({
    byEmail: { ...prev.byEmail, [email.toLowerCase()]: details },
  }));

  return order;
}
