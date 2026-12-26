"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { OrderLocationPicker } from "@/components/admin/order-map";
import { EmptyState } from "@/components/commerce/empty-state";
import { OrderTotals } from "@/components/commerce/order-totals";
import { ProductThumbnail } from "@/components/commerce/product-thumbnail";
import { FIELD, HEADING, LABEL, PAGE, PRIMARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import { DEFAULT_MAP_CENTER } from "@/lib/admin/locations";
import type { OrderLocation } from "@/lib/admin/types";
import { useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { colorName, colorsOf } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import { lineKey, useCart } from "@/lib/store/cart";
import {
  normalizeIraqiPhone,
  OutOfStockError,
  placeOrder,
  useSavedDelivery,
  type DeliveryDetails,
} from "@/lib/store/checkout";

export default function CheckoutPage() {
  const { t, href, price, size } = useI18n();
  const { user, hydrated: authHydrated } = useAuth();
  const cart = useCart();
  const { saved, hydrated: savedHydrated } = useSavedDelivery(user?.email);
  // Set once the order is placed: the cart is then empty while we redirect.
  const [placed, setPlaced] = useState(false);

  if (!authHydrated || !cart.hydrated || !savedHydrated || placed) {
    return (
      <div className={PAGE}>
        <EmptyState type="loading" />
      </div>
    );
  }

  if (!user) {
    return (
      <Notice
        title={t("checkout.title")}
        text={t("checkout.signInLead")}
        cta={t("account.signIn")}
        ctaHref={`${href("/login")}?next=${encodeURIComponent(href("/checkout/"))}`}
      />
    );
  }

  if (cart.items.length === 0) {
    return (
      <Notice
        title={t("cart.empty")}
        text={t("cart.emptyLead")}
        cta={t("cart.emptyCta")}
        ctaHref={href("/shop")}
      />
    );
  }

  return (
    // Keyed by account so the form re-initialises from that account's saved details.
    <CheckoutForm
      key={user.email}
      email={user.email}
      onPlaced={() => setPlaced(true)}
      initial={{
        name: saved?.name ?? user.name,
        phone: saved?.phone ?? "",
        location: saved?.location ?? {
          lat: DEFAULT_MAP_CENTER.lat,
          lng: DEFAULT_MAP_CENTER.lng,
          city: "Sulaymaniyah",
          address: "",
        },
      }}
      price={price}
      size={size}
    />
  );
}

function CheckoutForm({
  email,
  onPlaced,
  initial,
  price,
  size,
}: {
  email: string;
  onPlaced: () => void;
  initial: DeliveryDetails;
  price: (n: number) => string;
  size: (n: number) => string;
}) {
  const { t, href, locale } = useI18n();
  const router = useRouter();
  const { items, priceOf, productOf, subtotal, deliveryFee, total, note, setNote, clear } =
    useCart();

  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [location, setLocation] = useState<OrderLocation>(initial.location);
  const [tried, setTried] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const normalizedPhone = normalizeIraqiPhone(phone);
  const errors = {
    name: !name.trim(),
    phone: !normalizedPhone,
    address: !location.address?.trim(),
  };
  const hasErrors = errors.name || errors.phone || errors.address;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (hasErrors || !normalizedPhone) {
      toast.error(t("checkout.invalidDelivery"));
      return;
    }
    setSubmitting(true);
    try {
      const order = placeOrder({
        email,
        details: { name: name.trim(), phone: normalizedPhone, location },
        cart: items,
        note,
      });
      onPlaced();
      clear();
      toast.success(t("checkout.placed", { number: order.number }));
      router.replace(`${href("/profile/order/")}?id=${encodeURIComponent(order.id)}`);
    } catch (error) {
      setSubmitting(false);
      if (error instanceof OutOfStockError) {
        // The stock moved since the cart was filled: say which pair, and how many are left.
        for (const s of error.shortages) {
          const pair = `${s.name} · EU ${size(s.size)}${s.color ? ` · ${colorName(s.color, locale)}` : ""}`;
          const left = formatNumber(s.available);
          toast.error(
            s.available === 0
              ? t("checkout.soldOut", { pair })
              : t("checkout.fewLeft", { pair, count: left }),
          );
        }
        return;
      }
      toast.error(t("checkout.error"));
    }
  };


  const fieldClass = (bad: boolean) =>
    `${FIELD} h-12 ${tried && bad ? "border-destructive" : ""}`;

  return (
    <form onSubmit={submit} noValidate className={PAGE}>
      <h1 className={`${HEADING} mb-8 sm:mb-12`}>{t("checkout.title")}</h1>
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
        <div className="min-w-0 space-y-8">
          <section className="space-y-5 border-t border-border pt-5">
            <h2 className={LABEL}><span className="me-2 tabular-nums">1</span>{t("cart.delivery")}</h2>
            <div className="space-y-2">
              <label htmlFor="co-name" className={LABEL}>{t("checkout.fullName")}</label>
              <input
                id="co-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className={fieldClass(errors.name)}
                aria-invalid={tried && errors.name}
                aria-describedby={tried && errors.name ? "co-name-error" : undefined}
              />
              {tried && errors.name && <p id="co-name-error" className="text-xs text-destructive">{t("contact.nameRequired")}</p>}
            </div>

            <div className="space-y-2">
              <label htmlFor="co-phone" className={LABEL}>{t("checkout.phone")}</label>
              <input
                id="co-phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                autoComplete="tel"
                placeholder="0750 123 4567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={fieldClass(errors.phone)}
                aria-invalid={tried && errors.phone}
                aria-describedby={tried && errors.phone ? "co-phone-error" : undefined}
              />
              {tried && errors.phone && <p id="co-phone-error" className="text-xs text-destructive">{t("checkout.invalidPhone")}</p>}
            </div>

            <div className="space-y-2">
              <div className="store-checkout-location">
                <OrderLocationPicker value={location} onChange={setLocation} />
              </div>
              {tried && errors.address && <p className="text-xs text-destructive">{t("checkout.missingAddress")}</p>}
            </div>

            <div className="space-y-2">
              <label htmlFor="co-note" className={LABEL}>{t("checkout.note")}</label>
              <textarea id="co-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${FIELD} min-h-12 resize-y py-3`} />
            </div>
          </section>

          <section className="space-y-3 border-t border-border pt-5">
            <h2 className={LABEL}><span className="me-2 tabular-nums">2</span>{t("checkout.payment")}</h2>
            <p className="text-sm text-muted-foreground">{t("checkout.paymentLead")}</p>
          </section>
        </div>

        <aside className="min-w-0 space-y-5 border-t border-border pt-5 lg:sticky lg:top-28">
          <h2 className={LABEL}>{t("checkout.summary")}</h2>
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const p = productOf(item.slug);
              if (!p) return null;
              const unit = priceOf(item.slug, item.size);
              const color = colorsOf(p).find((c) => c.id === item.color);
              return (
                <li key={lineKey(item)} className="flex items-start gap-4 py-3">
                  <ProductThumbnail product={p} color={color} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold wrap-break-word">{p.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {t("product.size")} {size(item.size)}
                        {color && ` · ${colorName(color, locale)}`}
                        {" · "}×{item.qty}
                      </p>
                    </div>
                    <p className="ms-auto text-end text-sm font-bold tabular-nums">
                      {price((unit?.price ?? p.price) * item.qty)}
                      {unit?.discount && <span className="block text-xs text-muted-foreground line-through">{price(unit.base * item.qty)}</span>}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <OrderTotals subtotal={subtotal} deliveryFee={deliveryFee} total={total} />
          <button type="submit" disabled={submitting} className={`${PRIMARY} enabled:cursor-pointer disabled:opacity-60`}>
            {submitting && <Loader2 className="size-4 animate-spin" />}
            {t("checkout.place")}
          </button>
          <Link href={href("/cart")} className={TEXT_LINK}>
            <ArrowLeft className="size-3.5 rtl:rotate-180" />{t("checkout.backToCart")}
          </Link>
        </aside>
      </div>
    </form>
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
