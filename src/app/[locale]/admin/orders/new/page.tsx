"use client";

import { OrderForm } from "@/components/admin/order-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useCustomers, useOrders, useSession, useStock } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function NewOrderPage() {
  const { can } = useSession();
  const orders = useOrders();
  const customers = useCustomers();
  const stock = useStock();
  const { hydrated } = useSeller();

  if (!can("orders", "create")) return <NoAccess />;
  if (!orders.hydrated || !customers.hydrated || !stock.hydrated || !hydrated) return <LoadingRows />;

  return <OrderForm />;
}
