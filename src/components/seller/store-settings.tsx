"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { WhatsAppIcon } from "@/components/common/floating-whatsapp";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { site } from "@/lib/site";

const languages: { value: Locale; label: string }[] = [
  { value: "ku", label: "کوردی" },
  { value: "ar", label: "العربية" },
  { value: "en", label: "English" },
];

export function StoreSettings() {
  const { locale } = useI18n();
  const router = useRouter();
  const t = (ku: string, en: string, ar = en) => (locale === "ku" ? ku : locale === "ar" ? ar : en);

  const switchLocale = (newLocale: Locale) => {
    try {
      localStorage.setItem("raven.locale", newLocale);
    } catch {
      // Private mode / blocked site-data: the switch still works, it just
      // won't be remembered by the root language gate.
    }
    router.push(`/${newLocale}/admin/settings/`);
  };

  // Read-only for now: the real values live in src/lib/site.ts.
  const rows: { label: ReactNode; value: ReactNode }[] = [
    {
      label: t("ناوی فرۆشگا", "Store name", "اسم المتجر"),
      value: <span className="font-mono text-sm font-bold tracking-wider">{site.name}</span>,
    },
    {
      label: t("لۆگۆ", "Logo", "الشعار"),
      value: (
        <div className="relative grid size-10 place-items-center rounded-lg border bg-muted p-1.5 invert dark:invert-0">
          <Image src="/brand/raven-mark-white.png" alt="Logo" width={28} height={28} className="object-contain" />
        </div>
      ),
    },
    {
      label: (
        <span className="flex items-center gap-2">
          <WhatsAppIcon className="size-3.5 fill-[#25D366]" />
          {t("ژمارەی واتسئاپ", "WhatsApp number", "رقم واتساب")}
        </span>
      ),
      value: (
        <span className="font-mono text-xs font-semibold" dir="ltr">
          {site.phone}
        </span>
      ),
    },
    {
      label: t("ناونیشان", "Address", "العنوان"),
      value: <span className="max-w-[220px] truncate text-end text-xs">{site.address[locale]}</span>,
    },
  ];

  return (
    <Card className="max-w-2xl">
      <CardHeader className="border-b">
        <CardTitle className="font-semibold">{t("زانیاری فرۆشگا", "Store details", "بيانات المتجر")}</CardTitle>
        <CardDescription className="text-xs">
          {t("ئەم زانیاریانە لە src/lib/site.ts دێن.", "These values come from src/lib/site.ts.", "هذه القيم من src/lib/site.ts.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-0">
        {rows.map((row, i) => (
          <div key={i}>
            <div className="flex min-h-12 items-center justify-between gap-4 py-2">
              <span className="text-xs text-muted-foreground">{row.label}</span>
              {row.value}
            </div>
            <Separator />
          </div>
        ))}
        <div className="flex min-h-12 items-center justify-between gap-4 pt-2">
          <span className="text-xs text-muted-foreground">{t("زمان", "Language", "اللغة")}</span>
          <Select
            items={languages}
            value={locale}
            onValueChange={(v) => v && v !== locale && switchLocale(v as Locale)}
          >
            <SelectTrigger aria-label={t("زمان", "Language", "اللغة")} className="min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {languages.map((l) => (
                <SelectItem key={l.value} value={l.value}>
                  {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
