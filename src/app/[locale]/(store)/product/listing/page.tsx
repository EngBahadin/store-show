"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/commerce/empty-state";
import { useI18n } from "@/lib/i18n/provider";
import { useSeller } from "@/lib/store/seller-store";
import { ProductDetailClient } from "../[slug]/product-detail-client";

function SellerListing() {
  const slug = useSearchParams().get("slug");
  const { locale, href, t } = useI18n();
  const { products, hydrated } = useSeller();
  if (!hydrated) return <EmptyState type="loading" />;
  const product = products.find((entry) => entry.slug === slug);
  if (!product) {
    return (
      <EmptyState type="no-results" as="h1" className="mx-auto px-4 py-16">
        <Link className="inline-flex text-sm font-medium underline" href={href("/shop/")}>{t("nav.shop")}</Link>
      </EmptyState>
    );
  }
  return <ProductDetailClient key={product.slug} product={product} locale={locale} />;
}

export default function SellerListingPage() {
  return <Suspense fallback={<EmptyState type="loading" />}><SellerListing /></Suspense>;
}
