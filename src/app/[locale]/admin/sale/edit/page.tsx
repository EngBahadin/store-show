"use client";

import { useSearchParams } from "next/navigation";

import { NotFoundCard } from "@/components/admin/not-found-card";
import { SaleEditForm, useSaleHistoryHref } from "@/components/admin/sale-edit-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useSales, useSession, useStock } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function EditSalePage() {
  const id = useSearchParams().get("id") ?? "";
  const { a } = useAdminI18n();
  const historyHref = useSaleHistoryHref();
  const { can } = useSession();
  const sales = useSales();
  const customers = useCustomers();
  const stock = useStock();
  const { hydrated } = useSeller();

  if (!can("sale", "edit")) return <NoAccess />;
  if (!sales.hydrated || !customers.hydrated || !stock.hydrated || !hydrated) return <LoadingRows />;

  const sale = sales.items.find((s) => s.id === id);
  if (!sale) {
    return (
      <NotFoundCard
        title={a.sale.notFound}
        description={a.sale.notFoundHint}
        backHref={historyHref}
        backLabel={a.sale.backToHistory}
      />
    );
  }

  // Keyed so opening another sale resets the form.
  return <SaleEditForm key={sale.id} sale={sale} />;
}
