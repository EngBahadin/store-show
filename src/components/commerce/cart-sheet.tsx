"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/commerce/empty-state";
import { FreeDeliveryProgress } from "@/components/commerce/free-delivery-progress";
import { OrderTotals } from "@/components/commerce/order-totals";
import { ProductThumbnail } from "@/components/commerce/product-thumbnail";
import { QuantityStepper } from "@/components/commerce/quantity-stepper";
import {
  HEADING,
  LABEL,
  PRIMARY,
  SECONDARY,
  TEXT_LINK,
} from "@/components/commerce/storefront-styles";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useStock } from "@/lib/admin/stores";
import { colorName, colorsOf } from "@/lib/colors";
import { useI18n } from "@/lib/i18n/provider";
import { lineKey, useCart } from "@/lib/store/cart";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { productPath } from "@/lib/store/variants";

export function CartSheet() {
  const { href, dir, locale, t, price, size } = useI18n();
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

  const { settings } = useStoreSettings();
  const count = items.reduce((sum, item) => sum + item.qty, 0);
  const close = () => setIsOpen(false);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        showCloseButton={false}
        className="gap-0 overflow-y-auto border-0 bg-background p-0 text-foreground sm:border-s sm:border-border [@media(min-height:640px)]:overflow-hidden"
      >
        <SheetHeader className="shrink-0 gap-3 px-5 py-6 pe-14 text-start">
          <SheetTitle className={HEADING}>{t("cart.title")}</SheetTitle>
          {count > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {t(count === 1 ? "cart.itemCount" : "cart.itemCountPlural", {
                  count,
                })}
              </span>
              <button
                type="button"
                onClick={clear}
                className={`${TEXT_LINK} cursor-pointer`}
              >
                {t("cart.clear")}{" "}
                <ArrowRight className="size-3.5 rtl:rotate-180" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={close}
            aria-label={t("cart.close")}
            className="absolute end-3 top-4 grid size-9 cursor-pointer place-items-center text-muted-foreground hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </SheetHeader>

        {items.length === 0 ? (
          <EmptyState
            className="px-5 pt-10"
            title={t("cart.empty")}
            subtitle={t("cart.emptyLead")}
          >
            <button
              type="button"
              onClick={close}
              className={`${PRIMARY} cursor-pointer`}
            >
              {t("cart.continue")}
            </button>
          </EmptyState>
        ) : (
          <>
            {subtotal > 0 && settings.freeDeliveryFrom > 0 && (
              <div className="shrink-0 border-t border-border px-5 py-4">
                <FreeDeliveryProgress
                  subtotal={subtotal}
                  threshold={settings.freeDeliveryFrom}
                />
              </div>
            )}
            <ul className="min-h-0 flex-1 px-5 [@media(min-height:640px)]:overflow-y-auto">
              {items.map((item) => {
                const p = productOf(item.slug);
                if (!p) return null;
                const maxQty = qtyOf(p, item.size, item.color);
                const unit = priceOf(item.slug, item.size);
                const itemTotal = (unit?.price ?? p.price) * item.qty;
                const color = colorsOf(p).find((c) => c.id === item.color);
                const link = href(productPath(p, liveProducts, item.color));

                return (
                  <li
                    key={lineKey(item)}
                    className="flex gap-4 border-t border-border py-4"
                  >
                    <Link href={link} onClick={close} className="shrink-0">
                      <ProductThumbnail product={p} color={color} />
                    </Link>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                        <Link
                          href={link}
                          onClick={close}
                          className="min-w-0 text-sm font-bold wrap-break-word hover:underline"
                        >
                          {p.name}
                        </Link>
                        <p className="ms-auto text-end text-xs font-bold tabular-nums">
                          {unit?.discount && (
                            <span className="me-1 text-muted-foreground line-through">
                              {price(unit.base * item.qty, false)}
                            </span>
                          )}
                          {p.price > 0
                            ? price(itemTotal)
                            : t("product.askPrice")}
                        </p>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t("product.size")} {size(item.size)}
                        {color && ` · ${colorName(color, locale)}`}
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <QuantityStepper
                          quantity={item.qty}
                          max={maxQty}
                          onChange={(qty) => setQty(item, qty)}
                        />
                        <button
                          type="button"
                          onClick={() => remove(item)}
                          className={`${TEXT_LINK} cursor-pointer text-destructive hover:text-destructive/80`}
                        >
                          {t("cart.remove")}{" "}
                          <ArrowRight className="size-3.5 rtl:rotate-180" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="shrink-0 space-y-4 border-t border-border p-5">
              <h2 className={LABEL}>{t("checkout.summary")}</h2>
              <OrderTotals
                subtotal={subtotal}
                deliveryFee={deliveryFee}
                total={total}
              />
              <div className="space-y-2">
                <Link
                  href={href("/checkout")}
                  onClick={close}
                  className={PRIMARY}
                >
                  {t("checkout.title")}
                </Link>
                <Link
                  href={href("/cart")}
                  onClick={close}
                  className={`${SECONDARY} w-full`}
                >
                  {t("cart.viewCart")}
                </Link>
              </div>
              <button
                type="button"
                onClick={close}
                className={`${TEXT_LINK} cursor-pointer`}
              >
                {t("cart.continue")}{" "}
                <ArrowRight className="size-3.5 rtl:rotate-180" />
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
