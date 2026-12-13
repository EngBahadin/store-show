"use client";

import { ArrowDownUp } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { SORT_OPTIONS, type SortOption } from "@/lib/store/shop-filter";

export type { SortOption };

const SORT_LABELS: Record<SortOption, Record<Locale, string>> = {
  newest: { en: "Newest", ku: "نوێترین", ar: "الأحدث" },
  "price-asc": { en: "Price: Low to High", ku: "ئەرزانترین", ar: "الأقل سعراً" },
  "price-desc": { en: "Price: High to Low", ku: "گرانترین", ar: "الأعلى سعراً" },
  popular: { en: "Most Popular", ku: "بەناوبانگترین", ar: "الأكثر طلباً" },
};

/** A sort option's name in the reader's language. */
export function sortLabel(sort: SortOption, locale: Locale): string {
  return SORT_LABELS[sort][locale];
}

interface SortSelectProps {
  value: SortOption;
  onValueChange: (sort: SortOption) => void;
  className?: string;
}

/** The shop's sort order, as a dropdown. */
export function SortSelect({ value, onValueChange, className }: SortSelectProps) {
  const { locale } = useI18n();
  const items = SORT_OPTIONS.map((id) => ({ value: id, label: sortLabel(id, locale) }));
  const title = locale === "ku" ? "ڕیزکردن" : locale === "ar" ? "ترتيب" : "Sort by";

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(next) => next && onValueChange(next as SortOption)}
    >
      <SelectTrigger
        aria-label={title}
        className={`h-10! bg-card text-xs font-semibold cursor-pointer ${className ?? ""}`}
      >
        <ArrowDownUp className="size-3.5 text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="text-xs cursor-pointer">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
