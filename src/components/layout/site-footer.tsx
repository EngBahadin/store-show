"use client";

import { Phone, MapPin, Clock, Mail } from "lucide-react";
import Link from "next/link";

import { LABEL } from "@/components/commerce/storefront-styles";
import { Logo } from "@/components/brand/logo";
import { InstagramIcon } from "@/components/common/instagram-icon";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { useStoreSettings } from "@/lib/store/store-settings";

export function SiteFooter() {
  const { href, locale, t } = useI18n();
  const { settings, instagramUrl } = useStoreSettings();

  return (
    <footer className="relative z-10 w-full border-t border-border bg-background pb-24 pt-12 text-foreground sm:py-16">
      <div className="container-raven">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10 pb-10 border-b border-border">
          {/* Col 1: Brand Statement */}
          <div className="space-y-3">
            <Logo variant="wordmark" className="h-7 sm:h-8" />
            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              {t("footer.tagline")}
            </p>
          </div>

          {/* Col 2: Navigation Links */}
          <div className="space-y-3">
            <h3 className={LABEL}>
              {t("footer.categories")}
            </h3>
            <ul className={`${LABEL} space-y-2.5`}>
              <li>
                <Link href={href("/shop?gender=men")} className="hover:underline underline-offset-4">
                  {t("common.men")}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?gender=women")} className="hover:underline underline-offset-4">
                  {t("common.women")}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?category=running")} className="hover:underline underline-offset-4">
                  {t("category.running")}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?sort=newest")} className="hover:underline underline-offset-4">
                  {t("nav.new")}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?sale=true")} className="hover:underline underline-offset-4">
                  {t("nav.sale")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Contact & Visit */}
          <div className="space-y-3">
            <h3 className={LABEL}>
              {t("footer.contactVisit")}
            </h3>
            <div className="space-y-2.5 text-sm text-muted-foreground">
              {site.branches.map((branch) => (
                <a
                  key={branch.maps}
                  href={branch.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2 hover:underline underline-offset-4"
                >
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-foreground" />
                  <span>
                    {branch.name[locale]} ·{" "}
                    {t("footer.city")}
                  </span>
                </a>
              ))}
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span>{settings.hours[locale]}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span dir="ltr">{settings.phone}</span>
              </div>
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:underline underline-offset-4"
              >
                <InstagramIcon className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span dir="ltr">@{settings.instagram}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="flex items-center gap-2 hover:underline underline-offset-4"
              >
                <Mail className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span dir="ltr">{settings.email}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom copyright & seller link */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} {site.name}. {t("footer.legal")}</p>
          <div className={`${LABEL} flex flex-wrap justify-center gap-x-4 gap-y-2`}>
            <Link href={href("/about")} className="hover:underline underline-offset-4">
              {t("nav.about")}
            </Link>
            <span>•</span>
            <Link href={href("/contact")} className="hover:underline underline-offset-4">
              {t("nav.contact")}
            </Link>
            <span>•</span>
            <Link href={href("/admin")} className="hover:underline underline-offset-4">
              {t("footer.seller")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
