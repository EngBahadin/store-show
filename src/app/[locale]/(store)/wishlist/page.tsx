"use client";

import Link from "next/link";
import { useMemo } from "react";

import { EmptyState } from "@/components/commerce/empty-state";
import { ProductGrid } from "@/components/commerce/product-grid";
import { HEADING, PAGE, PRIMARY } from "@/components/commerce/storefront-styles";
import { allProducts } from "@/data/products";
import { useI18n } from "@/lib/i18n/provider";
import { useWishlist } from "@/lib/store/wishlist";

export default function WishlistPage() {
  const { href, t } = useI18n();
  const { items, hydrated } = useWishlist();
  const products = allProducts();
  const wishlistProducts = useMemo(() => products.filter((p) => items.includes(p.slug)), [products, items]);
  const count = wishlistProducts.length;

  return (
    <div className={PAGE}>
      {hydrated && count > 0 && (
        <header className="mb-8 space-y-3 sm:mb-12">
          <h1 className={HEADING}>{t("wishlist.title")}</h1>
          <p className="text-sm text-muted-foreground">{t(count === 1 ? "cart.itemCount" : "cart.itemCountPlural", { count })}</p>
        </header>
      )}
      {!hydrated ? <EmptyState type="loading" /> : count === 0 ? (
        <EmptyState title={t("wishlist.empty")} subtitle={t("wishlist.emptyLead")}>
          <Link href={href("/shop")} className={`${PRIMARY} sm:max-w-xs`}>{t("wishlist.emptyCta")}</Link>
        </EmptyState>
      ) : (
        <ProductGrid products={wishlistProducts} />
      )}
    </div>
  );
}
