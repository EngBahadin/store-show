"use client";

import { Heart, LogOut, MapPin, Package, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ProductCard } from "@/components/commerce/product-card";
import { allProducts, getProduct, isLifestylePhoto, productImage } from "@/data/products";
import { orderPairs, orderTotal, type Order, type OrderStatus } from "@/lib/admin/types";
import { useAuth, type AuthUser } from "@/lib/auth/google";
import type { Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { formatIraqiPhone, useAccountOrders, useSavedDelivery } from "@/lib/store/checkout";
import { useWishlist } from "@/lib/store/wishlist";

type Tab = "favorites" | "orders";

const STATUS_LABEL: Record<OrderStatus, Record<Locale, string>> = {
  pending: { ku: "چاوەڕوان", ar: "قيد الانتظار", en: "Pending" },
  confirmed: { ku: "پشتڕاستکراوە", ar: "مؤكد", en: "Confirmed" },
  shipped: { ku: "نێردراوە", ar: "تم الشحن", en: "Shipped" },
  delivered: { ku: "گەیشتووە", ar: "تم التسليم", en: "Delivered" },
  cancelled: { ku: "هەڵوەشێنراوە", ar: "ملغي", en: "Cancelled" },
};

const STATUS_CLASS: Record<OrderStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  confirmed: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  shipped: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  delivered: "bg-green-500/15 text-green-700 dark:text-green-400",
  cancelled: "bg-red-500/15 text-red-700 dark:text-red-400",
};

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
        <div className="text-center space-y-4 bg-card border border-border rounded-2xl p-8 max-w-lg mx-auto shadow-xs">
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
            className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-full hover:opacity-90 transition-opacity"
          >
            {tr("چوونەژوورەوە", "تسجيل الدخول", "Sign in")}
          </Link>
        </div>
      </div>
    );
  }

  // Mounted only on the client (after auth hydrates), so it may read the URL.
  return <ProfileContent user={user} tr={tr} />;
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

  const [tab, setTab] = useState<Tab>(() =>
    new URLSearchParams(window.location.search).get("tab") === "orders"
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
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-wrap items-center gap-4">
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
          className="h-10 px-5 rounded-full border border-border text-xs font-semibold inline-flex items-center gap-2 hover:bg-secondary transition-colors cursor-pointer"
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
            <span className="text-[10px] bg-secondary text-muted-foreground px-2 py-0.5 rounded-full font-bold">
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
        <div className="space-y-4">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} tr={tr} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  tr,
}: {
  order: Order;
  tr: (ku: string, ar: string, en: string) => string;
}) {
  const { locale, price, size, href } = useI18n();
  const pairs = orderPairs(order);
  const date = new Date(order.createdAt).toLocaleDateString(
    locale === "ku" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-GB",
    { year: "numeric", month: "short", day: "numeric" },
  );

  return (
    <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-secondary/50 border-b border-border">
        <div className="flex items-center gap-3">
          <span className="text-sm font-extrabold" dir="ltr">
            #{order.number}
          </span>
          <span className="text-[11px] text-muted-foreground">{date}</span>
        </div>
        <span
          className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${STATUS_CLASS[order.status]}`}
        >
          {STATUS_LABEL[order.status][locale]}
        </span>
      </div>

      <ul className="divide-y divide-border">
        {order.items.map((item) => {
          const p = getProduct(item.slug);
          return (
            <li key={`${item.slug}-${item.size}`} className="px-5 py-3 flex items-center gap-3">
              <Link
                href={href(`/product/${item.slug}`)}
                className="relative w-12 h-12 rounded-lg overflow-hidden border border-border bg-white dark:bg-card shrink-0"
              >
                {p && (
                  <Image
                    src={productImage(p)}
                    alt={item.name}
                    fill
                    sizes="48px"
                    className={isLifestylePhoto(p) ? "object-cover" : "object-contain p-1"}
                  />
                )}
              </Link>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold truncate">{item.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {size(item.size)} · ×{item.qty}
                </p>
              </div>
              <span className="text-xs font-semibold">{price(item.price * item.qty)}</span>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-border text-xs">
        <span className="text-muted-foreground inline-flex items-center gap-1 min-w-0">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {[order.location?.city, order.location?.address].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="font-extrabold">
          {tr(`${pairs} جووت`, `${pairs} زوج`, `${pairs} pair${pairs === 1 ? "" : "s"}`)} ·{" "}
          {price(orderTotal(order))}
        </span>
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
        className="inline-block bg-primary text-primary-foreground font-bold text-xs px-6 py-3 rounded-full hover:opacity-90 transition-opacity"
      >
        {cta}
      </Link>
    </div>
  );
}
