"use client";

import { useSearchParams } from "next/navigation";

import { NotFoundCard } from "@/components/admin/not-found-card";
import { ReturnForm } from "@/components/admin/return-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useReturns, useSales, useSession } from "@/lib/admin/stores";

export default function EditReturnPage() {
  const id = useSearchParams().get("id") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const returns = useReturns();
  const orders = useOrders();
  const customers = useCustomers();
  const sales = useSales();

  if (!can("returns", "edit")) return <NoAccess />;
  if (!returns.hydrated || !orders.hydrated || !customers.hydrated || !sales.hydrated) return <LoadingRows />;

  const request = returns.items.find((r) => r.id === id);
  if (!request) {
    return (
      <NotFoundCard
        title={a.returns.notFound}
        description={a.returns.notFoundHint}
        backHref={href("/admin/returns/")}
        backLabel={a.returns.backToReturns}
      />
    );
  }

  return <ReturnForm key={request.id} request={request} />;
}
