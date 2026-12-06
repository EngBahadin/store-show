"use client";

import { useCallback } from "react";

import type { Product } from "@/data/products";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";
import { useSeller } from "@/lib/store/seller-store";

import { createCollection } from "./collection";
import {
  seedActivity,
  seedCustomers,
  seedOrders,
  seedReturns,
  seedRoles,
  seedSales,
  seedStaff,
} from "./seed";
import {
  newId,
  type Action,
  type ActivityEntry,
  type Customer,
  type Module,
  type Order,
  type ReturnRequest,
  type Role,
  type Sale,
  type Staff,
  type StockMovement,
  type StockReason,
} from "./types";

export const useOrders = createCollection<Order>(
  "raven.admin.orders",
  seedOrders,
);
export const useSales = createCollection<Sale>("raven.admin.sales", seedSales);
export const useCustomers = createCollection<Customer>(
  "raven.admin.customers",
  seedCustomers,
);
export const useReturns = createCollection<ReturnRequest>(
  "raven.admin.returns",
  seedReturns,
);
export const useStaff = createCollection<Staff>("raven.admin.staff", seedStaff);
export const useRoles = createCollection<Role>("raven.admin.roles", seedRoles);
/** Who did what, newest first. Capped so it can't outgrow localStorage. */
export const useActivity = createCollection<ActivityEntry>(
  "raven.admin.activity",
  seedActivity,
  { limit: 1000 },
);

/* ------------------------------------------------------------------ stock */

type StockState = {
  /** slug -> size -> pairs on hand. */
  levels: Record<string, Record<string, number>>;
  movements: StockMovement[];
};

const stockStore = createPersistedStore<StockState>({
  key: "raven.admin.stock",
  version: 1,
  initial: { levels: {}, movements: [] },
  parse: (payload) =>
    payload.levels &&
    typeof payload.levels === "object" &&
    Array.isArray(payload.movements)
      ? {
          levels: payload.levels as StockState["levels"],
          movements: payload.movements as StockMovement[],
        }
      : null,
});

/** Deterministic plausible starting count for one product and size. */
function defaultQty(slug: string, size: number) {
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return ((hash + Math.round(size) * 7) % 6) + 2;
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
 * Pair counts per size, kept in step with the catalogue. A size is marked sold
 * out on the storefront when it reaches 0, and becomes available again as soon
 * as it has stock.
 */
export function useStock() {
  const { value, hydrated } = usePersistedStore(stockStore);
  const { updateProduct } = useSeller();

  const qtyOf = useCallback(
    (product: Product, size: number) => {
      if (!product.sizes.includes(size)) return 0;
      if (product.soldOutSizes?.includes(size)) return 0;
      const stored = value.levels[product.slug]?.[String(size)];
      if (typeof stored === "number" && Number.isFinite(stored)) {
        return Math.max(0, stored);
      }
      const catalogQty = product.sizeStock?.[size];
      if (typeof catalogQty === "number" && Number.isFinite(catalogQty)) {
        return Math.max(0, catalogQty);
      }
      return defaultQty(product.slug, size);
    },
    [value.levels],
  );

  const totalOf = useCallback(
    (product: Product) =>
      product.sizes.reduce((sum, s) => sum + qtyOf(product, s), 0),
    [qtyOf],
  );

  /**
   * Applies several stock changes in one go (adding any new size to its
   * product) and logs them. Works against running values so multiple lines for
   * the same product & size don't overwrite each other.
   */
  const applyStock = useCallback(
    (changes: StockChange[]) => {
      if (changes.length === 0) return;

      const working = new Map<string, Product>();
      const patch: Record<string, Record<string, number>> = {};
      const logged: StockMovement[] = [];
      const now = new Date().toISOString();

      const read = (product: Product, size: number) => {
        const patched = patch[product.slug]?.[String(size)];
        if (patched !== undefined) return patched;
        return qtyOf(product, size);
      };

      for (const change of changes) {
        let product = working.get(change.product.slug) ?? change.product;
        const size = change.size;
        const known = product.sizes.includes(size);

        const current = read(product, size);
        const next = Math.max(
          0,
          Math.round(change.qty ?? current + (change.delta ?? 0)),
        );
        (patch[product.slug] ??= {})[String(size)] = next;

        if (next !== current) {
          logged.unshift({
            id: newId("mov"),
            slug: product.slug,
            size,
            delta: next - current,
            reason: change.reason,
            note: change.note ?? "",
            createdAt: now,
          });
        }

        // Sync product sizes & soldOutSizes.
        const sizes = known
          ? product.sizes
          : [...product.sizes, size].sort((a, b) => a - b);
        const soldOut = new Set(product.soldOutSizes ?? []);
        if (next === 0) soldOut.add(size);
        else soldOut.delete(size);
        const soldOutSizes = sizes.filter((s) => soldOut.has(s));
        product = {
          ...product,
          sizes,
          soldOutSizes,
          stock: sizes.length - soldOutSizes.length,
        };
        working.set(product.slug, product);
      }

      for (const product of working.values()) {
        updateProduct(product.slug, {
          sizes: product.sizes,
          soldOutSizes: product.soldOutSizes,
          stock: product.stock,
        });
      }

      stockStore.update((prev) => {
        const levels = { ...prev.levels };
        for (const [slug, bySize] of Object.entries(patch)) {
          levels[slug] = { ...levels[slug], ...bySize };
        }
        return {
          levels,
          movements: [...logged, ...prev.movements].slice(0, 400),
        };
      });
    },
    [qtyOf, updateProduct],
  );

  /** Sets the count for one size and logs the change. */
  const setQty = useCallback(
    (
      product: Product,
      size: number,
      qty: number,
      reason: StockReason,
      note = "",
    ) => applyStock([{ product, size, qty, reason, note }]),
    [applyStock],
  );

  /** Drops a size from the product entirely. */
  const removeSize = useCallback(
    (product: Product, size: number) => {
      const sizes = product.sizes.filter((s) => s !== size);
      const soldOutSizes = (product.soldOutSizes ?? []).filter(
        (s) => s !== size,
      );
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
 * Appends a line to the activity log, signed by whoever is using the panel.
 * Safe to call from any event handler — it reads the session outside React.
 */
export function logActivity(
  entry: Omit<ActivityEntry, "id" | "createdAt" | "staffId" | "staffName">,
) {
  const staffId = sessionStore.getSnapshot().value.staffId;
  const member =
    useStaff.getItems().find((s) => s.id === staffId) ?? useStaff.getItems()[0];
  useActivity.create({
    id: newId("act"),
    createdAt: new Date().toISOString(),
    staffId: member?.id ?? staffId,
    staffName: member?.name ?? "—",
    ...entry,
  });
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
