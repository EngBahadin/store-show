"use client";

import { DiscountForm } from "@/components/admin/discount-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useSession, useStock } from "@/lib/admin/stores";
import { useDiscounts } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";

export default function NewDiscountPage() {
  const { can } = useSession();
  const { hydrated } = useDiscounts();
  const { hydrated: productsHydrated } = useSeller();
  const stock = useStock();

  if (!can("discounts", "create")) return <NoAccess />;
  if (!hydrated || !productsHydrated || !stock.hydrated) return <LoadingRows />;

  return <DiscountForm />;
}
