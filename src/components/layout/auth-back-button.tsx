"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

import { useI18n } from "@/lib/i18n/provider";

/** Goes back to where the shopper came from, or home when they landed here directly. */
export function AuthBackButton() {
  const router = useRouter();
  const { href, t } = useI18n();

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
      className="inline-flex h-10 cursor-pointer items-center gap-2 border border-foreground px-4 text-xs font-bold hover:bg-foreground hover:text-background"
    >
      <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
      {t("nav.back")}
    </button>
  );
}
