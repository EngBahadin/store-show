"use client";

import { getProduct } from "@/data/products";
import { useCustomers, useOrders } from "@/lib/admin/stores";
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
export function useAccountOrders(email: string | undefined) {
  const { items, hydrated } = useOrders();
  const key = email?.toLowerCase();
  const orders = key
    ? items
        .filter((o) => o.accountEmail?.toLowerCase() === key)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];
  return { orders, hydrated };
}

/**
 * Writes the order (and the customer, matched by phone) into the seller
 * panel's collections. Returns the new order.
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
  const items: OrderItem[] = cart.flatMap((line) => {
    const p = catalogue.find((x) => x.slug === line.slug) ?? getProduct(line.slug);
    if (!p) return [];
    const q = quote(p, line.size, live);
    return [
      {
        slug: p.slug,
        name: p.name,
        size: line.size,
        qty: line.qty,
        price: q.price,
        ...(q.discount
          ? { discountId: q.discount.id, discountName: q.discount.name, listPrice: q.base }
          : {}),
      },
    ];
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

  savedStore.update((prev) => ({
    byEmail: { ...prev.byEmail, [email.toLowerCase()]: details },
  }));

  return order;
}
