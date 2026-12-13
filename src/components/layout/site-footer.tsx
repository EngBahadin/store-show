"use client";

import { Phone, MapPin, Clock, Mail } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { InstagramIcon } from "@/components/common/instagram-icon";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";
import { useStoreSettings } from "@/lib/store/store-settings";

export function SiteFooter() {
  const { href, locale } = useI18n();
  const { settings, instagramUrl } = useStoreSettings();

  return (
    <footer className="relative z-10 w-full bg-card border-t border-border text-foreground pt-10 pb-24 sm:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-8 border-b border-border">
          {/* Col 1: Brand Statement */}
          <div className="space-y-3">
            <Logo variant="wordmark" className="h-7 sm:h-8" />
            <p className="text-xs text-muted-foreground leading-relaxed max-w-sm">
              {site.tagline[locale]}
            </p>
          </div>

          {/* Col 2: Navigation Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              {locale === "ku" ? "بەشەکان" : locale === "ar" ? "الأقسام" : "Categories"}
            </h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <Link href={href("/shop?gender=men")} className="hover:text-foreground transition-colors">
                  {locale === "ku" ? "پیاوان" : locale === "ar" ? "رجالي" : "Men"}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?gender=women")} className="hover:text-foreground transition-colors">
                  {locale === "ku" ? "ژنان" : locale === "ar" ? "نسائي" : "Women"}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?category=running")} className="hover:text-foreground transition-colors">
                  {locale === "ku" ? "پێڵاوی ڕاکردن" : locale === "ar" ? "أحذية جري" : "Running"}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?sort=newest")} className="hover:text-foreground transition-colors">
                  {locale === "ku" ? "نوێهاتووەکان" : locale === "ar" ? "وصل حديثاً" : "New Arrivals"}
                </Link>
              </li>
              <li>
                <Link href={href("/shop?sale=true")} className="hover:text-foreground transition-colors text-[#E01B24] font-semibold">
                  {locale === "ku" ? "داشکاندنەکان" : locale === "ar" ? "التخفيضات" : "Sale Offers"}
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Contact & Visit */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              {locale === "ku" ? "پەیوەندی و سەردان" : locale === "ar" ? "التواصل والزيارة" : "Contact & Visit"}
            </h3>
            <div className="space-y-2.5 text-xs text-muted-foreground">
              {site.branches.map((branch) => (
                <a
                  key={branch.maps}
                  href={branch.maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2 hover:text-foreground transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-foreground" />
                  <span>
                    {branch.name[locale]} ·{" "}
                    {locale === "ku" ? "سلێمانی" : locale === "ar" ? "السليمانية" : "Sulaymaniyah"}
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
                className="flex items-center gap-2 hover:text-foreground transition-colors"
              >
                <InstagramIcon className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span dir="ltr">@{settings.instagram}</span>
              </a>
              <a
                href={`mailto:${settings.email}`}
                className="flex items-center gap-2 hover:text-foreground transition-colors"
              >
                <Mail className="w-3.5 h-3.5 shrink-0 text-foreground" />
                <span dir="ltr">{settings.email}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom copyright & seller link */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} RAVEN Sneakers. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href={href("/about")} className="hover:text-foreground transition-colors">
              {locale === "ku" ? "دەربارە" : locale === "ar" ? "من نحن" : "About"}
            </Link>
            <span>•</span>
            <Link href={href("/contact")} className="hover:text-foreground transition-colors">
              {locale === "ku" ? "پەیوەندی" : locale === "ar" ? "اتصل بنا" : "Contact"}
            </Link>
            <span>•</span>
            <Link href={href("/admin")} className="hover:text-foreground transition-colors">
              {locale === "ku" ? "داشبۆردی بەڕێوەبردن" : locale === "ar" ? "لوحة الإدارة" : "Seller Portal"}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
