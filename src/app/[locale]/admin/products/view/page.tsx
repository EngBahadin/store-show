"use client";

import { PackageX } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { BackButton } from "@/components/admin/back-link";
import { ProductDetailView } from "@/components/admin/product-detail-view";
import { LoadingRows, NoAccess } from "@/components/admin/ui";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSession } from "@/lib/admin/stores";
import { useSeller } from "@/lib/store/seller-store";

export default function ViewProductPage() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug") ?? "";
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { products, hydrated } = useSeller();

  if (!can("products")) return <NoAccess />;
  if (!hydrated) return <LoadingRows />;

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
          <BackButton fallback={href("/admin/products/")}>
            {a.products.backToProducts}
          </BackButton>
        </EmptyContent>
      </Empty>
    );
  }

  return <ProductDetailView key={product.slug} product={product} initialColor={searchParams.get("color")} />;
}
