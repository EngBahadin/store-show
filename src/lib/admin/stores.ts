"use client";

import { useCallback } from "react";

import type { Product } from "@/data/products";
import { site } from "@/lib/site";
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

export const BRANCH_IDS = site.branches.map((b) => b.id);
export const DEFAULT_BRANCH_ID = site.branches[0]?.id ?? "ashti";

type StockState = {
  /** Legacy total map: slug -> size -> pairs on hand. Kept in sync with branch totals. */
  levels: Record<string, Record<string, number>>;
  /** Per-branch counts: branchId -> slug -> size -> pairs on hand. */
  branchLevels: Record<string, Record<string, Record<string, number>>>;
  movements: StockMovement[];
};

const stockStore = createPersistedStore<StockState>({
  key: "raven.admin.stock",
  version: 1,
  initial: { levels: {}, branchLevels: {}, movements: [] },
  parse: (payload) =>
    payload.levels &&
    typeof payload.levels === "object" &&
    Array.isArray(payload.movements)
      ? {
          levels: payload.levels as StockState["levels"],
          branchLevels:
            payload.branchLevels && typeof payload.branchLevels === "object"
              ? (payload.branchLevels as StockState["branchLevels"])
              : {},
          movements: payload.movements as StockMovement[],
        }
      : null,
});

/** Deterministic plausible starting count for one branch, product, and size. */
function defaultBranchQty(branchId: string, slug: string, size: number) {
  let hash = 0;
  for (const ch of `${branchId}:${slug}`)
    hash = (hash * 31 + ch.charCodeAt(0)) % 997;
  return ((hash + Math.round(size) * 7) % 4) + 1;
}

export const LOW_STOCK = 2;

/** One stock change: either an absolute `qty` or a signed `delta`, optionally scoped to a branch. */
export type StockChange = {
  product: Product;
  size: number;
  branchId?: string;
  qty?: number;
  delta?: number;
  reason: StockReason;
  note?: string;
};

/**
 * Pair counts per branch and per size, kept in step with the catalogue.
 * A size is marked sold out on the storefront when its total across all
 * branches reaches 0, and becomes available again as soon as any branch has > 0.
 */
export function useStock() {
  const { value, hydrated } = usePersistedStore(stockStore);
  const { updateProduct } = useSeller();

  const qtyOfBranch = useCallback(
    (product: Product, size: number, branchId: string) => {
      if (!product.sizes.includes(size)) return 0;
      if (product.soldOutSizes?.includes(size)) return 0;
      const stored =
        value.branchLevels[branchId]?.[product.slug]?.[String(size)];
      if (typeof stored === "number" && Number.isFinite(stored)) {
        return Math.max(0, stored);
      }
      return defaultBranchQty(branchId, product.slug, size);
    },
    [value.branchLevels],
  );

  const qtyOf = useCallback(
    (product: Product, size: number) => {
      if (!product.sizes.includes(size)) return 0;
      if (product.soldOutSizes?.includes(size)) return 0;
      return BRANCH_IDS.reduce(
        (sum, bid) => sum + qtyOfBranch(product, size, bid),
        0,
      );
    },
    [qtyOfBranch],
  );

  const totalOfBranch = useCallback(
    (product: Product, branchId: string) =>
      product.sizes.reduce(
        (sum, s) => sum + qtyOfBranch(product, s, branchId),
        0,
      ),
    [qtyOfBranch],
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
      const branchPatch: Record<
        string,
        Record<string, Record<string, number>>
      > = {};
      const totalPatch: Record<string, Record<string, number>> = {};
      const logged: StockMovement[] = [];
      const now = new Date().toISOString();

      const readBranch = (product: Product, size: number, branchId: string) => {
        const key = String(size);
        const patched = branchPatch[branchId]?.[product.slug]?.[key];
        if (patched !== undefined) return patched;
        if (!product.sizes.includes(size)) return 0;
        if (product.soldOutSizes?.includes(size)) return 0;
        return qtyOfBranch(product, size, branchId);
      };

      const writeBranch = (
        slug: string,
        size: number,
        branchId: string,
        nextVal: number,
      ) => {
        const key = String(size);
        branchPatch[branchId] ??= {};
        branchPatch[branchId][slug] ??= {};
        branchPatch[branchId][slug][key] = Math.max(0, Math.round(nextVal));
      };

      for (const change of changes) {
        let product = working.get(change.product.slug) ?? change.product;
        const size = change.size;
        const known = product.sizes.includes(size);
        const targetBranch = change.branchId;

        if (targetBranch) {
          // Branch-scoped update (POS sale, sale void, branch restock/adjust).
          const currentBranch = readBranch(product, size, targetBranch);
          const nextBranch = Math.max(
            0,
            Math.round(change.qty ?? currentBranch + (change.delta ?? 0)),
          );
          writeBranch(product.slug, size, targetBranch, nextBranch);

          // If this size was newly added or previously sold out across all branches,
          // ensure other branches explicitly stay at 0 rather than falling back to defaults.
          if (!known || product.soldOutSizes?.includes(size)) {
            for (const bid of BRANCH_IDS) {
              if (
                bid !== targetBranch &&
                branchPatch[bid]?.[product.slug]?.[String(size)] === undefined
              ) {
                writeBranch(product.slug, size, bid, 0);
              }
            }
          }

          if (nextBranch !== currentBranch) {
            logged.unshift({
              id: newId("mov"),
              slug: product.slug,
              size,
              branchId: targetBranch,
              delta: nextBranch - currentBranch,
              reason: change.reason,
              note: change.note ?? "",
              createdAt: now,
            });
          }
        } else {
          // All-branches update (orders, returns, or all-branch adjust).
          const currentByBranch = BRANCH_IDS.map((bid) => ({
            bid,
            qty: readBranch(product, size, bid),
          }));
          const currentTotal = currentByBranch.reduce(
            (sum, entry) => sum + entry.qty,
            0,
          );
          const nextTotal = Math.max(
            0,
            Math.round(change.qty ?? currentTotal + (change.delta ?? 0)),
          );
          const diff = nextTotal - currentTotal;

          if (diff > 0) {
            // Put added stock in the primary branch; keep other branches explicit if size is new/sold-out.
            writeBranch(
              product.slug,
              size,
              DEFAULT_BRANCH_ID,
              currentByBranch[0].qty + diff,
            );
            if (!known || product.soldOutSizes?.includes(size)) {
              for (const entry of currentByBranch.slice(1)) {
                writeBranch(product.slug, size, entry.bid, entry.qty);
              }
            }
          } else if (diff < 0) {
            // Deduct across branches starting from those with stock.
            let remaining = -diff;
            for (const entry of currentByBranch) {
              if (remaining <= 0) break;
              const take = Math.min(entry.qty, remaining);
              writeBranch(product.slug, size, entry.bid, entry.qty - take);
              remaining -= take;
            }
          }

          if (nextTotal !== currentTotal) {
            logged.unshift({
              id: newId("mov"),
              slug: product.slug,
              size,
              branchId: DEFAULT_BRANCH_ID,
              delta: nextTotal - currentTotal,
              reason: change.reason,
              note: change.note ?? "",
              createdAt: now,
            });
          }
        }

        // Recompute total across all branches and sync product sizes & soldOutSizes.
        const sizes = known
          ? product.sizes
          : [...product.sizes, size].sort((a, b) => a - b);
        const totalAfter = BRANCH_IDS.reduce(
          (sum, bid) => sum + readBranch(product, size, bid),
          0,
        );
        const soldOut = new Set(product.soldOutSizes ?? []);
        if (totalAfter === 0) soldOut.add(size);
        else soldOut.delete(size);
        const soldOutSizes = sizes.filter((s) => soldOut.has(s));
        product = {
          ...product,
          sizes,
          soldOutSizes,
          stock: sizes.length - soldOutSizes.length,
        };
        working.set(product.slug, product);
        (totalPatch[product.slug] ??= {})[String(size)] = totalAfter;
      }

      for (const product of working.values()) {
        updateProduct(product.slug, {
          sizes: product.sizes,
          soldOutSizes: product.soldOutSizes,
          stock: product.stock,
        });
      }

      stockStore.update((prev) => {
        const mergedLevels = { ...prev.levels };
        for (const [slug, bySize] of Object.entries(totalPatch)) {
          mergedLevels[slug] = { ...mergedLevels[slug], ...bySize };
        }

        const mergedBranchLevels = { ...prev.branchLevels };
        for (const [bid, bySlug] of Object.entries(branchPatch)) {
          const prevBranch = { ...(mergedBranchLevels[bid] ?? {}) };
          for (const [slug, bySize] of Object.entries(bySlug)) {
            prevBranch[slug] = { ...(prevBranch[slug] ?? {}), ...bySize };
          }
          mergedBranchLevels[bid] = prevBranch;
        }

        return {
          levels: mergedLevels,
          branchLevels: mergedBranchLevels,
          movements: [...logged, ...prev.movements].slice(0, 400),
        };
      });
    },
    [qtyOfBranch, updateProduct],
  );

  /** Sets the count for one size (optionally for a single branch) and logs the change. */
  const setQty = useCallback(
    (
      product: Product,
      size: number,
      qty: number,
      reason: StockReason,
      note = "",
      branchId?: string,
    ) => applyStock([{ product, size, branchId, qty, reason, note }]),
    [applyStock],
  );

  /** Drops a size from the product entirely across all branches. */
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

        const nextBranches = { ...prev.branchLevels };
        for (const bid of Object.keys(nextBranches)) {
          if (nextBranches[bid]?.[product.slug]) {
            const branchBySize = { ...nextBranches[bid][product.slug] };
            delete branchBySize[String(size)];
            nextBranches[bid] = {
              ...nextBranches[bid],
              [product.slug]: branchBySize,
            };
          }
        }

        return {
          ...prev,
          levels: { ...prev.levels, [product.slug]: bySize },
          branchLevels: nextBranches,
        };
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
    qtyOfBranch,
    totalOf,
    totalOfBranch,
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
  stockStore.update(() => ({ levels: {}, branchLevels: {}, movements: [] }));
}
