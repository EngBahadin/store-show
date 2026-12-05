"use client";

import { ProductForm } from "@/components/admin/product-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useSession, useStock } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function NewProductPage() {
  const { can } = useSession();
  const { hydrated } = useSeller();
  const stock = useStock();

  if (!can("products", "create")) return <NoAccess />;
  if (!hydrated || !stock.hydrated) return <LoadingRows />;

  return <ProductForm />;
}
