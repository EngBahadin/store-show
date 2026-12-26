"use client";

import { ArrowRight, BadgeCheck, Package, RefreshCw, Ruler } from "lucide-react";
import Link from "next/link";

import { HEADING, LABEL, PAGE, PRIMARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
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
    <div className={`${PAGE} space-y-16 sm:space-y-24`}>
      {/* Header */}
      <header className="space-y-5">
        <div className="flex">
          <Logo variant="wordmark" className="h-12 w-40" />
        </div>
        <h1 className={HEADING}>{t("about.title")}</h1>
        <p className="text-sm text-muted-foreground max-w-xl leading-relaxed">
          {t("about.lead")}
        </p>
      </header>

      {/* Story */}
      <section className="grid md:grid-cols-12 gap-6 items-start border-t border-border pt-10 sm:pt-14">
        <h2 className={`${HEADING} md:col-span-5`}>{t("about.storyTitle")}</h2>
        <div className="md:col-span-7 space-y-4 text-sm text-muted-foreground leading-relaxed">
          <p>{t("about.storyBody")}</p>
          <p>{t("about.storyBody2")}</p>
        </div>
      </section>

      {/* Values */}
      <section className="space-y-7 border-t border-border pt-10 sm:pt-14">
        <h2 className={HEADING}>{t("about.valuesTitle")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4">
          {values.map(({ icon: Icon, title, body }) => (
            <div key={title} className="space-y-3 border-t border-border py-5">
              <Icon className="w-5 h-5 text-foreground" />
              <p className={LABEL}>{t(title)}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{t(body)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Branches */}
      <section className="space-y-7 border-t border-border pt-10 sm:pt-14">
        <h2 className={HEADING}>{t("contact.visitTitle")}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-4">
          {site.branches.map((b) => (
            <a
              key={b.id}
              href={b.maps}
              target="_blank"
              rel="noopener noreferrer"
              className="group block space-y-2 border-t border-border py-5"
            >
              <p className={TEXT_LINK}>{b.name[locale]} <ArrowRight className="size-3.5 rtl:rotate-180" /></p>
              <p className="text-sm text-muted-foreground mt-1">{settings.address[locale]}</p>
              <p className="text-sm text-muted-foreground">{settings.hours[locale]}</p>
            </a>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="space-y-4 border-t border-border pt-10 sm:pt-14">
        <h2 className={HEADING}>{t("about.ctaTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("about.ctaLead")}</p>
        <Link
          href={href("/contact")}
          className={`${PRIMARY} sm:max-w-xs`}
        >
          {t("about.cta")}
        </Link>
      </section>
    </div>
  );
}
