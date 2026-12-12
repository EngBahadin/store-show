"use client";

import { useSearchParams } from "next/navigation";

import { DiscountForm } from "@/components/admin/discount-form";
import { NotFoundCard } from "@/components/admin/not-found-card";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSession, useStock } from "@/lib/admin/stores";
import { useDiscounts } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";

export default function EditDiscountPage() {
  const id = useSearchParams().get("id") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { items, hydrated } = useDiscounts();
  const { hydrated: productsHydrated } = useSeller();
  const stock = useStock();

  if (!can("discounts", "edit")) return <NoAccess />;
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

  // Keyed so opening another discount (e.g. a fresh duplicate) starts the form over.
  return <DiscountForm key={discount.id} discount={discount} />;
}
