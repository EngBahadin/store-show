"use client";

import { Check, Flame, X } from "lucide-react";
import type { ReactNode } from "react";

import { BrandMark, brandMarkKind } from "@/components/brand/brand-mark";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import type { BrandItem, CategoryItem, ProductColor } from "@/data/products";
import { colorName, colorSwatch, isLightSwatch } from "@/lib/colors";
import { useI18n } from "@/lib/i18n/provider";

/** The genders a shopper can filter by. Unisex pairs show under Men and Women. */
export const GENDER_FILTERS = ["men", "women", "kids"] as const;
export type GenderFilter = (typeof GENDER_FILTERS)[number];

/** The filters that take several values at once; each is a comma list in the URL. */
export type ListFilter = "gender" | "category" | "brand" | "color";

export interface ShopFilterValues {
  gender: readonly GenderFilter[];
  category: readonly string[];
  brand: readonly string[];
  color: readonly string[];
  sale: boolean;
}

interface ShopFiltersProps {
  values: ShopFilterValues;
  categories: readonly CategoryItem[];
  brands: readonly BrandItem[];
  colors: readonly ProductColor[];
  /** Write filter changes to the URL; null clears a filter. */
  onChange: (updates: Record<string, string | null>) => void;
  onReset: () => void;
  hasActiveFilters: boolean;
}

/** The shop's filters, each group in its own accordion section (closed until opened). */
export function ShopFilters({
  values,
  categories,
  brands,
  colors,
  onChange,
  onReset,
  hasActiveFilters,
}: ShopFiltersProps) {
  const { locale } = useI18n();
  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  const genderLabel = (g: GenderFilter) =>
    g === "men"
      ? tr("پیاوان", "رجال", "Men")
      : g === "women"
        ? tr("ژنان", "نساء", "Women")
        : tr("منداڵان", "أطفال", "Kids");

  /** Adds or removes one value of a filter, keeping the others chosen. */
  const toggle = (key: ListFilter, id: string) => {
    const current = values[key] as readonly string[];
    const next = current.includes(id) ? current.filter((v) => v !== id) : [...current, id];
    onChange({ [key]: next.length > 0 ? next.join(",") : null });
  };

  const section = (key: ListFilter, title: string, chosen: number, body: ReactNode) => (
    <AccordionItem value={key} className="border-border">
      <AccordionTrigger className="items-center text-xs font-bold hover:no-underline cursor-pointer">
        <span className="flex items-center gap-1.5">
          {title}
          {chosen > 0 && (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {chosen}
            </span>
          )}
        </span>
      </AccordionTrigger>
      <AccordionContent>{body}</AccordionContent>
    </AccordionItem>
  );

  /** A checkbox row; several in one section can be ticked together. */
  const row = (key: ListFilter, id: string, label: ReactNode) => {
    const on = (values[key] as readonly string[]).includes(id);
    return (
      <label
        key={id}
        className={`flex items-center gap-2.5 rounded-md px-2 py-2 text-xs transition-colors cursor-pointer hover:bg-secondary/60 ${
          on ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Checkbox checked={on} onCheckedChange={() => toggle(key, id)} />
        {label}
      </label>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-foreground">{tr("فلتەر", "تصفية", "Filters")}</h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="flex items-center gap-1 text-[11px] text-foreground hover:underline cursor-pointer"
          >
            <X className="size-3" />
            {tr("سڕینەوە", "مسح الكل", "Clear all")}
          </button>
        )}
      </div>

      {/* Discount switch */}
      <label
        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
          values.sale
            ? "border-[#E01B24] bg-[#E01B24]/10 text-[#E01B24]"
            : "border-border bg-card text-foreground"
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Flame className="size-3.5 text-[#E01B24]" />
          {tr("داشکاندن", "تخفيضات", "Discount")}
        </span>
        <Switch
          checked={values.sale}
          onCheckedChange={(on) => onChange({ sale: on ? "true" : null })}
          aria-label={tr("تەنها کاڵای داشکاندن", "المنتجات المخفضة فقط", "Discounted items only")}
        />
      </label>

      <Accordion multiple className="rounded-lg border border-border bg-card px-3">
        {section(
          "gender",
          tr("ڕەگەز", "الجنس", "Gender"),
          values.gender.length,
          <div className="space-y-0.5">{GENDER_FILTERS.map((g) => row("gender", g, genderLabel(g)))}</div>,
        )}

        {categories.length > 0 &&
          section(
            "category",
            tr("جۆر", "الفئة", "Category"),
            values.category.length,
            <div className="space-y-0.5">
              {categories.map((c) => row("category", c.id, c.label[locale]))}
            </div>,
          )}

        {brands.length > 0 &&
          section(
            "brand",
            tr("براند", "الماركة", "Brand"),
            values.brand.length,
            <div className="space-y-0.5">
              {brands.map((b) => {
                const kind = brandMarkKind(b.id, b.image);
                return row(
                  "brand",
                  b.id,
                  <span className="flex items-center gap-2">
                    <span className="flex h-5 w-8 items-center justify-center">
                      {/* Icon marks and uploaded logos only: a built-in
                          wordmark (HOKA, SKECHERS) is unreadable this small
                          and only repeats the name beside it. */}
                      {(kind === "path" || (kind === "image" && b.image)) && (
                        <BrandMark
                          brand={b.id}
                          image={b.image}
                          className={kind === "path" ? "size-5" : "h-4"}
                        />
                      )}
                    </span>
                    {b.name}
                  </span>,
                );
              })}
            </div>,
          )}

        {colors.length > 0 &&
          section(
            "color",
            tr("ڕەنگ", "اللون", "Color"),
            values.color.length,
            <div className="flex flex-wrap gap-2.5 p-1">
              {colors.map((c) => {
                const on = values.color.includes(c.id);
                const name = colorName(c, locale);
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={on}
                    onClick={() => toggle("color", c.id)}
                    className={`relative size-8 rounded-full border border-black/20 dark:border-white/30 transition-shadow cursor-pointer ${on ? "outline outline-offset-2 outline-foreground/35" : ""}`}
                    style={{ background: colorSwatch(c) }}
                  >
                    {on && (
                      <Check
                        strokeWidth={3}
                        className={`absolute inset-0 m-auto size-4 drop-shadow ${
                          isLightSwatch(c) ? "text-black" : "text-white"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>,
          )}
      </Accordion>
    </div>
  );
}
