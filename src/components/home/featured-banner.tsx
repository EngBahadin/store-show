"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  getBlur,
  isLifestylePhoto,
  productImage,
  type Product,
} from "@/data/products";
import { discountPercent, formatPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";

/** How long each slide holds before the banner advances itself. */
const AUTOPLAY_MS = 5000;

/**
 * The home page's opening banner: one wide slide per featured product, each
 * linking straight to that product.
 */
export function FeaturedBanner({ products }: { products: Product[] }) {
  const { t, locale, href, dir } = useI18n();
  const { priced } = useDiscountPricing();
  const { categories } = useCategories();
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // Hovering holds autoplay; taking control (swipe, dot, focus) ends it.
  const [hovering, setHovering] = useState(false);
  const [stopped, setStopped] = useState(false);

  const currency = locale === "en" ? "IQD" : "د.ع";

  const scrollTo = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track) return;
      // scrollLeft runs negative in RTL, so the sign comes from the locale.
      const sign = dir === "rtl" ? -1 : 1;
      track.scrollTo({
        left: sign * index * track.clientWidth,
        behavior: "smooth",
      });
    },
    [dir],
  );

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || !track.clientWidth) return;
    setActive(Math.round(Math.abs(track.scrollLeft) / track.clientWidth));
  }, []);

  useEffect(() => {
    if (hovering || stopped || products.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(
      () => scrollTo((active + 1) % products.length),
      AUTOPLAY_MS,
    );
    return () => clearInterval(id);
  }, [active, hovering, stopped, products.length, scrollTo]);

  if (products.length === 0) return null;

  return (
    <section
      data-home-section="featured-banner"
      aria-roledescription="carousel"
      aria-label={t("home.featuredTitle")}
      onPointerDown={() => setStopped(true)}
      onFocusCapture={() => setStopped(true)}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      className="space-y-3"
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none rounded-lg"
      >
        {products.map((listed, i) => {
          const product = priced(listed);
          const lifestyle = isLifestylePhoto(product);
          const blur = getBlur(product.image ?? product.slug);
          const discount =
            product.compareAt && product.compareAt > product.price
              ? discountPercent(product.price, product.compareAt)
              : null;
          const category =
            categories.find((c) => c.id === product.category)?.label[locale] ??
            "";

          return (
            <Link
              key={product.slug}
              href={href(`/product/${product.slug}`)}
              aria-hidden={i !== active}
              tabIndex={i === active ? undefined : -1}
              className="group relative flex-none w-full snap-center overflow-hidden rounded-lg border border-border bg-white dark:bg-card"
            >
              <div className="grid sm:grid-cols-2 items-center min-h-[340px] sm:min-h-[380px] lg:min-h-[420px]">
                <div className="relative order-1 sm:order-2 h-56 sm:h-full w-full">
                  <Image
                    src={productImage(product)}
                    alt={product.name}
                    fill
                    sizes="(max-width: 640px) 100vw, 50vw"
                    placeholder={blur ? "blur" : "empty"}
                    blurDataURL={blur}
                    priority={i === 0}
                    className={
                      lifestyle
                        ? "object-cover"
                        : "object-contain p-6 sm:p-10 transition-transform duration-300 group-hover:scale-105"
                    }
                  />
                </div>

                <div className="order-2 sm:order-1 flex flex-col items-start gap-3 p-6 sm:p-10 lg:p-14 text-foreground">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                      {t("home.featuredTitle")}
                    </span>
                    {category && (
                      <span className="rounded-lg bg-secondary px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground/80">
                        {category}
                      </span>
                    )}
                  </div>

                  <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black leading-tight tracking-tight line-clamp-2">
                    {product.name}
                  </h2>

                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xl sm:text-2xl font-extrabold">
                      {formatPrice(product.price, currency)}
                    </span>
                    {discount && product.compareAt && (
                      <>
                        <span className="text-sm text-muted-foreground line-through">
                          {formatPrice(product.compareAt, "").trim()}
                        </span>
                        <span className="rounded-lg bg-[#E01B24] px-2 py-0.5 text-[11px] font-bold text-white">
                          -{discount}%
                        </span>
                      </>
                    )}
                  </div>

                  <span className="mt-2 h-11 px-5 rounded-lg bg-[#E01B24] text-white font-bold text-sm inline-flex items-center gap-2 group-hover:opacity-90 transition-opacity">
                    {t("home.heroCta")}
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {products.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {products.map((p, i) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => {
                setStopped(true);
                scrollTo(i);
              }}
              aria-label={`${i + 1} / ${products.length}`}
              aria-current={i === active}
              className={`h-1.5 rounded-full transition-all ${
                i === active
                  ? "w-7 bg-foreground"
                  : "w-2.5 bg-foreground/25 hover:bg-foreground/40"
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
