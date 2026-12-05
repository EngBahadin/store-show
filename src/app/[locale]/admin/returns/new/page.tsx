"use client";

import { useSearchParams } from "next/navigation";

import { ReturnForm } from "@/components/admin/return-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useCustomers, useOrders, useReturns, useSession } from "@/lib/admin/stores";

export default function NewReturnPage() {
  // Set when opened from an order's page.
  const orderId = useSearchParams().get("order") ?? undefined;
  const { can } = useSession();
  const returns = useReturns();
  const orders = useOrders();
  const customers = useCustomers();

  if (!can("returns", "create")) return <NoAccess />;
  if (!returns.hydrated || !orders.hydrated || !customers.hydrated) return <LoadingRows />;

  return <ReturnForm initialOrderId={orderId} />;
}
