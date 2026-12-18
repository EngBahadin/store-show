"use client";

import { useSearchParams } from "next/navigation";

import { ReturnForm } from "@/components/admin/return-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useCustomers, useOrders, useReturns, useSales, useSession } from "@/lib/admin/stores";

export default function NewReturnPage() {
  // Set when opened from an order's page.
  const params = useSearchParams();
  const orderId = params.get("order") ?? undefined;
  // Set when opened from a sale's page.
  const saleId = params.get("sale") ?? undefined;
  const { can } = useSession();
  const returns = useReturns();
  const orders = useOrders();
  const customers = useCustomers();
  const sales = useSales();

  if (!can("returns", "create")) return <NoAccess />;
  if (!returns.hydrated || !orders.hydrated || !customers.hydrated || !sales.hydrated) return <LoadingRows />;

  return <ReturnForm initialOrderId={orderId} initialSaleId={saleId} />;
}
