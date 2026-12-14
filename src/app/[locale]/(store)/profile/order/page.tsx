"use client";

import {
  ArrowLeft,
  Check,
  CircleX,
  MapPin,
  MessageSquareText,
  Package,
  Phone,
  RotateCcw,
  Truck,
  User,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { CancelOrderButton } from "@/components/commerce/cancel-order-button";
import { getProduct, isLifestylePhoto, productImage } from "@/data/products";
import { useCustomers, useReturns } from "@/lib/admin/stores";
import { orderPairs, orderSubtotal, orderTotal, type Order } from "@/lib/admin/types";
import { useAuth, type AuthUser } from "@/lib/auth/google";
import { colorName } from "@/lib/colors";
import { useI18n } from "@/lib/i18n/provider";
import { formatIraqiPhone, useAccountOrders } from "@/lib/store/checkout";
import {
  ORDER_STATUS_CLASS,
  ORDER_STATUS_LABEL,
  ORDER_STEPS,
  RETURN_KIND_LABEL,
  RETURN_STATUS_LABEL,
  orderDateLocale,
} from "@/lib/store/order-status";
import { useCatalogue } from "@/lib/store/seller-store";
import { productPath } from "@/lib/store/variants";

type Tr = (ku: string, ar: string, en: string) => string;

/** The signed-in shopper's view of one of their orders: /profile/order/?id=… */
export default function OrderDetailPage() {
  const { t, href, locale } = useI18n();
  const { user, hydrated } = useAuth();

  const tr: Tr = (ku, ar, en) => (locale === "ku" ? ku : locale === "ar" ? ar : en);

  if (!hydrated) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-xs text-muted-foreground">
        {t("common.loading")}…
      </div>
    );
  }

  if (!user) {
    // Come back to this same order after signing in.
    const back = typeof window === "undefined" ? href("/profile/") : window.location.pathname + window.location.search;
    return (
      <Notice
        title={tr("داواکارییەکەم", "طلبي", "My order")}
        text={tr(
          "بۆ بینینی وردەکاریی داواکارییەکەت بچۆ ژوورەوە.",
          "سجّل الدخول لعرض تفاصيل طلبك.",
          "Sign in to see your order details.",
        )}
        cta={tr("چوونەژوورەوە", "تسجيل الدخول", "Sign in")}
        ctaHref={`${href("/login")}?next=${encodeURIComponent(back)}`}
      />
    );
  }

  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <OrderDetail user={user} tr={tr} />
    </Suspense>
  );
}

function OrderDetail({ user, tr }: { user: AuthUser; tr: Tr }) {
  const { href, locale, price, size } = useI18n();
  // From the router, not window.location: on a client-side navigation the
  // page renders before the browser URL changes, so window still shows the
  // previous page's query and the order would read as not found.
  const id = useSearchParams().get("id") ?? "";
  const { orders, hydrated } = useAccountOrders(user.email);
  const customers = useCustomers();
  const returns = useReturns();
  const { products: catalogue } = useCatalogue();

  if (!hydrated) return null;

  // Only this account's own orders: another shopper's id reads as not found.
  const order = orders.find((o) => o.id === id);
  if (!order) {
    return (
      <Notice
        title={tr("داواکاری نەدۆزرایەوە", "الطلب غير موجود", "Order not found")}
        text={tr(
          "ئەم داواکارییە لە هەژمارەکەتدا نییە.",
          "هذا الطلب غير موجود في حسابك.",
          "This order isn't in your account.",
        )}
        cta={tr("مێژووی داواکاری", "سجل الطلبات", "Order history")}
        ctaHref={`${href("/profile/")}?tab=orders`}
      />
    );
  }

  const customer = customers.items.find((c) => c.id === order.customerId);
  const orderReturns = returns.items
    .filter((r) => r.orderId === order.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const dateLocale = orderDateLocale(locale);
  const placed = new Date(order.createdAt).toLocaleString(dateLocale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const subtotal = orderSubtotal(order);
  const pairs = orderPairs(order);
  // What the running discounts took off the list prices, line by line.
  const saved = order.items.reduce(
    (sum, i) => sum + (i.listPrice && i.listPrice > i.price ? (i.listPrice - i.price) * i.qty : 0),
    0,
  );
  const loc = order.location;
  const mapUrl = loc ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 text-foreground space-y-5">
      <Link
        href={`${href("/profile/")}?tab=orders`}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
        {tr("مێژووی داواکاری", "سجل الطلبات", "Order history")}
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-extrabold">
            {tr("داواکاری", "الطلب", "Order")} <span dir="ltr">#{order.number}</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            {tr("کاتی داواکردن", "تاريخ الطلب", "Placed on")} {placed}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-3 py-1.5 rounded-lg ${ORDER_STATUS_CLASS[order.status]}`}>
            {ORDER_STATUS_LABEL[order.status][locale]}
          </span>
          <CancelOrderButton order={order} email={user.email} />
        </div>
      </div>

      <StatusTracker order={order} tr={tr} />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] items-start">
        {/* Items */}
        <section className="rounded-lg border border-border bg-card shadow-xs overflow-hidden">
          <h2 className="px-5 py-3 border-b border-border bg-secondary/50 text-sm font-bold inline-flex w-full items-center gap-2">
            <Package className="w-4 h-4" />
            {tr("بەرهەمەکان", "المنتجات", "Items")}
            <span className="text-[10px] bg-secondary text-muted-foreground px-2 py-0.5 rounded-lg font-bold">
              {tr(`${pairs} جووت`, `${pairs} زوج`, `${pairs} pair${pairs === 1 ? "" : "s"}`)}
            </span>
          </h2>
          <ul className="divide-y divide-border">
            {order.items.map((item) => {
              const p = catalogue.find((x) => x.slug === item.slug) ?? getProduct(item.slug);
              const discounted = item.listPrice !== undefined && item.listPrice > item.price;
              const path = (p && productPath(p, catalogue, item.color?.id)) ?? `/product/${item.slug}`;
              return (
                <li
                  key={`${item.slug}-${item.size}-${item.color?.id ?? ""}`}
                  className="px-5 py-4 flex items-start gap-4"
                >
                  <Link
                    href={href(path)}
                    className="relative w-20 h-20 rounded-lg overflow-hidden border border-border bg-white dark:bg-card shrink-0"
                  >
                    {p && (
                      <Image
                        src={productImage(p)}
                        alt={item.name}
                        fill
                        sizes="80px"
                        className={isLifestylePhoto(p) ? "object-cover" : "object-contain p-1.5"}
                      />
                    )}
                  </Link>
                  <div className="flex-1 min-w-0 space-y-1">
                    <Link href={href(path)} className="text-sm font-bold hover:underline line-clamp-2">
                      {item.name}
                    </Link>
                    <p className="text-[11px] text-muted-foreground">
                      {tr("قەبارە", "المقاس", "Size")} {size(item.size)}
                      {item.color && ` · ${colorName(item.color, locale)}`}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {price(item.price)} × {item.qty}
                      {discounted && (
                        <span className="ms-2 line-through opacity-70">{price(item.listPrice!)}</span>
                      )}
                    </p>
                    {discounted && item.discountName && (
                      <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400">
                        {item.discountName}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-bold shrink-0">{price(item.price * item.qty)}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-5">
          {/* Summary */}
          <section className="rounded-lg border border-border bg-card shadow-xs p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-bold mb-1">{tr("پوختە", "الملخص", "Summary")}</h2>
            <Row label={tr("کۆی بەرهەمەکان", "المجموع الفرعي", "Subtotal")} value={price(subtotal)} />
            {saved > 0 && (
              <Row
                label={tr("داشکاندن لە نرخ", "توفير الخصومات", "Sale savings")}
                value={`− ${price(saved)}`}
                className="text-green-700 dark:text-green-400"
              />
            )}
            <Row
              label={tr("گەیاندن", "التوصيل", "Delivery")}
              value={order.deliveryFee === 0 ? tr("بەخۆڕایی", "مجاني", "Free") : price(order.deliveryFee)}
            />
            {order.discount > 0 && (
              <Row
                label={tr("داشکاندن", "خصم", "Discount")}
                value={`− ${price(order.discount)}`}
                className="text-green-700 dark:text-green-400"
              />
            )}
            <div className="border-t border-border pt-2.5 flex items-center justify-between text-sm font-extrabold">
              <span>{tr("کۆی گشتی", "الإجمالي", "Total")}</span>
              <span>{price(orderTotal(order))}</span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {tr("پارەدان لە کاتی گەیاندن", "الدفع عند الاستلام", "Cash on delivery")}
            </p>
          </section>

          {/* Delivery */}
          <section className="rounded-lg border border-border bg-card shadow-xs p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold inline-flex items-center gap-2">
              <Truck className="w-4 h-4" />
              {tr("گەیاندن", "التوصيل", "Delivery")}
            </h2>
            {customer && (
              <>
                <p className="inline-flex items-center gap-2 w-full">
                  <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  {customer.name}
                </p>
                <p className="inline-flex items-center gap-2 w-full" dir="ltr">
                  <Phone className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  {formatIraqiPhone(customer.phone)}
                </p>
              </>
            )}
            {loc && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5">
                  {loc.city && <p className="font-semibold">{loc.city}</p>}
                  {loc.address && <p className="text-muted-foreground wrap-break-word">{loc.address}</p>}
                  {loc.label && <p className="text-muted-foreground wrap-break-word">{loc.label}</p>}
                  {mapUrl && (
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block pt-1 font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      {tr("بینین لەسەر نەخشە", "عرض على الخريطة", "View on map")}
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>

          {order.note && (
            <section className="rounded-lg border border-border bg-card shadow-xs p-5 space-y-2 text-xs">
              <h2 className="text-sm font-bold inline-flex items-center gap-2">
                <MessageSquareText className="w-4 h-4" />
                {tr("تێبینی", "ملاحظة", "Note")}
              </h2>
              <p className="text-muted-foreground whitespace-pre-wrap wrap-break-word">{order.note}</p>
            </section>
          )}
        </div>
      </div>

      {orderReturns.length > 0 && (
        <section className="rounded-lg border border-border bg-card shadow-xs overflow-hidden">
          <h2 className="px-5 py-3 border-b border-border bg-secondary/50 text-sm font-bold inline-flex w-full items-center gap-2">
            <RotateCcw className="w-4 h-4" />
            {tr("گەڕاندنەوە و گۆڕینەوە", "الإرجاع والاستبدال", "Returns & exchanges")}
          </h2>
          <ul className="divide-y divide-border">
            {orderReturns.map((r) => {
              const name = order.items.find((i) => i.slug === r.slug)?.name ?? getProduct(r.slug)?.name ?? r.slug;
              return (
                <li key={r.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {RETURN_KIND_LABEL[r.type][locale]} · {name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {size(r.size)}
                      {r.color && ` · ${colorName(r.color, locale)}`}
                      {r.type === "return" && r.refund > 0 && ` · ${tr("گەڕاندنەوەی پارە", "استرداد", "Refund")} ${price(r.refund)}`}
                    </p>
                    {r.type === "exchange" && r.newSize !== undefined && (
                      <p className="text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {tr("گۆڕدرا بە", "استُبدل بـ", "Exchanged for")}:
                        </span>{" "}
                        {r.newSlug && r.newSlug !== r.slug
                          ? `${r.newName ?? getProduct(r.newSlug)?.name ?? r.newSlug} · `
                          : ""}
                        {size(r.newSize)}
                        {r.newColor && ` · ${colorName(r.newColor, locale)}`}
                        {!!r.priceDiff &&
                          ` · ${
                            r.priceDiff > 0
                              ? tr("پارەی زیاتر", "مبلغ إضافي", "To pay")
                              : tr("گەڕاندنەوەی پارە", "استرداد", "Refund")
                          } ${price(Math.abs(r.priceDiff))}`}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-secondary">
                    {RETURN_STATUS_LABEL[r.status][locale]}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Pending → confirmed → shipped → delivered, or a cancelled banner. */
function StatusTracker({ order, tr }: { order: Order; tr: Tr }) {
  const { locale } = useI18n();

  if (order.status === "cancelled") {
    return (
      <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 flex items-center gap-3 text-red-700 dark:text-red-400">
        <CircleX className="w-5 h-5 shrink-0" />
        <p className="text-xs font-semibold">
          {tr(
            "ئەم داواکارییە هەڵوەشێنرایەوە. بۆ هەر پرسیارێک پەیوەندیمان پێوە بکە.",
            "تم إلغاء هذا الطلب. تواصل معنا لأي استفسار.",
            "This order was cancelled. Contact us if you have any questions.",
          )}
        </p>
      </div>
    );
  }

  const current = ORDER_STEPS.indexOf(order.status);
  return (
    <ol className="rounded-lg border border-border bg-card shadow-xs p-5 grid grid-cols-4">
      {ORDER_STEPS.map((step, i) => {
        const done = i <= current;
        return (
          <li key={step} className="relative flex flex-col items-center gap-2 text-center">
            {i > 0 && (
              <span
                aria-hidden
                className={`absolute top-3.5 h-0.5 w-full inset-e-1/2 ${i <= current ? "bg-foreground" : "bg-border"}`}
              />
            )}
            <span
              className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold border-2 ${
                done
                  ? "bg-foreground border-foreground text-background"
                  : "bg-card border-border text-muted-foreground"
              }`}
            >
              {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span
              className={`text-[11px] ${i === current ? "font-bold text-foreground" : done ? "text-foreground" : "text-muted-foreground"}`}
              aria-current={i === current ? "step" : undefined}
            >
              {ORDER_STATUS_LABEL[step][locale]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function Notice({ title, text, cta, ctaHref }: { title: string; text: string; cta: string; ctaHref: string }) {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16 pb-24">
      <div className="text-center space-y-4 bg-card border border-border rounded-lg p-8 max-w-lg mx-auto shadow-xs">
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        <p className="text-xs text-muted-foreground">{text}</p>
        <Link
          href={ctaHref}
          className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-lg hover:opacity-90 transition-opacity"
        >
          {cta}
        </Link>
      </div>
    </div>
  );
}
