"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/commerce/empty-state";
import { FreeDeliveryProgress } from "@/components/commerce/free-delivery-progress";
import { OrderTotals } from "@/components/commerce/order-totals";
import { ProductThumbnail } from "@/components/commerce/product-thumbnail";
import { QuantityStepper } from "@/components/commerce/quantity-stepper";
import { HEADING, LABEL, PAGE, PRIMARY, SECONDARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import { useStock } from "@/lib/admin/stores";
import { useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { colorName, colorsOf } from "@/lib/colors";
import { lineKey, useCart } from "@/lib/store/cart";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { productPath } from "@/lib/store/variants";

export default function CartPage() {
  const { href, locale, t, price, size } = useI18n();
  const { user, hydrated: authHydrated } = useAuth();
  const {
    items,
    setQty,
    remove,
    clear,
    count,
    priceOf,
    productOf,
    subtotal,
    deliveryFee,
    total,
    hydrated,
  } = useCart();
  const { products: liveProducts } = useSeller();
  const { qtyOf } = useStock();

  const { settings } = useStoreSettings();

  if (!hydrated || !authHydrated) {
    return <div className={PAGE}><EmptyState type="loading" /></div>;
  }

  if (!user || !items.length) {
    return (
      <div className={PAGE}>
        <EmptyState as="h1" title={t(user ? "cart.empty" : "cart.title")} subtitle={t(user ? "cart.emptyLead" : "cart.signInLead")}>
          <Link
            href={user ? href("/shop") : `${href("/login")}?next=${encodeURIComponent(href("/cart/"))}`}
            className={`${PRIMARY} sm:max-w-xs`}
          >
            {t(user ? "cart.emptyCta" : "account.signIn")}
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 text-foreground">
      <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-foreground" />
          <span>{t("cart.title")}</span>
          {count > 0 && (
            <span className="text-xs bg-secondary text-muted-foreground px-2.5 py-0.5 rounded-lg font-bold">
              {count === 1
                ? t("cart.itemCount", { count })
                : t("cart.itemCountPlural", { count })}
            </span>
          )}
        </h1>
        {items.length > 0 && (
          <button
            onClick={clear}
            className="text-xs text-destructive hover:text-destructive/80 transition-colors cursor-pointer"
          >
            {t("cart.clear")}
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-center py-20 space-y-4 bg-card border border-border rounded-lg p-8 max-w-lg mx-auto shadow-xs">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto">
            <ShoppingBag className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-bold text-foreground">{t("cart.empty")}</h2>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">
            {t("cart.emptyLead")}
          </p>
          <button type="button" onClick={clear} className={`${TEXT_LINK} cursor-pointer`}>
            {t("cart.clear")} <ArrowRight className="size-3.5 rtl:rotate-180" />
          </button>
        </div>
      </header>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
        <ul>
          {items.map((item) => {
            const p = productOf(item.slug);
            if (!p) return null;
            const maxQty = qtyOf(p, item.size, item.color);
            const unit = priceOf(item.slug, item.size);
            const color = colorsOf(p).find((c) => c.id === item.color);
            const link = href(productPath(p, liveProducts, item.color));

            return (
              <li key={lineKey(item)} className="flex items-start gap-4 border-t border-border py-5">
                <Link href={link} className="shrink-0"><ProductThumbnail product={p} color={color} /></Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <Link href={link} className="min-w-0 text-sm font-bold wrap-break-word hover:underline">{p.name}</Link>
                    <div className="ms-auto text-end text-sm font-bold tabular-nums">
                      {unit && unit.price > 0 ? price(unit.price * item.qty) : "—"}
                      {unit?.discount && (
                        <span className="block text-xs text-muted-foreground line-through">{price(unit.base * item.qty)}</span>
                      )}

                      <div className="flex items-center gap-4 mt-3">
                        <div className="flex items-center border border-border rounded-lg bg-secondary">
                          <button
                            onClick={() => setQty(item, item.qty - 1)}
                            aria-label={t("cart.decrease")}
                            className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-bold text-foreground">
                            {item.qty}
                          </span>
                          <button
                            onClick={() => setQty(item, Math.min(maxQty, item.qty + 1))}
                            disabled={item.qty >= maxQty}
                            aria-label={t("cart.increase")}
                            className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          onClick={() => remove(item)}
                          aria-label={t("cart.remove")}
                          className="text-destructive hover:text-destructive/80 p-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("product.size")} {size(item.size)}
                    {color && ` · ${colorName(color, locale)}`}
                  </p>
                  {unit?.discount && <p className={`${LABEL} mt-1 text-destructive`}>{unit.discount.name}</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <QuantityStepper quantity={item.qty} max={maxQty} onChange={(qty) => setQty(item, qty)} />
                    <button type="button" onClick={() => remove(item)} aria-label={t("cart.remove")} className={`${TEXT_LINK} cursor-pointer`}>
                      {t("cart.remove")} <ArrowRight className="size-3.5 rtl:rotate-180" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <aside className="space-y-5 border-t border-border pt-5 lg:sticky lg:top-28">
          <h2 className={LABEL}>{t("checkout.summary")}</h2>
          {settings.freeDeliveryFrom > 0 && <FreeDeliveryProgress subtotal={subtotal} threshold={settings.freeDeliveryFrom} />}
          <OrderTotals subtotal={subtotal} deliveryFee={deliveryFee} total={total} />
          <div className="space-y-2">
            <Link href={href("/checkout")} className={PRIMARY}>{t("checkout.title")}</Link>
            <Link href={href("/shop")} className={`${SECONDARY} w-full`}>{t("cart.continue")}</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
