"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

import { useI18n } from "@/lib/i18n/provider";

/** Goes back to where the shopper came from, or home when they landed here directly. */
export function AuthBackButton() {
  const router = useRouter();
  const { href, locale } = useI18n();
  const label = locale === "ku" ? "گەڕانەوە" : locale === "ar" ? "رجوع" : "Back";

  return (
    <button
      type="button"
      onClick={() => {
        // Sign-in links carry ?next=<page they came from>; prefer it over history,
        // which may lead off-site when the login page was opened directly.
        const next = new URLSearchParams(window.location.search).get("next");
        if (next && next.startsWith("/") && !next.startsWith("//")) router.push(next);
        else if (window.history.length > 1) router.back();
        else router.push(href("/"));
      }}
      className="h-10 px-4 rounded-full border border-border bg-card text-sm font-semibold inline-flex items-center gap-2 hover:bg-secondary transition-colors cursor-pointer"
    >
      <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
      {label}
    </button>
  );
}
