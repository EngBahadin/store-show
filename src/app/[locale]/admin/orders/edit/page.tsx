"use client";

import { useSearchParams } from "next/navigation";

import { NotFoundCard } from "@/components/admin/not-found-card";
import { OrderForm } from "@/components/admin/order-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useSession, useStock } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function EditOrderPage() {
  const id = useSearchParams().get("id") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const customers = useCustomers();
  const stock = useStock();
  const { hydrated } = useSeller();

  if (!can("orders", "edit")) return <NoAccess />;
  if (!orders.hydrated || !customers.hydrated || !stock.hydrated || !hydrated) return <LoadingRows />;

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

  // Keyed so opening another order resets the form.
  return <OrderForm key={order.id} order={order} />;
}
