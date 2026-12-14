"use client";

import { ArrowLeft, PackageX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ProductForm } from "@/components/admin/product-form";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSession, useStock } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function EditProductPage() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { products, hydrated } = useSeller();
  // The form seeds its per-size pair counts once, so wait for the stored counts.
  const stock = useStock();

  if (!can("products", "edit")) return <NoAccess />;
  if (!hydrated || !stock.hydrated) return <LoadingRows />;

  const product = products.find((p) => p.slug === slug);

  if (!product) {
    return (
      <Empty className="border py-16">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PackageX />
          </EmptyMedia>
          <EmptyTitle>{a.products.notFound}</EmptyTitle>
          <EmptyDescription>{a.products.notFoundHint}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href={href("/admin/products/")} />}
          >
            <ArrowLeft data-icon="inline-start" className="rtl:rotate-180" />
            {a.products.backToProducts}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return <ProductForm
      key={product.slug}
      productToEdit={product}
      initialColor={searchParams.get("color")}
    />;
}
