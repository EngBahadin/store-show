"use client";

import { Check, Globe } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { LABEL } from "@/components/commerce/storefront-styles";
import { locales, type Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";

export function LanguageSwitcher({
  className = "",
  showIcon = true,
  storefront = false,
}: {
  className?: string;
  /** Set false to drop the globe icon and show just the language code (used in the nav bar). */
  showIcon?: boolean;
  storefront?: boolean;
}) {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = useState(false);

  const code = locale === "ku" ? "KU" : locale === "ar" ? "AR" : "EN";

  const switchLocale = (targetLocale: Locale) => {
    if (targetLocale === locale) {
      setSheetOpen(false);
      return;
    }

    try {
      localStorage.setItem("raven.locale", targetLocale);
    } catch {
      // ignore
    }

    // Replace current locale segment in pathname e.g. /ku/product/x -> /en/product/x
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length > 0 && locales.includes(segments[0] as Locale)) {
      segments[0] = targetLocale;
    } else {
      segments.unshift(targetLocale);
    }

    const search = typeof window !== "undefined" ? window.location.search : "";
    const newPath = `/${segments.join("/")}${segments.length > 0 ? "/" : ""}${search}`;
    setSheetOpen(false);
    router.push(newPath);
  };

  const languages: { id: Locale; label: string }[] = [
    { id: "ku", label: t("lang.ku") },
    { id: "ar", label: t("lang.ar") },
    { id: "en", label: t("lang.en") },
  ];

  const trigger = `${LABEL} flex h-9 cursor-pointer items-center gap-1.5 border border-foreground px-2 text-foreground hover:bg-foreground hover:text-background`;

  return (
    <>
      {/* 1. Mobile Trigger (opens bottom sheet) */}
      <div className="sm:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={storefront ? t("lang.change") : "Change language"}
          className={`${storefront ? trigger : "flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-foreground hover:bg-secondary"} transition-colors ${className}`}
        >
          {showIcon && <Globe className="w-3.5 h-3.5" />}
          <span>{showIcon && locale !== "en" ? t(`lang.${locale}`) : code}</span>
        </button>

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent
            side="bottom"
            className={`mx-auto max-w-md border-t border-border p-0 ${storefront ? "gap-0 bg-background text-foreground [&_[data-slot=sheet-close]]:rounded-none" : "rounded-t-lg bg-card text-card-foreground"}`}
          >
            {!storefront && <div className="mx-auto mb-2 mt-3.5 h-1 w-10 rounded-full bg-border" />}
            <SheetHeader className={storefront ? "px-5 py-5 pe-14 text-start" : "px-5 pb-3 text-start"}>
              <SheetTitle className={storefront ? LABEL : "text-base font-bold text-foreground"}>
                {t("lang.label")}
              </SheetTitle>
            </SheetHeader>

            <div className="divide-y divide-border border-t border-border">
              {languages.map((lang) => {
                const isSelected = lang.id === locale;
                return (
                  <button
                    key={lang.id}
                    onClick={() => switchLocale(lang.id)}
                    className={`flex w-full cursor-pointer items-center justify-between px-5 py-4 text-sm transition-colors ${storefront ? (isSelected ? "bg-foreground font-bold text-background" : "hover:underline") : "font-medium hover:bg-secondary"}`}
                  >
                    <span
                      className={
                        storefront ? undefined : isSelected ? "font-bold text-foreground" : "text-muted-foreground"
                      }
                    >
                      {lang.label}
                    </span>
                    {isSelected && (
                      <Check className={storefront ? "size-4 stroke-[2.5]" : "size-4 stroke-[2.5] text-foreground"} />
                    )}
                  </button>
                );
              })}
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* 2. Desktop Dropdown Menu (compact popover right under the button) */}
      <div className="hidden sm:block">
        <DropdownMenu>
          <DropdownMenuTrigger
            className={`${storefront ? trigger : "flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-foreground outline-none hover:bg-secondary focus:outline-none"} transition-colors ${className}`}
            aria-label={storefront ? t("lang.change") : "Change language"}
          >
            {showIcon && <Globe className="w-3.5 h-3.5 text-muted-foreground" />}
            <span>{showIcon ? t(`lang.${locale}`) : code}</span>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            className={storefront ? "z-50 w-40 rounded-none border border-border bg-background p-0 text-foreground shadow-none ring-0" : "z-50 w-40 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"}
          >
            {languages.map((lang) => {
              const isSelected = lang.id === locale;
              return (
                <DropdownMenuItem
                  key={lang.id}
                  onClick={() => switchLocale(lang.id)}
                  className={`flex cursor-pointer items-center justify-between px-3 py-2 text-xs ${
                    storefront
                      ? `rounded-none data-highlighted:bg-foreground data-highlighted:text-background ${isSelected ? "bg-foreground font-bold text-background" : ""}`
                      : `rounded-lg hover:bg-accent hover:text-accent-foreground ${isSelected ? "border border-foreground/25 bg-muted font-bold" : "text-muted-foreground"}`
                  }`}
                >
                  <span>{lang.label}</span>
                  {isSelected && (
                    <Check className={storefront ? "size-3.5 stroke-[2.5]" : "size-3.5 stroke-[2.5] text-primary"} />
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
