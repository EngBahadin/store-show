"use client";

import {
  ArrowRight,
  Camera,
  Footprints,
  MapPin,
  MessageCircle,
  Plus,
  Ruler,
  ShieldCheck,
  Truck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { BrandMark, brandMarkKind } from "@/components/brand/brand-mark";
import { ProductCard } from "@/components/commerce/product-card";
import { FeaturedBanner } from "@/components/home/featured-banner";
import {
  getBlur,
  isLifestylePhoto,
  productImage,
  type Gender,
  type Product,
} from "@/data/products";
import { formatSize } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { FALLBACK_BRAND, useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { productPath } from "@/lib/store/variants";
import {
  hasSizeInStock,
  priceBandLabel,
  PRICE_BANDS,
  SHOP_SIZES,
} from "@/lib/store/shop-filter";

/**
 * Optional cover photo per "Shop for" tile, like CATEGORY_COVERS: a public
 * path such as "/genders/men.webp". Without one, the tile shows the
 * GENDER_PICKS product, else the most popular studio shot for that group.
 */
const GENDER_COVERS: Partial<Record<"men" | "women" | "kids", string>> = {};

/** Without a cover: this product's studio shot (catalogue slug) is shown. */
const GENDER_PICKS: Partial<Record<"men" | "women" | "kids", string>> = {
  men: "nike-air-max-tavas-red",
  women: "adidas-superstar-pink",
};

const GENDER_TILES = [
  { id: "men", label: "common.men" },
  { id: "women", label: "common.women" },
  { id: "kids", label: "common.kids" },
] as const satisfies readonly { id: Gender; label: MessageKey }[];

/** The four promises under the banner (they replace the old "Why Lodestar" block). */
const TRUST = [
  { icon: ShieldCheck, label: "home.trustAuthentic" },
  { icon: Footprints, label: "home.trustTry" },
  { icon: Truck, label: "home.trustDelivery" },
  { icon: Ruler, label: "home.trustSizes" },
] as const satisfies readonly { icon: unknown; label: MessageKey }[];

const FAQ = [1, 2, 3, 4, 5] as const;

const CATEGORY_COVERS: Record<string, string> = {
  running: "/categories/running-footwear.webp",
  lifestyle: "/categories/lifestyle-footwear.webp",
  basketball: "/categories/basketball-footwear.webp",
  skate: "/categories/skate-footwear.webp",
  walking: "/categories/walking-footwear.webp",
};

/**
 * Home section titles: big, heavy and (in English) condensed, sports-campaign
 * style. Kurdish and Arabic fonts have no condensed width, so there the
 * stretch is ignored and they are simply larger and bolder.
 */
const HEADING =
  "font-heading text-3xl sm:text-5xl font-black leading-[0.95] font-stretch-condensed [word-spacing:0.15em] text-foreground";

const newestFirst = (a: Product, b: Product) =>
  new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();

function Section({
  id,
  title,
  lead,
  viewAllHref,
  products,
}: {
  id: string;
  title: string;
  lead: string;
  viewAllHref: string;
  products: Product[];
}) {
  const { t } = useI18n();
  if (products.length === 0) return null;
  return (
    <section data-home-section={id} className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className={HEADING}>
            {title}
          </h2>
          <p className="text-sm text-muted-foreground mt-2">{lead}</p>
        </div>
        <Link
          href={viewAllHref}
          className="shrink-0 text-xs font-bold text-foreground inline-flex items-center gap-1 hover:underline"
        >
          {t("home.viewAll")}
          <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
        </Link>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
        {products.map((p, i) => (
          <ProductCard key={p.slug} product={p} priority={i < 2} />
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const { t, href, locale, price } = useI18n();
  const { settings } = useStoreSettings();
  const { products } = useSeller();
  const { priced } = useDiscountPricing();
  const { brands } = useBrands();
  const { categories: catalogCategories } = useCategories();

  const featured = (() => {
    const list = products.filter((p) => p.featured);
    return (
      list.length
        ? list
        : [...products].sort((a, b) => b.popularity - a.popularity)
    ).slice(0, 6);
  })();
  const fresh = [...products].sort(newestFirst).slice(0, 4);
  // On sale by its own compare-at price or a running discount (the cards price them).
  const sale = products
    .filter((p) => {
      const shown = priced(p);
      return shown.compareAt && shown.compareAt > shown.price;
    })
    .slice(0, 4);

  const categoryLinks = catalogCategories.map((c) => {
    const cover = CATEGORY_COVERS[c.id];
    const first = cover ? undefined : products.find((p) => p.category === c.id);
    return {
      id: c.id,
      label: c.label[locale],
      image: cover ?? (first ? productImage(first) : null),
      blur: first ? getBlur(first.image ?? first.slug) : undefined,
    };
  });

  const byPopularity = [...products].sort((a, b) => b.popularity - a.popularity);
  const best = byPopularity.slice(0, 4);

  // Unisex pairs count for Men and Women (as in the shop's filter); Kids only
  // shows once something made for kids is in stock.
  const genderTiles = GENDER_TILES.flatMap((g) => {
    const fits = (p: Product) =>
      p.gender === g.id || (g.id !== "kids" && p.gender === "unisex");
    if (!products.some(fits)) return [];
    const cover = GENDER_COVERS[g.id];
    const pick =
      products.find((p) => p.slug === GENDER_PICKS[g.id]) ??
      byPopularity.find((p) => p.gender === g.id && !isLifestylePhoto(p)) ??
      byPopularity.find((p) => fits(p) && !isLifestylePhoto(p));
    return [
      {
        ...g,
        image: cover ?? (pick ? productImage(pick) : null),
        studio: !cover,
      },
    ];
  });

  // Sizes and price bands that would actually find something.
  const sizesInStock = SHOP_SIZES.filter((s) =>
    products.some((p) => hasSizeInStock(p, s)),
  );
  const bandsInStock = PRICE_BANDS.filter((b) =>
    products.some((p) => {
      const pays = priced(p).price;
      return pays >= b.min && pays <= b.max;
    }),
  );

  // Photos taken in the store (the "lifestyle" shots), newest first.
  const shelfShots = [...products]
    .filter((p) => isLifestylePhoto(p))
    .sort(newestFirst)
    .slice(0, 6);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 space-y-16 sm:space-y-24">
      <div className="space-y-4">
        <FeaturedBanner products={featured} />

        {/* Trust strip */}
        <ul
          data-home-section="trust"
          className="grid grid-cols-2 lg:grid-cols-4 bg-foreground text-background"
        >
          {TRUST.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center justify-center gap-2 px-3 py-3 text-xs sm:text-sm font-bold text-center"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {t(label)}
            </li>
          ))}
        </ul>
      </div>

      {/* Categories */}
      <section data-home-section="categories" className="space-y-3">
        <h2 className="font-heading text-3xl sm:text-4xl font-extrabold font-stretch-condensed leading-none">
          {t("home.categoriesTitle")}
        </h2>
        <div className="-mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain px-4 scroll-px-4 scrollbar-none sm:mx-0 sm:px-0 sm:scroll-px-0">
          {categoryLinks.map((c) => (
            <Link
              key={c.id}
              href={href(`/shop?category=${c.id}`)}
              className="group relative isolate block h-32 shrink-0 basis-[clamp(9rem,44vw,11rem)] snap-start overflow-hidden bg-secondary focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white sm:h-36 md:basis-[calc((100%_-_2.5rem)/5)] lg:h-44"
            >
              {c.image && (
                <Image
                  src={c.image}
                  alt=""
                  fill
                  sizes="(min-width: 1280px) 236px, (min-width: 768px) 20vw, 176px"
                  placeholder={c.blur ? "blur" : "empty"}
                  blurDataURL={c.blur}
                  className={`object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105 ${
                    c.id === "running" ? "object-[73%_62%]" : "object-[center_64%]"
                  }`}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-black/90 via-black/50 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 flex min-h-11 items-end justify-between gap-2 px-2.5 pb-2.5 text-white sm:px-3 sm:pb-3">
                <span className="min-w-0 line-clamp-2 text-base lg:text-lg font-medium leading-tight [overflow-wrap:anywhere]">
                  {c.label}
                </span>
                <span
                  aria-hidden="true"
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-black"
                >
                  <ArrowRight className="size-3 rtl:rotate-180" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <Section
        id="new"
        title={t("home.newTitle")}
        lead={t("home.newLead")}
        viewAllHref={href("/shop?sort=newest")}
        products={fresh}
      />

      <Section
        id="best"
        title={t("home.bestTitle")}
        lead={t("home.bestLead")}
        viewAllHref={href("/shop?sort=popular")}
        products={best}
      />

      {/* Shop for: men / women / kids */}
      {genderTiles.length > 0 && (
        <section data-home-section="gender" className="space-y-5">
          <h2 className={HEADING}>{t("home.genderTitle")}</h2>
          <div
            className={`grid gap-3 sm:gap-4 ${
              genderTiles.length === 3 ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            {genderTiles.map((g) => (
              <Link
                key={g.id}
                href={href(`/shop?gender=${g.id}`)}
                className="group relative block aspect-4/5 sm:aspect-4/3 overflow-hidden bg-secondary dark:bg-card"
              >
                {g.image && (
                  <Image
                    src={g.image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 50vw, 33vw"
                    className={`transition-transform duration-500 group-hover:scale-105 ${
                      g.studio
                        ? "object-contain p-6 sm:p-12 mix-blend-multiply dark:mix-blend-normal"
                        : "object-cover"
                    }`}
                  />
                )}
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 sm:p-6">
                  <span
                    className={`font-heading text-2xl sm:text-5xl font-black uppercase leading-none font-stretch-condensed ${
                      g.studio ? "text-foreground" : "text-white"
                    }`}
                  >
                    {t(g.label)}
                  </span>
                  <span className="grid size-8 sm:size-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform group-hover:scale-110">
                    <ArrowRight className="size-4 rtl:rotate-180" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <Section
        id="sale"
        title={t("home.saleTitle")}
        lead={t("home.saleLead")}
        viewAllHref={href("/shop?sale=true")}
        products={sale}
      />

      {/* Find your pair: by size and by price */}
      <section data-home-section="find" className="space-y-8">
        <h2 className={HEADING}>{t("home.findTitle")}</h2>

        {sizesInStock.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-bold text-foreground">{t("home.findSize")}</p>
            <div className="flex flex-wrap gap-2" dir="ltr">
              {sizesInStock.map((s) => (
                <Link
                  key={s}
                  href={href(`/shop?size=${s}`)}
                  className="h-12 min-w-12 px-3 grid place-items-center border border-border text-sm font-extrabold tabular-nums text-foreground hover:bg-foreground hover:text-background hover:border-foreground transition-colors"
                >
                  {formatSize(s)}
                </Link>
              ))}
            </div>
          </div>
        )}

        {bandsInStock.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-bold text-foreground">{t("home.findPrice")}</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {bandsInStock.map((b) => (
                <Link
                  key={b.id}
                  href={href(`/shop?price=${b.id}`)}
                  className="group flex items-center justify-between gap-3 bg-secondary dark:bg-card px-5 py-5 sm:py-7 hover:bg-foreground hover:text-background transition-colors"
                >
                  <span className="font-heading text-xl sm:text-2xl font-black leading-tight font-stretch-condensed">
                    {priceBandLabel(b.id, t, price)}
                  </span>
                  <ArrowRight className="size-5 shrink-0 rtl:rotate-180" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Brands: title first, then the logos moving sideways in a loop */}
      <section data-home-section="brands" className="space-y-8">
        <div>
          <h2 className={HEADING}>{t("home.brandsTitle")}</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xl">
            {t("home.brandsLead")}
          </p>
        </div>
        {(() => {
          const shown = brands.filter((b) => b.id !== FALLBACK_BRAND);
          if (shown.length === 0) return null;
          // One run holds the brands three times so it is always wider than
          // the screen; the track holds two runs and slides by exactly one
          // (-50%), which makes the loop seamless. Only the first copy of each
          // logo is a real link for keyboards and screen readers.
          const run = [...shown, ...shown, ...shown];
          const track = [...run, ...run];
          return (
            <div
              dir="ltr"
              className="group/marquee -mx-4 sm:mx-0 overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] motion-reduce:overflow-x-auto"
            >
              {/* Laid out left to right in every language; Kurdish and
                  Arabic run the loop backwards, so logos move rightwards. */}
              <div
                className="flex w-max items-center animate-marquee rtl:[animation-direction:reverse] group-hover/marquee:[animation-play-state:paused] group-focus-within/marquee:[animation-play-state:paused] motion-reduce:animate-none"
              >
                {track.map((b, i) => {
                  const copy = i >= shown.length;
                  const kind = brandMarkKind(b.id, b.image);
                  return (
                    <Link
                      key={`${b.id}-${i}`}
                      href={href(`/shop?brand=${b.id}`)}
                      aria-label={copy ? undefined : b.name}
                      aria-hidden={copy || undefined}
                      tabIndex={copy ? -1 : undefined}
                      title={b.name}
                      className="flex h-14 shrink-0 items-center px-8 sm:px-12 text-foreground/55 hover:text-foreground transition-colors"
                    >
                      {kind === "path" ? (
                        <BrandMark brand={b.id} className="size-11 sm:size-14" />
                      ) : kind === "image" ? (
                        <BrandMark brand={b.id} image={b.image} className="h-6 sm:h-7" />
                      ) : (
                        <span className="font-heading text-xl font-black uppercase whitespace-nowrap font-stretch-condensed">
                          {b.name}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </section>

      {/* On our shelves: the in-store photos */}
      {shelfShots.length > 0 && (
        <section data-home-section="shelves" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className={HEADING}>{t("home.shopFloorTitle")}</h2>
              <p className="text-sm text-muted-foreground mt-2">
                {t("home.shopFloorLead")}
              </p>
            </div>
            <a
              href={site.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-xs font-bold text-foreground inline-flex items-center gap-1.5 hover:underline"
              dir="ltr"
            >
              <Camera className="size-3.5" />
              {t("home.shopFloorCta", { handle: site.instagram.handle })}
            </a>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
            {shelfShots.map((p) => {
              const blur = getBlur(p.image ?? p.slug);
              return (
                <Link
                  key={p.slug}
                  href={href(productPath(p, products))}
                  aria-label={p.name}
                  className="group relative block aspect-square overflow-hidden bg-secondary"
                >
                  <Image
                    src={productImage(p)}
                    alt={p.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 33vw"
                    placeholder={blur ? "blur" : "empty"}
                    blurDataURL={blur}
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Questions */}
      <section
        data-home-section="faq"
        className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-16"
      >
        <h2 className={HEADING}>{t("home.faqTitle")}</h2>
        <div className="border-t border-foreground">
          {FAQ.map((n) => (
            <details key={n} className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-sm sm:text-base font-bold text-foreground [&::-webkit-details-marker]:hidden">
                {t(`home.faq${n}Q` as MessageKey)}
                <Plus
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform group-open:rotate-45"
                />
              </summary>
              <p className="pb-5 -mt-1 text-sm text-muted-foreground leading-relaxed max-w-2xl">
                {t(`home.faq${n}A` as MessageKey, {
                  free: price(settings.freeDeliveryFrom),
                  fee: price(settings.deliveryFee),
                })}
              </p>
            </details>
          ))}
        </div>
      </section>

      {/* New drops, first */}
      <section
        data-home-section="alerts"
        className="bg-foreground text-background px-6 py-10 sm:px-12 sm:py-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="space-y-3 max-w-xl">
          <h2 className={`${HEADING} text-background!`}>{t("home.alertsTitle")}</h2>
          <p className="text-sm text-background/70 leading-relaxed">
            {t("home.alertsLead")}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={site.instagram.url}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-lg bg-background text-foreground font-bold text-xs inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
          >
            <Camera className="size-4" />
            {t("home.alertsInstagram")}
          </a>
          <a
            href={`https://wa.me/${site.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-lg border border-background/40 text-background font-bold text-xs inline-flex items-center gap-2 hover:bg-background/10 transition-colors"
          >
            <MessageCircle className="size-4" />
            {t("home.alertsWhatsapp")}
          </a>
        </div>
      </section>

      {/* Visit */}
      <section
        data-home-section="visit"
        className="rounded-lg bg-card p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
      >
        <div className="space-y-2 max-w-lg">
          <h2 className={HEADING}>
            {t("home.visitTitle")}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {t("home.visitLead")}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={href("/contact")}
            className="h-11 px-5 rounded-lg bg-primary text-primary-foreground font-bold text-xs inline-flex items-center hover:opacity-90 transition-opacity"
          >
            {t("home.visitCta")}
          </Link>
          <a
            href={site.branches[0].maps}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-lg border border-border bg-background text-foreground font-bold text-xs inline-flex items-center gap-1.5 hover:bg-secondary transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" />
            {t("home.visitDirections")}
          </a>
        </div>
      </section>
    </div>
  );
}
