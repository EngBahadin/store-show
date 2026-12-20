"use client";

import {
  ArrowLeft,
  ArrowRight,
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
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { HEADING, LABEL, PAGE, PRIMARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import { EmptyState } from "@/components/commerce/empty-state";
import { ProductThumbnail } from "@/components/commerce/product-thumbnail";
import { CancelOrderButton } from "@/components/commerce/cancel-order-button";
import { getProduct } from "@/data/products";
import { useCustomers, useReturns } from "@/lib/admin/stores";
import { orderPairs, orderSubtotal, orderTotal, type Order } from "@/lib/admin/types";
import { useAuth, type AuthUser } from "@/lib/auth/google";
import { colorName } from "@/lib/colors";
import { useI18n } from "@/lib/i18n/provider";
import { formatIraqiPhone, useAccountOrders } from "@/lib/store/checkout";
import {
  ORDER_STEPS,
  orderDateLocale,
} from "@/lib/store/order-status";
import { useCatalogue } from "@/lib/store/seller-store";
import { productPath } from "@/lib/store/variants";

/** The signed-in shopper's view of one of their orders: /profile/order/?id=… */
export default function OrderDetailPage() {
  const { t, href } = useI18n();
  const { user, hydrated } = useAuth();

  if (!hydrated) {
    return <div className={PAGE}><EmptyState type="loading" /></div>;
  }

  if (!user) {
    // Come back to this same order after signing in.
    const back = typeof window === "undefined" ? href("/profile/") : window.location.pathname + window.location.search;
    return (
      <Notice
        title={t("order.title")}
        text={t("order.signInLead")}
        cta={t("account.signIn")}
        ctaHref={`${href("/login")}?next=${encodeURIComponent(back)}`}
      />
    );
  }

  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <OrderDetail user={user} />
    </Suspense>
  );
}

function OrderDetail({ user }: { user: AuthUser }) {
  const { href, locale, price, size, t } = useI18n();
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
        title={t("order.notFound")}
        text={t("order.notFoundLead")}
        cta={t("account.orders")}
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
    <div className={`${PAGE} space-y-8`}>
      <Link
        href={`${href("/profile/")}?tab=orders`}
        className={TEXT_LINK}
      >
        <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
        {t("account.orders")}
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className={HEADING}>
            {t("order.number")} <span dir="ltr">#{order.number}</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            {t("order.placedOn")} {placed}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`${LABEL} ${order.status === "cancelled" ? "text-destructive" : ""}`}>
            {t(`orderStatus.${order.status}`)}
          </span>
          <CancelOrderButton order={order} email={user.email} />
        </div>
      </div>

      <StatusTracker order={order} />

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
        {/* Items */}
        <section className="border-t border-border">
          <h2 className={`${LABEL} flex flex-wrap items-center gap-2 py-4`}>
            <Package className="w-4 h-4" />
            {t("order.items")}
            <span className="text-xs text-muted-foreground tabular-nums">
              {t(pairs === 1 ? "account.pairCount" : "account.pairCountPlural", { count: pairs })}
            </span>
          </h2>
          <ul className="divide-y divide-border border-t border-border">
            {order.items.map((item) => {
              const p = catalogue.find((x) => x.slug === item.slug) ?? getProduct(item.slug);
              const discounted = item.listPrice !== undefined && item.listPrice > item.price;
              const path = (p && productPath(p, catalogue, item.color?.id)) ?? `/product/${item.slug}`;
              return (
                <li
                  key={`${item.slug}-${item.size}-${item.color?.id ?? ""}`}
                  className="flex items-start gap-3 py-4 sm:gap-4"
                >
                  <Link
                    href={href(path)}
                    className="shrink-0"
                  >
                    {p ? <ProductThumbnail product={p} alt={item.name} /> : (
                      <span className="block aspect-square w-20 bg-secondary dark:bg-card sm:w-24" />
                    )}
                  </Link>
                  <div className="flex-1 min-w-0 space-y-1">
                    <Link href={href(path)} className="text-sm font-bold hover:underline line-clamp-2">
                      {item.name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {t("product.size")} {size(item.size)}
                      {item.color && ` · ${colorName(item.color, locale)}`}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {price(item.price)} × {item.qty}
                      {discounted && (
                        <span className="ms-2 line-through opacity-70">{price(item.listPrice!)}</span>
                      )}
                    </p>
                    {discounted && item.discountName && (
                      <span className="inline-block text-xs font-bold text-destructive">
                        {item.discountName}
                      </span>
                    )}
                  </div>
                  <span className="text-end text-sm font-bold tabular-nums">{price(item.price * item.qty)}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="space-y-5">
          {/* Summary */}
          <section className="border-t border-border pt-5 space-y-2.5 text-sm">
            <h2 className={LABEL}>{t("checkout.summary")}</h2>
            <Row label={t("cart.subtotal")} value={price(subtotal)} />
            {saved > 0 && (
              <Row
                label={t("order.saleSavings")}
                value={`− ${price(saved)}`}
                className="text-destructive"
              />
            )}
            <Row
              label={t("cart.delivery")}
              value={order.deliveryFee === 0 ? t("cart.deliveryFree") : price(order.deliveryFee)}
            />
            {order.discount > 0 && (
              <Row
                label={t("order.discount")}
                value={`− ${price(order.discount)}`}
                className="text-destructive"
              />
            )}
            <div className="border-t border-border pt-3 flex items-center justify-between gap-3 text-lg font-black tabular-nums">
              <span>{t("cart.total")}</span>
              <span>{price(orderTotal(order))}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("order.cash")}
            </p>
          </section>

          {/* Delivery */}
          <section className="border-t border-border pt-5 space-y-3 text-sm">
            <h2 className={`${LABEL} inline-flex items-center gap-2`}>
              <Truck className="w-4 h-4" />
              {t("cart.delivery")}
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
                      className={TEXT_LINK}
                    >
                      {t("order.viewMap")} <ArrowRight className="size-3.5 rtl:rotate-180" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>

          {order.note && (
            <section className="border-t border-border pt-5 space-y-2 text-sm">
              <h2 className={`${LABEL} inline-flex items-center gap-2`}>
                <MessageSquareText className="w-4 h-4" />
                {t("order.note")}
              </h2>
              <p className="text-muted-foreground whitespace-pre-wrap wrap-break-word">{order.note}</p>
            </section>
          )}
        </div>
      </div>

      {orderReturns.length > 0 && (
        <section className="border-t border-border">
          <h2 className={`${LABEL} flex flex-wrap items-center gap-2 py-4`}>
            <RotateCcw className="w-4 h-4" />
            {t("order.returns")}
          </h2>
          <ul className="divide-y divide-border">
            {orderReturns.map((r) => {
              const name = order.items.find((i) => i.slug === r.slug)?.name ?? getProduct(r.slug)?.name ?? r.slug;
              return (
                <li key={r.id} className="py-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {t(`returnKind.${r.type}`)} · {name}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {size(r.size)}
                      {r.color && ` · ${colorName(r.color, locale)}`}
                      {r.type === "return" && r.refund > 0 && ` · ${t("order.refund")} ${price(r.refund)}`}
                    </p>
                    {r.type === "exchange" && r.newSize !== undefined && (
                      <p className="text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {t("order.exchangedFor")}:
                        </span>{" "}
                        {r.newSlug && r.newSlug !== r.slug
                          ? `${r.newName ?? getProduct(r.newSlug)?.name ?? r.newSlug} · `
                          : ""}
                        {size(r.newSize)}
                        {r.newColor && ` · ${colorName(r.newColor, locale)}`}
                        {!!r.priceDiff &&
                          ` · ${
                            r.priceDiff > 0
                              ? t("order.toPay")
                              : t("order.refund")
                          } ${price(Math.abs(r.priceDiff))}`}
                      </p>
                    )}
                  </div>
                  <span className={LABEL}>
                    {t(`returnStatus.${r.status}`)}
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
function StatusTracker({ order }: { order: Order }) {
  const { t } = useI18n();

  if (order.status === "cancelled") {
    return (
      <div className="flex items-center gap-3 border-t border-border pt-5 text-destructive">
        <CircleX className="w-5 h-5 shrink-0" />
        <p className="text-xs font-semibold">
          {t("order.cancelledLead")}
        </p>
      </div>
    );
  }

  const current = ORDER_STEPS.indexOf(order.status);
  return (
    <ol className="grid grid-cols-4 border-y border-border py-5">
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
              className={`relative z-10 size-7 flex items-center justify-center text-[11px] font-bold border-2 ${
                done
                  ? "bg-foreground border-foreground text-background"
                  : "bg-background border-border text-muted-foreground"
              }`}
            >
              {done ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <span
              className={`${LABEL} break-words ${i === current ? "font-bold text-foreground" : done ? "text-foreground" : "text-muted-foreground"}`}
              aria-current={i === current ? "step" : undefined}
            >
              {t(`orderStatus.${step}`)}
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
      <span className="text-end font-bold tabular-nums">{value}</span>
    </div>
  );
}

function Notice({ title, text, cta, ctaHref }: { title: string; text: string; cta: string; ctaHref: string }) {
  return (
    <div className={PAGE}>
      <EmptyState as="h1" title={title} subtitle={text}>
        <Link href={ctaHref} className={`${PRIMARY} sm:max-w-xs`}>{cta}</Link>
      </EmptyState>
    </div>
  );
}
