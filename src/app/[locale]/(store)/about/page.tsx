"use client";

import { BadgeCheck, Package, RefreshCw, Ruler } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { useStoreSettings } from "@/lib/store/store-settings";

export default function AboutPage() {
  const { t, href, locale } = useI18n();
  const { settings } = useStoreSettings();

  const values = [
    { icon: BadgeCheck, title: "about.v1Title", body: "about.v1Body" },
    { icon: Ruler, title: "about.v2Title", body: "about.v2Body" },
    { icon: Package, title: "about.v3Title", body: "about.v3Body" },
    { icon: RefreshCw, title: "about.v4Title", body: "about.v4Body" },
  ] as const;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-12 text-foreground">
      {/* Header */}
      <header className="text-center space-y-4">
        <div className="flex justify-center">
          <Logo variant="wordmark" className="h-12 w-40" />
        </div>
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight">{t("about.title")}</h1>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
          {t("about.lead")}
        </p>
      </header>

      {/* Story */}
      <section className="grid md:grid-cols-12 gap-6 items-start">
        <h2 className="md:col-span-4 text-lg font-extrabold">{t("about.storyTitle")}</h2>
        <div className="md:col-span-8 space-y-4 text-sm text-muted-foreground leading-relaxed">
          <p>{t("about.storyBody")}</p>
          <p>{t("about.storyBody2")}</p>
        </div>
      </section>

      {/* Values */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold">{t("about.valuesTitle")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {values.map(({ icon: Icon, title, body }) => (
            <div key={title} className="p-5 rounded-lg border border-border bg-card space-y-2">
              <Icon className="w-5 h-5 text-[#E01B24]" />
              <p className="text-sm font-bold">{t(title)}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{t(body)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Branches */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold">{t("contact.visitTitle")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {site.branches.map((b) => (
            <a
              key={b.id}
              href={b.maps}
              target="_blank"
              rel="noopener noreferrer"
              className="p-5 rounded-lg border border-border bg-card hover:border-foreground transition-colors"
            >
              <p className="text-sm font-bold">{b.name[locale]}</p>
              <p className="text-xs text-muted-foreground mt-1">{settings.address[locale]}</p>
              <p className="text-xs text-muted-foreground">{settings.hours[locale]}</p>
            </a>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="rounded-lg bg-[#0B0B0C] text-white p-8 text-center space-y-3">
        <h2 className="text-xl font-extrabold">{t("about.ctaTitle")}</h2>
        <p className="text-xs text-white/70">{t("about.ctaLead")}</p>
        <Link
          href={href("/contact")}
          className="inline-flex h-11 px-6 mt-2 rounded-lg bg-[#E01B24] text-white font-bold text-sm items-center hover:opacity-90 transition-opacity"
        >
          {t("about.cta")}
        </Link>
      </section>
    </div>
  );
}
