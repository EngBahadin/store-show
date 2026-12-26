"use client";

import { ArrowDownUp } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createTranslator, getDictionary, type MessageKey } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { SORT_OPTIONS, type SortOption } from "@/lib/store/shop-filter";

export type { SortOption };

const SORT_LABELS = {
  newest: "shop.sortNewest",
  "price-asc": "shop.sortPriceAsc",
  "price-desc": "shop.sortPriceDesc",
  popular: "shop.sortPopular",
} satisfies Record<SortOption, MessageKey>;

/** A sort option's name in the reader's language. */
export function sortLabel(sort: SortOption, locale: Locale): string {
  return createTranslator(getDictionary(locale))(SORT_LABELS[sort]);
}

interface SortSelectProps {
  value: SortOption;
  onValueChange: (sort: SortOption) => void;
  className?: string;
}

/** The shop's sort order, as a dropdown. */
export function SortSelect({ value, onValueChange, className }: SortSelectProps) {
  const { t } = useI18n();
  const items = SORT_OPTIONS.map((id) => ({ value: id, label: t(SORT_LABELS[id]) }));
  const title = t("shop.sort");

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => next && onValueChange(next as SortOption)}
    >
      <SelectTrigger
        aria-label={title}
        className={`h-10! max-w-full cursor-pointer rounded-none border-border bg-background text-xs font-bold uppercase focus-visible:border-foreground dark:bg-background dark:hover:bg-background ${className ?? ""}`}
      >
        <ArrowDownUp className="size-3.5 text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} className="rounded-none border border-border bg-background shadow-none">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="cursor-pointer rounded-none text-xs data-selected:bg-foreground data-selected:text-background focus:bg-foreground focus:text-background not-data-[variant=destructive]:focus:**:text-background">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
