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
import { HeroShoe } from "@/components/home/hero-shoe/hero-shoe";
import { PromoCarousel } from "@/components/commerce/promo-carousel";
import { brands, catalogueDate, type Product } from "@/data/products";
import type { MessageKey } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";

const newestFirst = (a: Product, b: Product) =>
  new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();

function Section({
  title,
  lead,
  viewAllHref,
  products,
}: {
  title: string;
  lead: string;
  viewAllHref: string;
  products: Product[];
}) {
  const { t } = useI18n();
  if (products.length === 0) return null;
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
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
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
        {products.map((p, i) => (
          <ProductCard key={p.slug} product={p} priority={i < 2} />
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const { t, href } = useI18n();
  const { products } = useSeller();
  const heroRef = useRef<HTMLElement>(null);

  const featured = (() => {
    const list = products.filter((p) => p.featured);
    return (
      list.length
        ? list
        : [...products].sort((a, b) => b.popularity - a.popularity)
    ).slice(0, 4);
  })();
  const fresh = [...products].sort(newestFirst).slice(0, 4);
  const sale = products
    .filter((p) => p.compareAt && p.compareAt > p.price)
    .slice(0, 4);

  const categoryLinks: { id: string; label: MessageKey; lead: MessageKey }[] = [
    { id: "running", label: "category.running", lead: "category.runningLead" },
    {
      id: "lifestyle",
      label: "category.lifestyle",
      lead: "category.lifestyleLead",
    },
    {
      id: "basketball",
      label: "category.basketball",
      lead: "category.basketballLead",
    },
    { id: "skate", label: "category.skate", lead: "category.skateLead" },
    { id: "walking", label: "category.walking", lead: "category.walkingLead" },
  ];

  const why = [
    { icon: ShieldCheck, title: "home.why1Title", body: "home.why1Body" },
    { icon: Store, title: "home.why2Title", body: "home.why2Body" },
    { icon: Truck, title: "home.why3Title", body: "home.why3Body" },
    { icon: Ruler, title: "home.why4Title", body: "home.why4Body" },
  ] as const;

  const brandCount = brands.filter((b) => b.id !== "other").length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 space-y-12 sm:space-y-16">
      {/* Hero */}
      <section
        ref={heroRef}
        className="relative isolate overflow-hidden rounded-3xl bg-[#0B0B0C] text-white px-6 py-12 sm:px-12 sm:py-20"
      >
        <div className="absolute -end-24 -top-24 w-72 h-72 rounded-full bg-[#E01B24]/30 blur-3xl" />
        <div className="relative z-10 max-w-2xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">
            {t("home.heroEyebrow")}
          </p>
          <h1 className="text-4xl sm:text-6xl font-black leading-[1.05] tracking-tight">
            {t("home.heroTitleA")}{" "}
            <span className="text-[#E01B24]">{t("home.heroTitleB")}</span>
          </h1>
          <p className="text-sm sm:text-base text-white/70 leading-relaxed max-w-lg">
            {t("home.heroLead")}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={href("/shop")}
              className="h-12 px-6 rounded-full bg-[#E01B24] text-white font-bold text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              {t("home.heroCta")}
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </Link>
            <Link
              href={href("/contact")}
              className="h-12 px-6 rounded-full border border-white/25 text-white font-bold text-sm inline-flex items-center gap-2 hover:bg-white/10 transition-colors"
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
                <dt className="text-[10px] uppercase tracking-wider text-white/50">
                  {s.label}
                </dt>
                <dd className="text-2xl font-black">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <HeroShoe heroRef={heroRef} />
      </section>

      <Section
        title={t("home.featuredTitle")}
        lead={t("home.featuredLead")}
        viewAllHref={href("/shop")}
        products={featured}
      />

      {/* Categories */}
      <section className="space-y-4">
        <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
          {t("home.categoriesTitle")}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {categoryLinks.map((c) => (
            <Link
              key={c.id}
              href={href(`/shop?category=${c.id}`)}
              className="group p-4 rounded-2xl border border-border bg-card hover:border-foreground transition-colors"
            >
              <p className="text-sm font-bold text-foreground">{t(c.label)}</p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {t(c.lead)}
              </p>
              <ArrowRight className="w-4 h-4 mt-3 text-muted-foreground group-hover:text-foreground transition-colors rtl:rotate-180" />
            </Link>
          ))}
        </div>
      </section>

      <Section
        title={t("home.newTitle")}
        lead={t("home.newLead")}
        viewAllHref={href("/new-arrivals")}
        products={fresh}
      />

      <Section
        title={t("home.saleTitle")}
        lead={t("home.saleLead")}
        viewAllHref={href("/shop?sale=true")}
        products={sale}
      />

      {/* Why RAVEN */}
      <section className="space-y-4">
        <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
          {t("home.whyTitle")}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {why.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="p-5 rounded-2xl border border-border bg-card space-y-2"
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
      <section className="space-y-4 text-center">
        <h2 className="text-lg sm:text-xl font-extrabold text-foreground">
          {t("home.brandsTitle")}
        </h2>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          {t("home.brandsLead")}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {brands
            .filter((b) => b.id !== "other")
            .map((b) => (
              <span
                key={b.id}
                className="px-4 py-2 rounded-full border border-border bg-card text-xs font-bold text-foreground"
                dir="ltr"
              >
                {b.name}
              </span>
            ))}
        </div>
      </section>

      {/* Visit */}
      <section className="rounded-3xl border border-border bg-card p-6 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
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
            className="h-11 px-5 rounded-full bg-primary text-primary-foreground font-bold text-xs inline-flex items-center hover:opacity-90 transition-opacity"
          >
            {t("home.visitCta")}
          </Link>
          <a
            href={site.branches[0].maps}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-full border border-border text-foreground font-bold text-xs inline-flex items-center gap-1.5 hover:bg-secondary transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" />
            {t("home.visitDirections")}
          </a>
        </div>
      </section>
    </div>
  );
}
