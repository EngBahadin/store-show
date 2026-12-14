"use client";

import { useMemo } from "react";

import { useSeller } from "@/lib/store/seller-store";

import { useOrders, useSales } from "./stores";

export type SoldCounts = {
  /** Pairs sold at the register (Admin → Sale), voided sales left out. */
  sales: Map<string, number>;
  /** Pairs on orders, cancelled orders left out. */
  orders: Map<string, number>;
  hydrated: boolean;
};

/**
 * Pairs sold per brand or category, split by where they were sold. Lines are
 * matched to today's catalogue by slug, so a product moved to another brand
 * counts under its new one, and lines of deleted products are not counted.
 */
export function useSoldBy(key: "brand" | "category"): SoldCounts {
  const { products } = useSeller();
  const { items: orders, hydrated: ordersHydrated } = useOrders();
  const { items: sales, hydrated: salesHydrated } = useSales();

  return useMemo(() => {
    const groupOf = new Map(products.map((p) => [p.slug, p[key]]));
    const tally = (map: Map<string, number>, slug: string, qty: number) => {
      const group = groupOf.get(slug);
      if (group !== undefined) map.set(group, (map.get(group) ?? 0) + qty);
    };

    const saleMap = new Map<string, number>();
    for (const s of sales) {
      if (s.status === "voided") continue;
      for (const item of s.items) tally(saleMap, item.slug, item.qty);
    }

    const orderMap = new Map<string, number>();
    for (const o of orders) {
      if (o.status === "cancelled") continue;
      for (const item of o.items) tally(orderMap, item.slug, item.qty);
    }

    return { sales: saleMap, orders: orderMap, hydrated: ordersHydrated && salesHydrated };
  }, [products, orders, sales, key, ordersHydrated, salesHydrated]);
}
