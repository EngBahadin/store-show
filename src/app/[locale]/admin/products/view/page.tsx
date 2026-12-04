"use client";

import { ArrowLeft, PackageX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ProductDetailView } from "@/components/admin/product-detail-view";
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

  return <ProductDetailView key={product.slug} product={product} />;
}
