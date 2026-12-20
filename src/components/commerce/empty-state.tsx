
import Image from "next/image";
import type { ReactNode } from "react";

import { HEADING } from "@/components/commerce/storefront-styles";
import { useI18n } from "@/lib/i18n/provider";

interface EmptyStateProps {
  type?: "empty-store" | "no-results" | "loading" | "image-fallback";
  query?: string;
  title?: string;
  subtitle?: string;
  className?: string;
  as?: "h1" | "h2" | "h3";
  children?: ReactNode;
}

export function EmptyState({
  type = "empty-store",
  query = "",
  title,
  subtitle,
  className = "",
  as: Heading = "h2",
  children,
}: EmptyStateProps) {
  const { t } = useI18n();

  if (type === "loading") {
    return (
      <div role="status" className={`flex min-h-72 justify-center py-16 ${className}`}>
        <div className="relative size-20 animate-rvpulse invert dark:invert-0">
          <Image src="/brand/lodestar-mark-white.svg" alt={t("common.loading")} fill sizes="80px" className="object-contain" />
        </div>
      </div>
    );
  }

  const noResults = type === "no-results";
  return (
    <div className={`max-w-xl space-y-4 text-start ${className}`}>
      <Heading className={HEADING}>{title || t(noResults ? "storeEmpty.noResults" : "storeEmpty.noProducts")}</Heading>
      <p className="text-sm text-muted-foreground">
        {subtitle || (noResults
          ? query ? t("storeEmpty.searchLead", { query }) : t("shop.emptyLead")
          : t("storeEmpty.noProductsLead"))}
      </p>
      {children}
    </div>
  );
}
