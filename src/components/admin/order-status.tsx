"use client";

import type { ReactElement } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminI18n } from "@/lib/admin/i18n";
import { getProduct } from "@/data/products";
import { actingStaffName, applyStockChanges, logActivity, useOrders } from "@/lib/admin/stores";
import { getCatalogue } from "@/lib/store/seller-store";
import type { Order, OrderStatus } from "@/lib/admin/types";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
];

/**
 * Moves an order to a new status and records who did it. Cancelling puts the
 * order's pairs back on the shelf, and un-cancelling takes them again, the
 * same way a customer's own cancel on the website does.
 */
export function setOrderStatus(order: Order, status: OrderStatus) {
  if (order.status === status) return;
  useOrders.update(order.id, { status });
  const cancelling = status === "cancelled";
  if (cancelling !== (order.status === "cancelled")) {
    const catalogue = getCatalogue();
    applyStockChanges(
      order.items.flatMap((item) => {
        const product = catalogue.find((p) => p.slug === item.slug) ?? getProduct(item.slug);
        if (!product || !product.sizes.includes(item.size)) return [];
        return [
          {
            product,
            size: item.size,
            color: item.color?.id,
            delta: cancelling ? item.qty : -item.qty,
            reason: cancelling ? ("restock" as const) : ("sale" as const),
            note: `#${order.number}`,
          },
        ];
      }),
      undefined,
      actingStaffName(),
    );
  }
  logActivity({
    module: "orders",
    action: "status",
    target: `#${order.number}`,
    targetId: order.id,
    from: order.status,
    to: status,
  });
}

/** Deletes orders and records each one in the activity log. */
export function deleteOrders(orders: Order[]) {
  for (const order of orders) {
    logActivity({ module: "orders", action: "delete", target: `#${order.number}`, targetId: order.id });
  }
  useOrders.removeMany(orders.map((o) => o.id));
}

/** Status picker as a menu; with no `value` it acts as a bulk "set status to…" action. */
export function OrderStatusMenu({
  value,
  onChange,
  trigger,
  align = "start",
}: {
  value?: OrderStatus;
  onChange: (status: OrderStatus) => void;
  trigger: ReactElement;
  align?: "start" | "end";
}) {
  const { a } = useAdminI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align={align} className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{a.common.status}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={value ?? null}
            onValueChange={(next) => onChange(next as OrderStatus)}
          >
            {ORDER_STATUSES.map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {a.orders.statuses[s]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
