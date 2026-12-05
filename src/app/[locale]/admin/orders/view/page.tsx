"use client";

import { useSearchParams } from "next/navigation";

import { NotFoundCard } from "@/components/admin/not-found-card";
import { OrderDetailView } from "@/components/admin/order-detail-view";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useSession } from "@/lib/admin/stores";

export default function ViewOrderPage() {
  const id = useSearchParams().get("id") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const customers = useCustomers();

  if (!can("orders")) return <NoAccess />;
  if (!orders.hydrated || !customers.hydrated) return <LoadingRows />;

  const order = orders.items.find((o) => o.id === id);
  if (!order) {
    return (
      <NotFoundCard
        title={a.orders.notFound}
        description={a.orders.notFoundHint}
        backHref={href("/admin/orders/")}
        backLabel={a.orders.backToOrders}
      />
    );
  }

  return <OrderDetailView order={order} />;
}
