"use client";

import { CheckCircle2, Loader2, Phone, ShoppingBag, User } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { OrderLocationPicker } from "@/components/admin/order-map";
import { isLifestylePhoto, productImage } from "@/data/products";
import { DEFAULT_MAP_CENTER } from "@/lib/admin/locations";
import type { OrderLocation } from "@/lib/admin/types";
import { useAuth } from "@/lib/auth/google";
import { useI18n } from "@/lib/i18n/provider";
import { colorName, colorsOf, colorSwatch } from "@/lib/colors";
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
  const { t, href, locale, price, size } = useI18n();
  const { user, hydrated: authHydrated } = useAuth();
  const cart = useCart();
  const { saved, hydrated: savedHydrated } = useSavedDelivery(user?.email);
  // Set once the order is placed: the cart is then empty while we redirect.
  const [placed, setPlaced] = useState(false);

  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  if (!authHydrated || !cart.hydrated || !savedHydrated || placed) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 text-center text-xs text-muted-foreground">
        {t("common.loading")}…
      </div>
    );
  }

  if (!user) {
    return (
      <Notice
        title={tr("پارەدان", "إتمام الطلب", "Checkout")}
        text={tr(
          "بۆ تەواوکردنی داواکارییەکەت بچۆ ژوورەوە.",
          "سجّل الدخول لإتمام طلبك.",
          "Sign in to complete your order.",
        )}
        cta={tr("چوونەژوورەوە", "تسجيل الدخول", "Sign in")}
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
      tr={tr}
      price={price}
      size={size}
    />
  );
}

function CheckoutForm({
  email,
  onPlaced,
  initial,
  tr,
  price,
  size,
}: {
  email: string;
  onPlaced: () => void;
  initial: DeliveryDetails;
  tr: (ku: string, ar: string, en: string) => string;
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
      toast.error(
        tr(
          "تکایە ناو، ژمارەی مۆبایل و ناونیشان پڕبکەرەوە.",
          "يرجى إدخال الاسم ورقم الهاتف والعنوان.",
          "Please fill in your name, phone number and address.",
        ),
      );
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
      toast.success(
        tr(
          `داواکاری #${order.number} نێردرا`,
          `تم إرسال الطلب #${order.number}`,
          `Order #${order.number} placed`,
        ),
      );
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
              ? tr(`${pair}: فرۆشراوە`, `${pair}: نفدت الكمية`, `${pair} is sold out`)
              : tr(
                  `${pair}: تەنها ${left} جووت ماوە`,
                  `${pair}: تبقّى ${left} فقط`,
                  `${pair}: only ${left} left`,
                ),
          );
        }
        return;
      }
      toast.error(tr("هەڵەیەک ڕوویدا", "حدث خطأ", "Something went wrong"));
    }
  };

  const fieldClass = (bad: boolean) =>
    `w-full h-11 rounded-lg border bg-background px-3 ps-10 text-sm text-foreground outline-none ring-0 focus:ring-0 transition-colors focus:border-foreground ${
      tried && bad ? "border-foreground" : "border-border"
    }`;

  return (
    <form
      onSubmit={submit}
      noValidate
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 text-foreground"
    >
      <h1 className="text-xl sm:text-2xl font-extrabold pb-4 border-b border-border mb-6">
        {tr("پارەدان", "إتمام الطلب", "Checkout")}
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Delivery details */}
        <div className="lg:col-span-7 space-y-6">
          <section className="border border-border rounded-lg bg-card p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-bold">
              {tr("زانیاری پەیوەندی", "معلومات الاتصال", "Contact details")}
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="co-name" className="text-xs font-semibold text-muted-foreground">
                {tr("ناوی تەواو", "الاسم الكامل", "Full name")}
              </label>
              <div className="relative">
                <User className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="co-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  className={fieldClass(errors.name)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="co-phone" className="text-xs font-semibold text-muted-foreground">
                {tr("ژمارەی مۆبایل", "رقم الهاتف", "Phone number")}
              </label>
              <div className="relative">
                <Phone className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="co-phone"
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  autoComplete="tel"
                  placeholder="0750 123 4567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={`${fieldClass(errors.phone)} rtl:text-right`}
                />
              </div>
              {tried && errors.phone && (
                <p className="text-[11px] text-[#E01B24]">
                  {tr(
                    "ژمارەیەکی دروستی مۆبایل بنووسە، وەک 07501234567",
                    "أدخل رقم هاتف صحيح، مثل 07501234567",
                    "Enter a valid mobile number, e.g. 07501234567",
                  )}
                </p>
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold">
              {tr("شوێنی گەیاندن", "موقع التوصيل", "Delivery location")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {tr(
                "شارەکەت هەڵبژێرە، پاشان کرتە لەسەر نەخشەکە بکە یان پینەکە ڕابکێشە بۆ شوێنی ماڵەکەت.",
                "اختر مدينتك، ثم انقر على الخريطة أو اسحب الدبوس إلى موقع منزلك.",
                "Pick your city, then tap the map or drag the pin to your door.",
              )}
            </p>
            <OrderLocationPicker value={location} onChange={setLocation} />
            {tried && errors.address && (
              <p className="text-[11px] text-[#E01B24]">
                {tr(
                  "تکایە ناونیشانەکەت بنووسە.",
                  "يرجى كتابة عنوانك.",
                  "Please write your address.",
                )}
              </p>
            )}
          </section>

          <section className="border border-border rounded-lg bg-card p-5 space-y-1.5 shadow-xs">
            <label htmlFor="co-note" className="text-xs font-semibold text-muted-foreground">
              {tr("تێبینی (ئارەزوومەندانە)", "ملاحظة (اختياري)", "Note (optional)")}
            </label>
            <textarea
              id="co-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-border bg-background p-3 text-sm outline-none focus:border-foreground resize-none"
            />
          </section>
        </div>

        {/* Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 border border-border rounded-lg bg-card p-5 space-y-4 shadow-xs">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <ShoppingBag className="w-4 h-4" />
            {tr("پوختەی داواکاری", "ملخص الطلب", "Order summary")}
          </h2>
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const p = productOf(item.slug);
              if (!p) return null;
              const unit = priceOf(item.slug, item.size);
              const color = colorsOf(p).find((c) => c.id === item.color);
              return (
                <li key={lineKey(item)} className="py-3 flex gap-3 items-center">
                  <div className="relative w-14 h-14 rounded-lg overflow-hidden border border-border bg-white dark:bg-card shrink-0">
                    <Image
                      src={productImage(p)}
                      alt={p.name}
                      fill
                      sizes="56px"
                      className={isLifestylePhoto(p) ? "object-cover" : "object-contain p-1.5"}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold truncate">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1 flex-wrap">
                      {t("product.size")}: {size(item.size)}
                      {color && (
                        <>
                          {" · "}
                          <span
                            aria-hidden="true"
                            className="inline-block size-2.5 rounded-full border border-black/20 dark:border-white/30"
                            style={{ background: colorSwatch(color) }}
                          />
                          {colorName(color, locale)}
                        </>
                      )}
                      {" · "}×{item.qty}
                    </p>
                  </div>
                  <span className="text-end text-xs font-bold">
                    {price((unit?.price ?? p.price) * item.qty)}
                    {unit?.discount && (
                      <span className="block text-[10px] font-medium text-muted-foreground line-through">
                        {price(unit.base * item.qty)}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="space-y-2.5 text-xs text-muted-foreground border-t border-border pt-4">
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

          <p className="text-[11px] text-muted-foreground">
            {tr(
              "پارەدان لە کاتی گەیاندن. دوای ناردن پەیوەندیت پێوە دەکەین بۆ دڵنیابوونەوە.",
              "الدفع عند الاستلام. سنتواصل معك لتأكيد الطلب.",
              "Cash on delivery. We'll call you to confirm the order.",
            )}
          </p>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 bg-primary text-primary-foreground rounded-lg font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {tr("ناردنی داواکاری", "تأكيد الطلب", "Place order")}
          </button>
          <Link
            href={href("/cart")}
            className="block text-center text-xs text-muted-foreground hover:text-foreground"
          >
            {tr("گەڕانەوە بۆ سەبەتە", "العودة إلى السلة", "Back to cart")}
          </Link>
        </aside>
      </div>
    </form>
  );
}

function Notice({
  title,
  text,
  cta,
  ctaHref,
}: {
  title: string;
  text: string;
  cta: string;
  ctaHref: string;
}) {
  return (
    <div className="max-w-6xl mx-auto px-4 py-16 pb-24">
      <div className="text-center space-y-4 bg-card border border-border rounded-lg p-8 max-w-lg mx-auto shadow-xs">
        <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mx-auto">
          <ShoppingBag className="w-8 h-8 text-muted-foreground" />
        </div>
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">{text}</p>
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
