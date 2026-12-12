"use client";

import {
  ArrowRight,
  MapPin,
  Ruler,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { ProductCard } from "@/components/commerce/product-card";
import { HomeShoeBackdrop } from "@/components/home/hero-shoe/hero-shoe";
import { catalogueDate, type Product } from "@/data/products";
import type { MessageKey } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { FALLBACK_BRAND, useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";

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
      <div className="flex items-end justify-between gap-4 rounded-lg border border-border/50 bg-background/58 dark:bg-background/46 backdrop-blur-md px-4 py-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground mt-1">{lead}</p>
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
          <div
            key={p.slug}
            className="rounded-lg border border-border/60 bg-card/68 dark:bg-card/56 backdrop-blur-md p-2 sm:p-2.5 shadow-xs transition-colors hover:bg-card/88 dark:hover:bg-card/74"
          >
            <ProductCard product={p} priority={i < 2} />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const { t, href, locale } = useI18n();
  const { products } = useSeller();
  const { priced } = useDiscountPricing();
  const { brands } = useBrands();
  const { categories: catalogCategories } = useCategories();
  const pageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);

  const featured = (() => {
    const list = products.filter((p) => p.featured);
    return (
      list.length
        ? list
        : [...products].sort((a, b) => b.popularity - a.popularity)
    ).slice(0, 4);
  })();
  const fresh = [...products].sort(newestFirst).slice(0, 4);
  // On sale by its own compare-at price or a running discount (the cards price them).
  const sale = products
    .filter((p) => {
      const shown = priced(p);
      return shown.compareAt && shown.compareAt > shown.price;
    })
    .slice(0, 4);

  // Categories as managed in Admin → Categories; built-ins keep their tagline.
  const categoryLeads: Record<string, MessageKey> = {
    running: "category.runningLead",
    lifestyle: "category.lifestyleLead",
    basketball: "category.basketballLead",
    skate: "category.skateLead",
    walking: "category.walkingLead",
  };
  const categoryLinks = catalogCategories.map((c) => ({
    id: c.id,
    label: c.label[locale],
    lead: categoryLeads[c.id] as MessageKey | undefined,
  }));

  const why = [
    { icon: ShieldCheck, title: "home.why1Title", body: "home.why1Body" },
    { icon: Store, title: "home.why2Title", body: "home.why2Body" },
    { icon: Truck, title: "home.why3Title", body: "home.why3Body" },
    { icon: Ruler, title: "home.why4Title", body: "home.why4Body" },
  ] as const;

  const brandCount = brands.filter((b) => b.id !== FALLBACK_BRAND).length;

  return (
    <>
      {/* Full-viewport scroll-driven 3D sneaker video backdrop behind all sections */}
      <HomeShoeBackdrop
        pageRef={pageRef}
        heroRef={heroRef}
        heroStageRef={heroStageRef}
      />

      <div
        ref={pageRef}
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 space-y-16 sm:space-y-24"
      >
        {/* Hero */}
        <section
          ref={heroRef}
          data-home-section="hero"
          className="relative isolate overflow-hidden rounded-lg border border-foreground/10 dark:border-white/12 bg-linear-to-b from-background/86 via-background/60 to-transparent lg:bg-linear-to-r lg:rtl:bg-linear-to-l lg:from-background/88 lg:via-background/52 lg:to-transparent dark:from-[#09090B]/90 dark:via-[#09090B]/62 dark:to-transparent lg:dark:from-[#09090B]/90 lg:dark:via-[#09090B]/52 lg:dark:to-transparent text-foreground px-6 py-12 sm:px-12 sm:py-16 lg:py-20 min-h-[460px] sm:min-h-[540px] lg:min-h-[580px] flex flex-col justify-center"
        >
          <div className="pointer-events-none absolute -end-24 -top-24 w-72 h-72 rounded-full bg-[#E01B24]/20 dark:bg-[#E01B24]/30 blur-3xl" />
          <div className="relative z-10 max-w-2xl space-y-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-foreground/60">
              {t("home.heroEyebrow")}
            </p>
            <h1 className="text-4xl sm:text-6xl font-black leading-[1.05] tracking-tight">
              {t("home.heroTitleA")}{" "}
              <span className="text-[#E01B24]">{t("home.heroTitleB")}</span>
            </h1>
            <p className="text-sm sm:text-base text-foreground/75 leading-relaxed max-w-lg">
              {t("home.heroLead")}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={href("/shop")}
                className="h-12 px-6 rounded-lg bg-[#E01B24] text-white font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity shadow-sm"
              >
                {t("home.heroCta")}
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </Link>
              <Link
                href={href("/contact")}
                className="h-12 px-6 rounded-lg border border-foreground/20 dark:border-white/25 bg-background/50 dark:bg-white/5 backdrop-blur-sm text-foreground font-bold text-sm inline-flex items-center gap-2 hover:bg-foreground/10 dark:hover:bg-white/10 transition-colors"
              >
                <MapPin className="w-4 h-4" />
                {t("home.heroCta2")}
              </Link>
            </div>
            <dl className="grid grid-cols-3 gap-4 pt-6 max-w-md">
              {[
                { value: `${products.length}+`, label: t("home.statPairs") },
                { value: String(brandCount), label: t("home.statBrands") },
                {
                  value: String(new Date(catalogueDate).getFullYear() - 2019),
                  label: t("home.statYears"),
                },
              ].map((s) => (
                <div key={s.label}>
                  <dt className="text-[10px] uppercase tracking-wider text-foreground/55">
                    {s.label}
                  </dt>
                  <dd className="text-2xl font-black">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {/* Responsive opening anchor slot where the 3D sneaker starts before lifting off on scroll */}
          <div
            ref={heroStageRef}
            aria-hidden="true"
            className="pointer-events-none relative mt-8 h-64 sm:h-80 md:h-88 lg:absolute lg:inset-y-0 lg:inset-e-4 lg:mt-0 lg:h-auto lg:w-[44%] xl:w-[46%]"
          />
        </section>

        <Section
          id="featured"
          title={t("home.featuredTitle")}
          lead={t("home.featuredLead")}
          viewAllHref={href("/shop")}
          products={featured}
        />

        {/* Categories */}
        <section data-home-section="categories" className="space-y-5">
          <div className="inline-flex items-center rounded-lg border border-border/50 bg-background/58 dark:bg-background/46 backdrop-blur-md px-4 py-2.5">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
              {t("home.categoriesTitle")}
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {categoryLinks.map((c) => (
              <Link
                key={c.id}
                href={href(`/shop?category=${c.id}`)}
                className="group p-4 rounded-lg border border-border/65 bg-card/58 dark:bg-card/48 backdrop-blur-md hover:bg-card/85 dark:hover:bg-card/72 hover:border-foreground transition-all shadow-xs"
              >
                <p className="text-sm font-bold text-foreground">
                  {c.label}
                </p>
                {c.lead && (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {t(c.lead)}
                  </p>
                )}
                <ArrowRight className="w-4 h-4 mt-3 text-muted-foreground group-hover:text-foreground transition-colors rtl:rotate-180" />
              </Link>
            ))}
          </div>
        </section>

        <Section
          id="new"
          title={t("home.newTitle")}
          lead={t("home.newLead")}
          viewAllHref={href("/new-arrivals")}
          products={fresh}
        />

        <Section
          id="sale"
          title={t("home.saleTitle")}
          lead={t("home.saleLead")}
          viewAllHref={href("/shop?sale=true")}
          products={sale}
        />

        {/* Why RAVEN */}
        <section data-home-section="why" className="space-y-5">
          <div className="inline-flex items-center rounded-lg border border-border/50 bg-background/58 dark:bg-background/46 backdrop-blur-md px-4 py-2.5">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
              {t("home.whyTitle")}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {why.map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="p-5 rounded-lg border border-border/65 bg-card/58 dark:bg-card/48 backdrop-blur-md space-y-2 shadow-xs"
              >
                <Icon className="w-5 h-5 text-[#E01B24]" />
                <p className="text-sm font-bold text-foreground">{t(title)}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {t(body)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Brands */}
        <section
          data-home-section="brands"
          className="space-y-5 py-6 sm:py-10 text-center"
        >
          <div className="inline-block rounded-lg border border-border/50 bg-background/58 dark:bg-background/46 backdrop-blur-md px-5 py-3 space-y-1.5">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
              {t("home.brandsTitle")}
            </h2>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {t("home.brandsLead")}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            {brands
              .filter((b) => b.id !== FALLBACK_BRAND)
              .map((b) => (
                <span
                  key={b.id}
                  className="px-4 py-2 rounded-lg border border-border/65 bg-card/62 dark:bg-card/52 backdrop-blur-md text-xs font-bold text-foreground shadow-xs"
                  dir="ltr"
                >
                  {b.name}
                </span>
              ))}
          </div>
        </section>

        {/* Visit */}
        <section
          data-home-section="visit"
          className="rounded-lg border border-border/65 bg-card/64 dark:bg-card/54 backdrop-blur-md p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xs"
        >
          <div className="space-y-2 max-w-lg">
            <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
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
              className="h-11 px-5 rounded-lg border border-border bg-background/55 backdrop-blur-sm text-foreground font-bold text-xs inline-flex items-center gap-1.5 hover:bg-secondary transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              {t("home.visitDirections")}
            </a>
          </div>
        </section>
      </div>
    </>
  );
}
