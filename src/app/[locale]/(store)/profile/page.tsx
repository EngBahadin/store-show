"use client";

import { ChevronRight, Heart, LogOut, MapPin, Package, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { toast } from "sonner";

import { CancelOrderButton } from "@/components/commerce/cancel-order-button";
import { ProductCard } from "@/components/commerce/product-card";
import { allProducts } from "@/data/products";
import { orderPairs, orderTotal, type Order } from "@/lib/admin/types";
import { useAuth, type AuthUser } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { formatIraqiPhone, useAccountOrders, useSavedDelivery } from "@/lib/store/checkout";
import { ORDER_STATUS_CLASS, ORDER_STATUS_LABEL, orderDateLocale } from "@/lib/store/order-status";
import { useWishlist } from "@/lib/store/wishlist";

type Tab = "favorites" | "orders";

export default function ProfilePage() {
  const { t, href, locale } = useI18n();
  const { user, hydrated } = useAuth();

  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  if (!hydrated) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-xs text-muted-foreground">
        {t("common.loading")}…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 pb-24">
        <div className="text-center space-y-4 bg-card border border-border rounded-lg p-8 max-w-lg mx-auto shadow-xs">
          <h1 className="text-lg font-bold text-foreground">
            {tr("هەژمارەکەم", "حسابي", "My account")}
          </h1>
          <p className="text-xs text-muted-foreground">
            {tr(
              "بۆ بینینی دڵخوازەکان و داواکارییەکانت بچۆ ژوورەوە.",
              "سجّل الدخول لعرض المفضلة وطلباتك.",
              "Sign in to see your favorites and orders.",
            )}
          </p>
          <Link
            href={`${href("/login")}?next=${encodeURIComponent(href("/profile/"))}`}
            className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-lg hover:opacity-90 transition-opacity"
          >
            {tr("چوونەژوورەوە", "تسجيل الدخول", "Sign in")}
          </Link>
        </div>
      </div>
    );
  }

  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense fallback={null}>
      <ProfileContent user={user} tr={tr} />
    </Suspense>
  );
}

function ProfileContent({
  user,
  tr,
}: {
  user: AuthUser;
  tr: (ku: string, ar: string, en: string) => string;
}) {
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

  const tabs: { id: Tab; label: string; count: number; icon: typeof Heart }[] = [
    { id: "favorites", label: tr("دڵخوازەکان", "المفضلة", "Favorites"), count: favorites.length, icon: Heart },
    { id: "orders", label: tr("مێژووی داواکاری", "سجل الطلبات", "Order history"), count: orders.length, icon: Package },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 text-foreground space-y-6">
      {/* Account card */}
      <div className="rounded-lg border border-border bg-card p-5 shadow-xs flex flex-wrap items-center gap-4">
        {user.picture ? (
          <Image
            src={user.picture}
            alt=""
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-full"
          />
        ) : (
          <span className="w-14 h-14 rounded-full bg-primary text-primary-foreground text-lg font-bold flex items-center justify-center">
            {user.name.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="flex-1 min-w-0 space-y-0.5">
          <p className="text-base font-extrabold truncate">{saved?.name || user.name}</p>
          <p className="text-xs text-muted-foreground truncate" dir="ltr">
            {user.email}
          </p>
          {saved && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-muted-foreground">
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
            toast.success(tr("چوویتە دەرەوە", "تم تسجيل الخروج", "Signed out"));
          }}
          className="h-10 px-5 rounded-lg border border-border text-xs font-semibold inline-flex items-center gap-2 hover:bg-secondary transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 rtl:rotate-180" />
          {tr("چوونەدەرەوە", "تسجيل الخروج", "Sign out")}
        </button>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex gap-2 border-b border-border">
        {tabs.map(({ id, label, count, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px inline-flex items-center gap-2 px-4 py-2.5 text-sm border-b-2 transition-colors cursor-pointer ${
              tab === id
                ? "border-foreground text-foreground font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
            <span className="text-[10px] bg-secondary text-muted-foreground px-2 py-0.5 rounded-lg font-bold">
              {count}
            </span>
          </button>
        ))}
      </div>

      {tab === "favorites" ? (
        !wishlistHydrated ? null : favorites.length === 0 ? (
          <EmptyTab
            text={tr(
              "هێشتا هیچ پێڵاوێکت هەڵنەگرتووە. کرتە لە دڵ بکە بۆ هەڵگرتن.",
              "لم تحفظ أي حذاء بعد. اضغط على القلب للحفظ.",
              "No favorites yet. Tap the heart on any pair to save it.",
            )}
            cta={tr("گەڕان لە پێڵاوەکان", "تصفح الأحذية", "Browse sneakers")}
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {favorites.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        )
      ) : !ordersHydrated ? null : orders.length === 0 ? (
        <EmptyTab
          text={tr(
            "هێشتا هیچ داواکارییەکت نەکردووە.",
            "لم تقم بأي طلب بعد.",
            "You haven't placed any orders yet.",
          )}
          cta={tr("دەستپێکردنی کڕین", "ابدأ التسوق", "Start shopping")}
        />
      ) : (
        <div className="rounded-lg border border-border bg-card shadow-xs divide-y divide-border overflow-hidden">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} email={user.email} tr={tr} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One order on one line: number, date, status, pairs and total, with its actions. */
function OrderRow({
  order,
  email,
  tr,
}: {
  order: Order;
  email: string;
  tr: (ku: string, ar: string, en: string) => string;
}) {
  const { locale, price, href } = useI18n();
  const pairs = orderPairs(order);
  const date = new Date(order.createdAt).toLocaleDateString(orderDateLocale(locale), {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const detailHref = `${href("/profile/order/")}?id=${encodeURIComponent(order.id)}`;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 sm:px-5 py-4">
      <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-sm font-extrabold" dir="ltr">
            #{order.number}
          </p>
          <p className="text-[11px] text-muted-foreground">{date}</p>
        </div>
        <span
          className={`justify-self-end sm:justify-self-center text-[11px] font-bold px-2.5 py-1 rounded-lg ${ORDER_STATUS_CLASS[order.status]}`}
        >
          {ORDER_STATUS_LABEL[order.status][locale]}
        </span>
        <div className="col-span-2 sm:col-span-1 sm:text-end">
          <p className="text-sm font-extrabold">{price(orderTotal(order))}</p>
          <p className="text-[11px] text-muted-foreground">
            {tr(`${pairs} جووت`, `${pairs} زوج`, `${pairs} pair${pairs === 1 ? "" : "s"}`)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:shrink-0">
        <CancelOrderButton order={order} email={email} className="flex-1 sm:flex-none" />
        <Link
          href={detailHref}
          className="flex-1 sm:flex-none h-9 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
        >
          {tr("بینینی وردەکاری", "عرض التفاصيل", "View details")}
          <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
        </Link>
      </div>
    </div>
  );
}

function EmptyTab({ text, cta }: { text: string; cta: string }) {
  const { href } = useI18n();
  return (
    <div className="text-center py-14 space-y-4">
      <p className="text-xs text-muted-foreground">{text}</p>
      <Link
        href={href("/shop")}
        className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-lg hover:opacity-90 transition-opacity"
      >
        {cta}
      </Link>
    </div>
  );
}
