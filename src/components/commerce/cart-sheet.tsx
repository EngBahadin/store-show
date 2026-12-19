"use client";

import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { isLifestylePhoto, productImage } from "@/data/products";
import { useStock } from "@/lib/admin/stores";
import { formatPrice, formatSize } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { colorName, colorsOf, colorSwatch } from "@/lib/colors";
import { lineKey, useCart } from "@/lib/store/cart";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { productPath } from "@/lib/store/variants";

export function CartSheet() {
  const { href, locale, t } = useI18n();
  const {
    items,
    isOpen,
    setIsOpen,
    setQty,
    remove,
    clear,
    priceOf,
    productOf,
    subtotal,
    deliveryFee,
    total,
  } = useCart();

  const { products: liveProducts } = useSeller();
  const { qtyOf } = useStock();

  const currency = locale === "en" ? "IQD" : "د.ع";
  const { settings } = useStoreSettings();
  // 0 turns free delivery off, and the progress bar with it.
  const freeFrom = settings.freeDeliveryFrom;
  const progressToFreeDelivery =
    freeFrom > 0 ? Math.min(100, Math.round((subtotal / freeFrom) * 100)) : 0;

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent
        side={locale === "en" ? "right" : "left"}
        showCloseButton={false}
        className="w-full sm:w-[440px] sm:max-w-md bg-card border-none sm:border-s sm:border-border text-card-foreground p-0 flex flex-col h-full shadow-2xl transition-all"
      >
        {/* Header */}
        <SheetHeader className="px-5 py-4 border-b border-border flex flex-row items-center justify-between">
          <SheetTitle className="text-base font-bold text-foreground flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-foreground" />
            <span>{t("cart.title") || "سەبەتەی کڕین"}</span>
            {items.length > 0 && (
              <span className="text-xs bg-secondary text-muted-foreground px-2 py-0.5 rounded-lg font-semibold">
                {items.reduce((sum, i) => sum + i.qty, 0)}
              </span>
            )}
          </SheetTitle>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                onClick={clear}
                className="text-xs text-destructive hover:text-destructive/80 transition-colors font-medium px-2 py-1 rounded hover:bg-secondary cursor-pointer"
              >
                {t("cart.clear") || "بەتاڵکردن"}
              </button>
            )}
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close cart"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </SheetHeader>

        {/* Free delivery bar */}
        {subtotal > 0 && freeFrom > 0 && (
          <div className="bg-secondary/70 px-5 py-3 border-b border-border">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-foreground/90 font-medium">
                {subtotal >= freeFrom
                  ? locale === "ku"
                    ? "پیرۆزە! گەیاندنی بەخۆڕاییت بەدەستهێنا"
                    : locale === "ar"
                      ? "مبروك! حصلت على توصيل مجاني"
                      : "You qualified for free delivery!"
                  : locale === "ku"
                    ? `${formatPrice(freeFrom - subtotal, currency)} ماوە بۆ گەیاندنی بەخۆڕایی`
                    : locale === "ar"
                      ? `تبقى ${formatPrice(freeFrom - subtotal, currency)} للشحن المجاني`
                      : `Add ${formatPrice(freeFrom - subtotal, currency)} more for free delivery`}
              </span>
              <span className="font-bold text-foreground">{progressToFreeDelivery}%</span>
            </div>
            <div className="h-1.5 w-full bg-border rounded-full overflow-hidden">
              <div
                className="h-full bg-[#E01B24] transition-all duration-500 rounded-full"
                style={{ width: `${progressToFreeDelivery}%` }}
              />
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-border px-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-3">
              <div className="w-16 h-16 rounded-full bg-secondary border border-border flex items-center justify-center">
                <ShoppingBag className="w-7 h-7 text-muted-foreground" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                {t("cart.empty") || "سەبەتەکەت بەتاڵە"}
              </p>
              <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                {t("cart.emptyLead") ||
                  "سەیری پێڵاوەکانمان بکە و دانەیەک هەڵبژێرە."}
              </p>
              <button
                onClick={() => setIsOpen(false)}
                className="mt-2 bg-primary text-primary-foreground font-bold text-xs px-5 py-2.5 rounded-lg hover:opacity-90 transition-opacity"
              >
                {t("cart.continue") || "گەڕان لە فرۆشگا"}
              </button>
            </div>
          ) : (
            items.map((item) => {
              const p = productOf(item.slug);
              if (!p) return null;
              // Pairs on hand of this line's own size and color.
              const maxQty = qtyOf(p, item.size, item.color);
              const unit = priceOf(item.slug, item.size);
              const itemTotal = (unit?.price ?? p.price) * item.qty;
              const color = colorsOf(p).find((c) => c.id === item.color);
              const link = href(productPath(p, liveProducts, item.color) ?? `/product/${p.slug}`);

              return (
                <div
                  key={lineKey(item)}
                  className="py-4 flex gap-3.5 items-start"
                >
                  <Link
                    href={link}
                    onClick={() => setIsOpen(false)}
                    className="relative w-16 h-16 rounded-lg overflow-hidden border border-border/80 bg-white dark:bg-card shrink-0 shadow-xs"
                  >
                    <Image
                      src={productImage(p)}
                      alt={p.name}
                      fill
                      sizes="64px"
                      className={
                        isLifestylePhoto(p)
                          ? "object-cover object-center"
                          : "object-contain p-1.5"
                      }
                    />
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={link}
                      onClick={() => setIsOpen(false)}
                      className="text-xs font-bold text-foreground hover:underline truncate block"
                    >
                      {p.name}
                    </Link>

                    <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span>
                        {t("product.size")}:{" "}
                        <span className="text-foreground font-semibold">
                          {formatSize(item.size)}
                        </span>
                      </span>
                      {color && (
                        <span className="inline-flex items-center gap-1">
                          <span
                            aria-hidden="true"
                            className="size-2.5 rounded-full border border-black/20 dark:border-white/30"
                            style={{ background: colorSwatch(color) }}
                          />
                          <span className="text-foreground font-semibold">
                            {colorName(color, locale)}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-bold text-foreground mt-1">
                      {unit?.discount && (
                        <span className="me-1.5 text-[10px] font-medium text-muted-foreground line-through tabular-nums">
                          {formatPrice(unit.base * item.qty, "").trim()}
                        </span>
                      )}
                      {p.price > 0
                        ? formatPrice(itemTotal, currency)
                        : locale === "ku"
                          ? "داوای نرخ"
                          : locale === "ar"
                            ? "طلب السعر"
                            : "Ask price"}
                    </div>

                    {/* Quantity controls */}
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex items-center border border-border rounded-md bg-secondary">
                        <button
                          onClick={() => setQty(item, item.qty - 1)}
                          className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-foreground">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQty(item, Math.min(maxQty, item.qty + 1))}
                          disabled={item.qty >= maxQty}
                          aria-label={t("cart.increase")}
                          className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        onClick={() => remove(item)}
                        className="text-destructive hover:text-destructive/80 p-1 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer: totals + link to the cart page */}
        {items.length > 0 && (
          <div className="p-5 border-t border-border bg-card space-y-3">
            {/* Totals */}
            <div className="space-y-1.5 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <span>{locale === "ku" ? "کۆی گشتی" : locale === "ar" ? "المجموع" : "Subtotal"}</span>
                <span className="text-foreground font-medium">
                  {formatPrice(subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>{locale === "ku" ? "گەیاندن" : locale === "ar" ? "التوصيل" : "Delivery"}</span>
                <span className="text-foreground font-medium">
                  {deliveryFee === 0
                    ? locale === "ku"
                      ? "بەخۆڕایی"
                      : locale === "ar"
                        ? "مجاناً"
                        : "Free"
                    : formatPrice(deliveryFee, currency)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-foreground pt-1.5 border-t border-border">
                <span>{locale === "ku" ? "کۆی سەرجەم" : locale === "ar" ? "الإجمالي" : "Total"}</span>
                <span>{formatPrice(total, currency)}</span>
              </div>
            </div>

            <Link
              href={href("/checkout")}
              onClick={() => setIsOpen(false)}
              className="w-full h-12 bg-primary text-primary-foreground rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.98] shadow-md hover:opacity-90"
            >
              <span>{locale === "ku" ? "پارەدان" : locale === "ar" ? "إتمام الطلب" : "Checkout"}</span>
            </Link>
            <Link
              href={href("/cart")}
              onClick={() => setIsOpen(false)}
              className="w-full h-11 border border-border bg-secondary text-foreground rounded-lg font-semibold text-sm flex items-center justify-center gap-2 hover:bg-secondary/80 transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{t("cart.viewCart")}</span>
            </Link>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full h-9 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {t("cart.continue")}
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
