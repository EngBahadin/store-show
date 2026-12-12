"use client";

import { useSearchParams } from "next/navigation";

import { DiscountDetailView } from "@/components/admin/discount-detail-view";
import { NotFoundCard } from "@/components/admin/not-found-card";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSession, useStock } from "@/lib/admin/stores";
import { useDiscounts } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";

export default function ViewDiscountPage() {
  const id = useSearchParams().get("id") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { items, hydrated } = useDiscounts();
  const { hydrated: productsHydrated } = useSeller();
  const stock = useStock();

  if (!can("discounts")) return <NoAccess />;
  if (!hydrated || !productsHydrated || !stock.hydrated) return <LoadingRows />;

  const discount = items.find((d) => d.id === id);
  if (!discount) {
    return (
      <NotFoundCard
        title={a.discounts.notFound}
        description={a.discounts.notFoundHint}
        backHref={href("/admin/discounts/")}
        backLabel={a.discounts.backToDiscounts}
      />
    );
  }

  return <DiscountDetailView key={discount.id} discount={discount} />;
}
