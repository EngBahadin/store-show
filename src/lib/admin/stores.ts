"use client";

import { useCallback } from "react";

import type { Product, ProductColor } from "@/data/products";
import { colorsOf, placeholderColorSplit } from "@/lib/colors";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";
import { updateCatalogueProduct, useSeller } from "@/lib/store/seller-store";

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

/** "transfer" is no longer a payment method; records saved with it count as bank. */
function transferToBank<T extends Pick<Order, "paymentMethod">>(item: T): T {
  return (item.paymentMethod as string | undefined) === "transfer"
    ? { ...item, paymentMethod: "bank" }
    : item;
}

export const useOrders = createCollection<Order>(
  "raven.admin.orders",
  seedOrders,
  { migrate: transferToBank },
);
export const useSales = createCollection<Sale>("raven.admin.sales", seedSales, {
  migrate: transferToBank,
});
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
  /** slug -> size -> pairs on hand. For products stocked in colors, the sum of its colors. */
  levels: Record<string, Record<string, number>>;
  /** slug -> size -> color id -> pairs on hand, for products stocked in colors. */
  colorLevels: Record<string, Record<string, Record<string, number>>>;
  movements: StockMovement[];
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);

const stockStore = createPersistedStore<StockState>({
  key: "raven.admin.stock",
  version: 1,
  initial: { levels: {}, colorLevels: {}, movements: [] },
  parse: (payload) =>
    isRecord(payload.levels) && Array.isArray(payload.movements)
      ? {
          levels: payload.levels as StockState["levels"],
          // Saves from before colors existed have no color counts.
          colorLevels: isRecord(payload.colorLevels)
            ? (payload.colorLevels as StockState["colorLevels"])
            : {},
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
  /**
   * Color id, for products stocked in colors. Without one (or with a color
   * the product doesn't have) the change is spread over the size's colors.
   */
  color?: string;
  qty?: number;
  delta?: number;
  reason: StockReason;
  note?: string;
};

/**
 * Pairs on hand of one size, or of one size in one color. A product stocked in
 * colors counts every color separately, and a size's total is their sum; a
 * color it doesn't have reads as 0. For a product without colors the color is
 * ignored.
 */
function readQty(
  state: StockState,
  product: Product,
  size: number,
  color?: string,
): number {
  if (!product.sizes.includes(size)) return 0;
  if (product.soldOutSizes?.includes(size)) return 0;

  const colors = colorsOf(product);
  if (colors.length > 0) {
    const bySize = state.colorLevels[product.slug]?.[String(size)];
    // A size whose colors were never counted splits its pairs between them with
    // placeholder numbers; the first real count writes the whole row.
    const split = bySize
      ? null
      : placeholderColorSplit(product.slug, size, sizeTotal(state, product, size), colors);
    const cell = (id: string) => {
      if (split) return split[id] ?? 0;
      const stored = bySize?.[id];
      return isCount(stored) ? Math.max(0, stored) : 0;
    };
    if (color !== undefined) {
      return colors.some((c) => c.id === color) ? cell(color) : 0;
    }
    return colors.reduce((sum, c) => sum + cell(c.id), 0);
  }

  return sizeTotal(state, product, size);
}

/** Pairs of a size counted as one number: the stored count, the catalogue's, or a placeholder. */
function sizeTotal(state: StockState, product: Product, size: number) {
  const stored = state.levels[product.slug]?.[String(size)];
  if (isCount(stored)) return Math.max(0, stored);
  const catalogQty = product.sizeStock?.[size];
  if (isCount(catalogQty)) return Math.max(0, catalogQty);
  return defaultQty(product.slug, size);
}

/**
 * Moves a size's total by `diff` when no color was named: pairs taken leave
 * the colors in order until enough are gone, pairs added go to the first
 * color.
 */
function spreadOverColors(
  row: Record<string, number>,
  ids: string[],
  diff: number,
): Record<string, number> {
  const next = { ...row };
  if (diff > 0 && ids.length > 0) next[ids[0]] = (next[ids[0]] ?? 0) + diff;
  let owed = -diff;
  for (const id of ids) {
    if (owed <= 0) break;
    const take = Math.min(next[id] ?? 0, owed);
    next[id] = (next[id] ?? 0) - take;
    owed -= take;
  }
  return next;
}

/**
 * Applies several stock changes in one go (adding any new size to its
 * product) and logs them. Works against running values so multiple lines for
 * the same product, size and color don't overwrite each other. Usable outside
 * React — the storefront checkout deducts the pairs it sells through it.
 */
export function applyStockChanges(
  changes: StockChange[],
  updateProduct: (slug: string, updates: Partial<Product>) => void = updateCatalogueProduct,
  /** Signs the logged movements; left out by the storefront, where a customer made the change. */
  staffName?: string,
) {
  if (changes.length === 0) return;

  // The store itself, not a render's copy, so back-to-back calls build on each other.
  const state = stockStore.peek();
  /** Size lists already updated by an earlier change in this batch. */
  const working = new Map<
    string,
    Pick<Product, "sizes" | "soldOutSizes" | "stock">
  >();
  const patch: Record<string, Record<string, number>> = {};
  const colorPatch: Record<
    string,
    Record<string, Record<string, number>>
  > = {};
  const logged: StockMovement[] = [];
  const now = new Date().toISOString();

  for (const change of changes) {
    // Sizes carry over from earlier changes; everything else (the colors) comes with this one.
    const synced = working.get(change.product.slug);
    const product: Product = synced
      ? { ...change.product, ...synced }
      : change.product;
    const { slug } = product;
    const size = change.size;
    const key = String(size);
    const known = product.sizes.includes(size);
    const colors = colorsOf(product);

    const log = (before: number, after: number, color?: ProductColor) => {
      const delta = after - before;
      if (delta === 0) return;
      logged.unshift({
        id: newId("mov"),
        slug,
        size,
        ...(color ? { color } : {}),
        delta,
        before,
        after,
        reason: change.reason,
        note: change.note ?? "",
        createdAt: now,
        ...(staffName ? { staffName } : {}),
      });
    };

    let total: number;
    if (colors.length > 0) {
      const ids = colors.map((c) => c.id);
      const current: Record<string, number> = {};
      for (const id of ids) {
        current[id] =
          colorPatch[slug]?.[key]?.[id] ??
          readQty(state, product, size, id);
      }
      const named =
        change.color && ids.includes(change.color) ? change.color : null;
      let next: Record<string, number>;
      if (named) {
        const amount = Math.max(
          0,
          Math.round(change.qty ?? current[named] + (change.delta ?? 0)),
        );
        next = { ...current, [named]: amount };
      } else {
        const was = ids.reduce((sum, id) => sum + current[id], 0);
        const goal = Math.max(
          0,
          Math.round(change.qty ?? was + (change.delta ?? 0)),
        );
        next = spreadOverColors(current, ids, goal - was);
      }
      // The whole row is written, so a size that was only flagged sold out
      // can't bring its old counts back once it has stock again.
      const row = ((colorPatch[slug] ??= {})[key] ??= {});
      Object.assign(row, next);
      for (const c of colors) log(current[c.id], next[c.id], c);
      total = ids.reduce((sum, id) => sum + next[id], 0);
      (patch[slug] ??= {})[key] = total;
    } else {
      const current = patch[slug]?.[key] ?? readQty(state, product, size);
      total = Math.max(
        0,
        Math.round(change.qty ?? current + (change.delta ?? 0)),
      );
      (patch[slug] ??= {})[key] = total;
      log(current, total);
    }

    // Sync product sizes & soldOutSizes.
    const sizes = known
      ? product.sizes
      : [...product.sizes, size].sort((a, b) => a - b);
    const soldOut = new Set(product.soldOutSizes ?? []);
    if (total === 0) soldOut.add(size);
    else soldOut.delete(size);
    const soldOutSizes = sizes.filter((s) => soldOut.has(s));
    working.set(slug, {
      sizes,
      soldOutSizes,
      stock: sizes.length - soldOutSizes.length,
    });
  }

  for (const [slug, synced] of working) updateProduct(slug, synced);

  stockStore.update((prev) => {
    const levels = { ...prev.levels };
    for (const [slug, bySize] of Object.entries(patch)) {
      levels[slug] = { ...levels[slug], ...bySize };
    }
    const colorLevels = { ...prev.colorLevels };
    for (const [slug, bySize] of Object.entries(colorPatch)) {
      const merged = { ...colorLevels[slug] };
      for (const [size, byColor] of Object.entries(bySize)) {
        merged[size] = { ...merged[size], ...byColor };
      }
      colorLevels[slug] = merged;
    }
    return {
      levels,
      colorLevels,
      // Kept long enough that a product's Log tab still shows its older stock changes.
      movements: [...logged, ...prev.movements].slice(0, 3000),
    };
  });
}

/**
 * Pairs on hand right now, read from the stored counts rather than a render's
 * copy: what checkout validates an order against.
 */
export function stockQty(product: Product, size: number, color?: string): number {
  return readQty(stockStore.peek(), product, size, color);
}

/**
 * Pair counts per size (and per color, for products stocked in colors), kept
 * in step with the catalogue. A size is marked sold out on the storefront when
 * it reaches 0, and becomes available again as soon as it has stock.
 */
export function useStock() {
  const { value, hydrated } = usePersistedStore(stockStore);
  const { updateProduct } = useSeller();

  /** Pairs of a size; pass a color id to count only that color. */
  const qtyOf = useCallback(
    (product: Product, size: number, color?: string) =>
      readQty(value, product, size, color),
    [value],
  );

  /** Pairs across every size; pass a color id to count only that color. */
  const totalOf = useCallback(
    (product: Product, color?: string) =>
      product.sizes.reduce((sum, s) => sum + qtyOf(product, s, color), 0),
    [qtyOf],
  );

  /** Applies several stock changes in one go; see applyStockChanges. */
  const applyStock = useCallback(
    (changes: StockChange[]) =>
      applyStockChanges(changes, updateProduct, actingStaff()?.name),
    [updateProduct],
  );

  /** Sets the count for one size (or one size in one color) and logs the change. */
  const setQty = useCallback(
    (
      product: Product,
      size: number,
      qty: number,
      reason: StockReason,
      note = "",
      color?: string,
    ) => applyStock([{ product, size, color, qty, reason, note }]),
    [applyStock],
  );

  /** Drops a size from the product entirely, with every color of it. */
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
        const byColor = { ...prev.colorLevels[product.slug] };
        delete byColor[String(size)];
        return {
          ...prev,
          levels: { ...prev.levels, [product.slug]: bySize },
          colorLevels: { ...prev.colorLevels, [product.slug]: byColor },
        };
      });
    },
    [updateProduct],
  );

  /**
   * Starts stocking a product in more colors and returns the updated product.
   * When it had no colors yet, the first one takes over every pair already
   * counted (the pairs are only relabelled, so nothing is logged); a color
   * added after that starts at zero.
   */
  const addColors = useCallback(
    (product: Product, added: ProductColor[]): Product => {
      const before = colorsOf(product);
      const known = new Set(before.map((c) => c.id));
      const fresh = added.filter((c) => !known.has(c.id));
      if (fresh.length === 0) return product;
      const colors = [...before, ...fresh];

      if (before.length === 0) {
        const state = stockStore.peek();
        const first = colors[0].id;
        const bySize: Record<string, Record<string, number>> = {};
        for (const size of product.sizes) {
          bySize[String(size)] = { [first]: readQty(state, product, size) };
        }
        stockStore.update((prev) => ({
          ...prev,
          colorLevels: { ...prev.colorLevels, [product.slug]: bySize },
        }));
      }
      updateProduct(product.slug, { colors });
      return { ...product, colors };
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
    addColors,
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
/** The staff member using the panel right now, read outside React. */
function actingStaff() {
  const staffId = sessionStore.getSnapshot().value.staffId;
  return useStaff.getItems().find((s) => s.id === staffId) ?? useStaff.getItems()[0];
}

/** Name of the staff member using the panel, to sign changes made outside React. */
export function actingStaffName(): string | undefined {
  return actingStaff()?.name;
}

export function logActivity(
  entry: Omit<ActivityEntry, "id" | "createdAt" | "staffId" | "staffName">,
) {
  const staffId = sessionStore.getSnapshot().value.staffId;
  const member = actingStaff();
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

  return { me, role, can, staff, roles };
}

/** Forgets every stock count and movement, falling back to the defaults. */
export function resetStock() {
  stockStore.update(() => ({ levels: {}, colorLevels: {}, movements: [] }));
}
