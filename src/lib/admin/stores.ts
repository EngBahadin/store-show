"use client";

import { useCallback } from "react";

import type { Product } from "@/data/products";
import {
  createPersistedStore,
  usePersistedStore,
} from "@/lib/store/persisted";
import { useSeller } from "@/lib/store/seller-store";

import { createCollection } from "./collection";
import {
  seedCustomers,
  seedOrders,
  seedReturns,
  seedRoles,
  seedStaff,
} from "./seed";
import {
  newId,
  type Action,
  type Customer,
  type Module,
  type Order,
  type ReturnRequest,
  type Role,
  type Staff,
  type StockMovement,
  type StockReason,
} from "./types";

export const useOrders = createCollection<Order>("raven.admin.orders", seedOrders);
export const useCustomers = createCollection<Customer>("raven.admin.customers", seedCustomers);
export const useReturns = createCollection<ReturnRequest>("raven.admin.returns", seedReturns);
export const useStaff = createCollection<Staff>("raven.admin.staff", seedStaff);
export const useRoles = createCollection<Role>("raven.admin.roles", seedRoles);

/* ------------------------------------------------------------------ stock */

type StockState = {
  /** slug -> size -> pairs on hand. Missing entries fall back to defaultQty. */
  levels: Record<string, Record<string, number>>;
  movements: StockMovement[];
};

const stockStore = createPersistedStore<StockState>({
  key: "raven.admin.stock",
  version: 1,
  initial: { levels: {}, movements: [] },
  parse: (payload) =>
    payload.levels && typeof payload.levels === "object" && Array.isArray(payload.movements)
      ? {
          levels: payload.levels as StockState["levels"],
          movements: payload.movements as StockMovement[],
        }
      : null,
});

/** A plausible starting count, stable for a given product and size. */
function defaultQty(slug: string, size: number) {
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return ((hash + Math.round(size) * 7) % 6) + 1;
}

export const LOW_STOCK = 2;

/** One stock change: either an absolute `qty` or a signed `delta`. */
export type StockChange = {
  product: Product;
  size: number;
  qty?: number;
  delta?: number;
  reason: StockReason;
  note?: string;
};

/**
 * Pair counts per size, kept in step with the catalogue. The product's
 * `soldOutSizes` stays the storefront's source of truth for availability: a
 * size that hits 0 here is marked sold out there, and a size marked sold out
 * on the Products page reads as 0 here.
 */
export function useStock() {
  const { value, hydrated } = usePersistedStore(stockStore);
  const { updateProduct } = useSeller();

  const qtyOf = useCallback(
    (product: Product, size: number) => {
      if (product.soldOutSizes?.includes(size)) return 0;
      const stored = value.levels[product.slug]?.[String(size)];
      return Math.max(1, stored ?? defaultQty(product.slug, size));
    },
    [value.levels],
  );

  const totalOf = useCallback(
    (product: Product) => product.sizes.reduce((sum, s) => sum + qtyOf(product, s), 0),
    [qtyOf],
  );

  /**
   * Applies several stock changes in one go (adding any new size to its
   * product) and logs them. Changes are worked through against running
   * values, so two changes to the same product — an exchange, or an order with
   * two lines of one model — don't overwrite each other.
   */
  const applyStock = useCallback(
    (changes: StockChange[]) => {
      const working = new Map<string, Product>();
      const levels: Record<string, Record<string, number>> = {};
      const logged: StockMovement[] = [];
      const now = new Date().toISOString();

      for (const change of changes) {
        let product = working.get(change.product.slug) ?? change.product;
        const key = String(change.size);
        const known = product.sizes.includes(change.size);
        const current = !known
          ? 0
          : product.soldOutSizes?.includes(change.size)
            ? 0
            : (levels[product.slug]?.[key] ?? qtyOf(product, change.size));
        const next = Math.max(0, Math.round(change.qty ?? current + (change.delta ?? 0)));

        const sizes = known
          ? product.sizes
          : [...product.sizes, change.size].sort((a, b) => a - b);
        const soldOut = new Set(product.soldOutSizes ?? []);
        if (next === 0) soldOut.add(change.size);
        else soldOut.delete(change.size);
        const soldOutSizes = sizes.filter((s) => soldOut.has(s));
        product = { ...product, sizes, soldOutSizes, stock: sizes.length - soldOutSizes.length };
        working.set(product.slug, product);
        (levels[product.slug] ??= {})[key] = next;

        if (next !== current)
          logged.unshift({
            id: newId("mov"),
            slug: product.slug,
            size: change.size,
            delta: next - current,
            reason: change.reason,
            note: change.note ?? "",
            createdAt: now,
          });
      }

      for (const product of working.values())
        updateProduct(product.slug, {
          sizes: product.sizes,
          soldOutSizes: product.soldOutSizes,
          stock: product.stock,
        });

      stockStore.update((prev) => {
        const merged = { ...prev.levels };
        for (const [slug, bySize] of Object.entries(levels))
          merged[slug] = { ...merged[slug], ...bySize };
        return { levels: merged, movements: [...logged, ...prev.movements].slice(0, 300) };
      });
    },
    [qtyOf, updateProduct],
  );

  /** Sets the count for one size (adding the size to the product if it is new) and logs the change. */
  const setQty = useCallback(
    (product: Product, size: number, qty: number, reason: StockReason, note = "") =>
      applyStock([{ product, size, qty, reason, note }]),
    [applyStock],
  );

  /** Drops a size from the product entirely. */
  const removeSize = useCallback(
    (product: Product, size: number) => {
      const sizes = product.sizes.filter((s) => s !== size);
      const soldOutSizes = (product.soldOutSizes ?? []).filter((s) => s !== size);
      updateProduct(product.slug, {
        sizes,
        soldOutSizes,
        stock: sizes.length - soldOutSizes.length,
      });
      stockStore.update((prev) => {
        const bySize = { ...prev.levels[product.slug] };
        delete bySize[String(size)];
        return { ...prev, levels: { ...prev.levels, [product.slug]: bySize } };
      });
    },
    [updateProduct],
  );

  const deleteMovement = useCallback((id: string) => {
    stockStore.update((prev) => ({
      ...prev,
      movements: prev.movements.filter((m) => m.id !== id),
    }));
  }, []);

  const clearMovements = useCallback(() => {
    stockStore.update((prev) => ({ ...prev, movements: [] }));
  }, []);

  return {
    hydrated,
    movements: value.movements,
    qtyOf,
    totalOf,
    applyStock,
    setQty,
    removeSize,
    deleteMovement,
    clearMovements,
  };
}

/* ------------------------------------------------- session + permissions */

const sessionStore = createPersistedStore<{ staffId: string }>({
  key: "raven.admin.session",
  version: 1,
  initial: { staffId: seedStaff[0].id },
  parse: (payload) =>
    typeof payload.staffId === "string" ? { staffId: payload.staffId } : null,
});

export function setActingStaff(staffId: string) {
  sessionStore.update(() => ({ staffId }));
}

/**
 * Who is using the panel and what their role allows. There is no login on a
 * static site, so this is a "view as" switch for shaping the UI per role, not a
 * security boundary — anyone with the browser can change it.
 */
export function useSession() {
  const { value } = usePersistedStore(sessionStore);
  const { items: staff } = useStaff();
  const { items: roles } = useRoles();

  const owner = roles.find((r) => r.locked) ?? roles[0];
  const me =
    staff.find((s) => s.id === value.staffId && s.active) ??
    staff.find((s) => s.roleId === owner?.id) ??
    staff[0];
  const role = roles.find((r) => r.id === me?.roleId) ?? owner;

  const can = useCallback(
    (module: Module, action: Action = "view") =>
      Boolean(role?.locked || role?.permissions[module]?.includes(action)),
    [role],
  );

  return { me, role, can, staff };
}

/** Forgets every stock count and movement, falling back to the defaults. */
export function resetStock() {
  stockStore.update(() => ({ levels: {}, movements: [] }));
}
