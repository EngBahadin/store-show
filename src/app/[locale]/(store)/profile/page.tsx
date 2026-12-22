"use client";

import { ArrowRight, LogOut, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";

import { CancelOrderButton } from "@/components/commerce/cancel-order-button";
import { EmptyState } from "@/components/commerce/empty-state";
import { ProductGrid } from "@/components/commerce/product-grid";
import { ProductThumbnail } from "@/components/commerce/product-thumbnail";
import { HEADING, LABEL, PAGE, PRIMARY, SECONDARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import { allProducts, getProduct } from "@/data/products";
import { orderPairs, orderTotal, type Order } from "@/lib/admin/types";
import { useAuth, type AuthUser } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { formatIraqiPhone, useAccountOrders, useSavedDelivery } from "@/lib/store/checkout";
import { orderDateLocale } from "@/lib/store/order-status";
import { useCatalogue } from "@/lib/store/seller-store";
import { useWishlist } from "@/lib/store/wishlist";

type Tab = "favorites" | "orders";

export default function ProfilePage() {
  const { t, href } = useI18n();
  const { user, hydrated } = useAuth();

  if (!hydrated) {
    return <div className={PAGE}><EmptyState type="loading" /></div>;
  }

  if (!user) {
    return (
      <div className={PAGE}>
        <EmptyState as="h1" title={t("account.title")} subtitle={t("account.signInLead")}>
          <Link href={`${href("/login")}?next=${encodeURIComponent(href("/profile/"))}`} className={`${PRIMARY} sm:max-w-xs`}>
            {t("account.signIn")}
          </Link>
        </EmptyState>
      </div>
    );
  }

  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <ProfileContent user={user} />
    </Suspense>
  );
}

function ProfileContent({
  user,
}: {
  user: AuthUser;
}) {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const { items: wishlist, hydrated: wishlistHydrated } = useWishlist();
  const { orders, hydrated: ordersHydrated } = useAccountOrders(user.email);
  const { saved } = useSavedDelivery(user.email);

  // From the router: window.location still holds the previous URL while a
  // client-side navigation renders this page.
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(() =>
    searchParams.get("tab") === "orders"
      ? "orders"
      : "favorites",
  );

  const favorites = useMemo(
    () => allProducts().filter((p) => wishlist.includes(p.slug)),
    [wishlist],
  );

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "favorites", label: t("account.favorites"), count: favorites.length },
    { id: "orders", label: t("account.orders"), count: orders.length },
  ];

  return (
    <div className={`${PAGE} space-y-8`}>
      <h1 className={HEADING}>{t("account.title")}</h1>
      <div className="flex flex-wrap items-center gap-4 border-t border-border pt-6">
        {user.picture ? (
          <Image
            src={user.picture}
            alt=""
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            className="w-14 h-14"
          />
        ) : (
          <span className="w-14 h-14 bg-primary text-primary-foreground text-lg font-bold flex items-center justify-center">
            {user.name.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="flex-1 min-w-0 space-y-0.5">
          <p className="text-base font-bold wrap-break-word">{saved?.name || user.name}</p>
          <p className="text-sm text-muted-foreground wrap-anywhere text-start rtl:text-end" dir="ltr">
            {user.email}
          </p>
          {saved && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1" dir="ltr">
                <Phone className="w-3 h-3" />
                {formatIraqiPhone(saved.phone)}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {[saved.location.city, saved.location.address].filter(Boolean).join(" · ")}
              </span>
            </div>
          )}
        </div>
        <button
          onClick={() => {
            signOut();
            toast.success(t("account.signedOut"));
          }}
          className={`${SECONDARY} cursor-pointer`}
        >
          <LogOut className="w-4 h-4 rtl:rotate-180" />
          {t("account.signOut")}
        </button>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap gap-x-5 border-b border-border">
        {tabs.map(({ id, label, count }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`${LABEL} -mb-px inline-flex items-center gap-2 border-b-4 py-3 transition-colors cursor-pointer ${
              tab === id
                ? "border-foreground text-foreground font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
            <span className="text-xs tabular-nums text-muted-foreground">
              {count}
            </span>
          </button>
        ))}
      </div>

      {tab === "favorites" ? (
        !wishlistHydrated ? null : favorites.length === 0 ? (
          <EmptyTab
            title={t("wishlist.empty")}
            text={t("account.favoritesLead")}
            cta={t("wishlist.emptyCta")}
          />
        ) : (
          <ProductGrid products={favorites} />
        )
      ) : !ordersHydrated ? null : orders.length === 0 ? (
        <EmptyTab
          title={t("account.ordersEmpty")}
          text={t("account.ordersLead")}
          cta={t("cart.emptyCta")}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} email={user.email} tr={tr} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One order as a card: number, date and status, then pairs and total, then its actions. */
function OrderCard({
  order,
  email,
}: {
  order: Order;
  email: string;
}) {
  const { locale, price, href, t } = useI18n();
  const { products } = useCatalogue();
  const pairs = orderPairs(order);
  const first = order.items[0];
  const product = first && (products.find((p) => p.slug === first.slug) ?? getProduct(first.slug));
  const date = new Date(order.createdAt).toLocaleDateString(orderDateLocale(locale), {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const detailHref = `${href("/profile/order/")}?id=${encodeURIComponent(order.id)}`;

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-extrabold">
            <span dir="ltr">#{order.number}</span>
          </p>
          <p className="text-[11px] text-muted-foreground">{date}</p>
        </div>
        <span
          className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-lg ${ORDER_STATUS_CLASS[order.status]}`}
        >
          {t(`orderStatus.${order.status}`)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">
          {tr(`${pairs} جووت`, `${pairs} زوج`, `${pairs} pair${pairs === 1 ? "" : "s"}`)}
        </p>
        <p className="text-base font-extrabold">{price(orderTotal(order))}</p>
      </div>

      <div className="mt-auto flex items-center gap-2">
        <CancelOrderButton order={order} email={email} className="flex-1" />
        <Link
          href={detailHref}
          className="flex-1 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:opacity-90 transition-opacity"
        >
          {t("account.viewDetails")}
          <ArrowRight className="size-3.5 rtl:rotate-180" />
        </Link>
      </div>
    </article>
  );
}

function EmptyTab({ title, text, cta }: { title: string; text: string; cta: string }) {
  const { href } = useI18n();
  return (
    <EmptyState className="py-8" title={title} subtitle={text}>
      <Link href={href("/shop")} className={`${PRIMARY} sm:max-w-xs`}>{cta}</Link>
    </EmptyState>
  );
}
