"use client";

import { ProductForm } from "@/components/admin/product-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { useSession } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function NewProductPage() {
  const { can } = useSession();
  const { hydrated } = useSeller();

  if (!can("products", "create")) return <NoAccess />;
  if (!hydrated) return <LoadingRows />;

  return <ProductForm />;
}
