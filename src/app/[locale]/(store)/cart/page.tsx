"use client";

import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { isLifestylePhoto, productImage } from "@/data/products";
import { useStock } from "@/lib/admin/stores";
import { useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { colorName, colorsOf, colorSwatch } from "@/lib/colors";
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
  // 0 turns free delivery off, and the progress bar with it.
  const freeFrom = settings.freeDeliveryFrom;
  const progressToFreeDelivery =
    freeFrom > 0 ? Math.min(100, Math.round((subtotal / freeFrom) * 100)) : 0;

  if (!hydrated || !authHydrated) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-xs text-muted-foreground">
        {t("common.loading")}…
      </div>
    );
  }

  // The cart belongs to a signed-in Google account.
  if (!user) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 pb-24">
        <div className="text-center space-y-4 bg-card border border-border rounded-lg p-8 max-w-lg mx-auto shadow-xs">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto">
            <ShoppingBag className="w-8 h-8 text-muted-foreground" />
          </div>
          <h1 className="text-lg font-bold text-foreground">{t("cart.title")}</h1>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">
            {locale === "ku"
              ? "بۆ بینینی سەبەتەکەت بە هەژماری جیمەیڵەکەت بچۆ ژوورەوە."
              : locale === "ar"
                ? "سجّل الدخول بحساب Gmail لعرض سلتك."
                : "Sign in with your Gmail account to see your cart."}
          </p>
          <Link
            href={`${href("/login")}?next=${encodeURIComponent(href("/cart/"))}`}
            className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-lg hover:opacity-90 transition-opacity"
          >
            {locale === "ku" ? "چوونەژوورەوە" : locale === "ar" ? "تسجيل الدخول" : "Sign in"}
          </Link>
        </div>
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
            className="text-xs text-muted-foreground hover:text-[#E01B24] transition-colors cursor-pointer"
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
          <div className="pt-2">
            <Link
              href={href("/shop")}
              className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-lg hover:opacity-90 transition-opacity"
            >
              {t("cart.emptyCta")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Items */}
          <div className="lg:col-span-7">
            <div className="border border-border rounded-lg bg-card divide-y divide-border overflow-hidden shadow-xs">
              {items.map((item) => {
                const p = productOf(item.slug);
                if (!p) return null;
                // Pairs on hand of this line's own size and color.
                const maxQty = qtyOf(p, item.size, item.color);
                const unit = priceOf(item.slug, item.size);
                const color = colorsOf(p).find((c) => c.id === item.color);
                const link = href(productPath(p, liveProducts, item.color) ?? `/product/${p.slug}`);

                return (
                  <div key={lineKey(item)} className="p-4 sm:p-5 flex gap-4 items-start">
                    <Link
                      href={link}
                      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-lg overflow-hidden border border-border/80 bg-white dark:bg-card shrink-0 group"
                    >
                      <Image
                        src={productImage(p)}
                        alt={p.name}
                        fill
                        sizes="96px"
                        className={`${
                          isLifestylePhoto(p) ? "object-cover object-center" : "object-contain p-2"
                        } transition-transform group-hover:scale-105`}
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <Link
                        href={link}
                        className="text-xs sm:text-sm font-bold text-foreground hover:underline truncate block"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[11px] text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>
                          {t("product.size")}:{" "}
                          <span className="text-foreground font-semibold">{size(item.size)}</span>
                        </span>
                        {color && (
                          <span className="inline-flex items-center gap-1">
                            {t("product.color")}:
                            <span
                              aria-hidden="true"
                              className="size-2.5 rounded-full border border-black/20 dark:border-white/30"
                              style={{ background: colorSwatch(color) }}
                            />
                            <span className="text-foreground font-semibold">{colorName(color, locale)}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-extrabold text-foreground mt-1.5">
                        {unit && unit.price > 0 ? price(unit.price * item.qty) : "—"}
                        {unit?.discount && (
                          <span className="ms-1.5 text-[11px] font-medium text-muted-foreground line-through tabular-nums">
                            {price(unit.base * item.qty)}
                          </span>
                        )}
                      </div>
                      {unit?.discount && (
                        <div className="mt-0.5 text-[10px] font-bold text-[#E01B24]">{unit.discount.name}</div>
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
                          className="text-muted-foreground hover:text-[#E01B24] p-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Summary */}
          <div className="lg:col-span-5 space-y-4">
            {freeFrom > 0 && (
            <div className="bg-card border border-border rounded-lg p-4 space-y-2 shadow-xs">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-foreground">
                  {subtotal >= freeFrom
                    ? t("cart.freeDeliveryEarned")
                    : t("cart.freeDeliveryLeft", {
                        amount: price(freeFrom - subtotal),
                      })}
                </span>
                <span className="font-bold text-foreground">{progressToFreeDelivery}%</span>
              </div>
              <div className="h-1.5 w-full bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#E01B24] transition-all duration-500 rounded-full"
                  style={{ width: `${progressToFreeDelivery}%` }}
                />
              </div>
            </div>
            )}

            <div className="border border-border rounded-lg bg-card p-5 space-y-4 shadow-xs">
              <div className="space-y-2.5 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>{t("cart.subtotal")}</span>
                  <span className="text-foreground font-semibold">{price(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("cart.delivery")}</span>
                  <span className="text-foreground font-semibold">
                    {deliveryFee === 0 ? t("cart.deliveryFree") : price(deliveryFee)}
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold text-foreground pt-3 border-t border-border">
                  <span>{t("cart.total")}</span>
                  <span>{price(total)}</span>
                </div>
              </div>

              <Link
                href={href("/checkout")}
                className="w-full h-12 bg-primary text-primary-foreground rounded-lg font-bold text-sm flex items-center justify-center hover:opacity-90 transition-opacity"
              >
                {locale === "ku" ? "پارەدان" : locale === "ar" ? "إتمام الطلب" : "Checkout"}
              </Link>
              <Link
                href={href("/shop")}
                className="w-full h-12 border border-border bg-secondary text-foreground rounded-lg font-semibold text-sm flex items-center justify-center hover:bg-secondary/80 transition-colors"
              >
                {t("cart.continue")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
