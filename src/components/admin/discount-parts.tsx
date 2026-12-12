"use client";

import Image from "next/image";
import { useCallback, useMemo, useState } from "react";

import { SearchInput, StatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { productImage, type Product } from "@/data/products";
import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useSales } from "@/lib/admin/stores";
import { discountStatusTone } from "@/lib/admin/tones";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import {
  discountValueLabel,
  type Discount,
  type DiscountStatus,
} from "@/lib/store/discounts";
import { cn } from "@/lib/utils";

/* Pieces shared by the discount list, form and detail pages. */

export function DiscountStatusBadge({ status }: { status: DiscountStatus }) {
  const { a } = useAdminI18n();
  return <StatusBadge tone={discountStatusTone[status]}>{a.discounts.statuses[status]}</StatusBadge>;
}

/** "-15%" / "-10,000 IQD" / "= 45,000 IQD" in the sale red. */
export function DiscountValueBadge({
  discount,
  className,
}: {
  discount: Pick<Discount, "kind" | "value">;
  className?: string;
}) {
  const { price } = useAdminI18n();
  return (
    <Badge
      variant="outline"
      className={cn("border-destructive/40 bg-destructive/10 font-bold tabular-nums text-destructive", className)}
    >
      <span dir="ltr">{discountValueLabel(discount, price)}</span>
    </Badge>
  );
}

/** Plain-language pieces of a discount: what it covers, when it runs. */
export function useDiscountText() {
  const { a, locale, size } = useAdminI18n();
  const { nameOf } = useBrands();
  const { labelOf } = useCategories();

  /** "Nike, Adidas" · "Running" · "Men" · "EU 44, 45" · "except 2" */
  const coverage = useCallback(
    (d: Discount): string[] => {
      const parts: string[] = [];
      if (d.scope === "products") {
        parts.push(a.discounts.productsCount.replace("{count}", String(d.products.length)));
      } else if (d.scope === "filters" && (d.brands.length || d.categories.length || d.genders.length)) {
        if (d.brands.length) parts.push(d.brands.map(nameOf).join(", "));
        if (d.categories.length) parts.push(d.categories.map((c) => labelOf(c, locale)).join(", "));
        if (d.genders.length) parts.push(d.genders.map((g) => a.products.genders[g]).join(", "));
      } else {
        parts.push(a.discounts.wholeStore);
      }
      if (d.sizes.length) parts.push(sizesText(d.sizes, size, a.discounts.sizesList));
      if (d.scope !== "products" && d.excluded.length) {
        parts.push(a.discounts.except.replace("{count}", String(d.excluded.length)));
      }
      return parts;
    },
    [a, locale, size, nameOf, labelOf],
  );

  const starts = useCallback(
    (d: Discount) => (d.startsAt ? formatDateTime(d.startsAt, locale) : a.discounts.startsNow),
    [a, locale],
  );
  const ends = useCallback(
    (d: Discount) => (d.endsAt ? formatDateTime(d.endsAt, locale) : a.discounts.noEndDate),
    [a, locale],
  );

  const channels = useCallback(
    (d: Discount) => d.channels.map((c) => a.discounts.channelNames[c]).join(" · "),
    [a],
  );

  return { coverage, starts, ends, channels };
}

export function sizesText(sizes: number[], fmt: (n: number) => string, template: string) {
  return template.replace("{sizes}", [...sizes].sort((x, y) => x - y).map(fmt).join(", "));
}

/* ------------------------------------------------------------------ usage */

export type DiscountUse = {
  kind: "order" | "sale";
  /** Order or sale id. */
  id: string;
  /** "#1042" / "#S-1007" */
  label: string;
  createdAt: string;
  customer: string;
  pairs: number;
  revenue: number;
  savings: number;
};

export type DiscountUsage = {
  uses: number;
  pairs: number;
  revenue: number;
  savings: number;
  /** Newest first. */
  records: DiscountUse[];
};

export const emptyUsage: DiscountUsage = { uses: 0, pairs: 0, revenue: 0, savings: 0, records: [] };

/**
 * What each discount has done so far, from the lines it priced: orders that
 * weren't cancelled and register sales that weren't voided.
 */
export function useDiscountUsage() {
  const { items: orders, hydrated: ordersReady } = useOrders();
  const { items: sales, hydrated: salesReady } = useSales();
  const { items: customers, hydrated: customersReady } = useCustomers();

  const usage = useMemo(() => {
    const customerName = new Map(customers.map((c) => [c.id, c.name]));
    const byId = new Map<string, DiscountUsage>();
    const add = (discountId: string, use: DiscountUse) => {
      const u = byId.get(discountId) ?? { uses: 0, pairs: 0, revenue: 0, savings: 0, records: [] };
      u.uses += 1;
      u.pairs += use.pairs;
      u.revenue += use.revenue;
      u.savings += use.savings;
      u.records.push(use);
      byId.set(discountId, u);
    };

    for (const o of orders) {
      if (o.status === "cancelled") continue;
      const lines = new Map<string, DiscountUse>();
      for (const it of o.items) {
        if (!it.discountId) continue;
        const use = lines.get(it.discountId) ?? {
          kind: "order" as const,
          id: o.id,
          label: `#${o.number}`,
          createdAt: o.createdAt,
          customer: "",
          pairs: 0,
          revenue: 0,
          savings: 0,
        };
        use.pairs += it.qty;
        use.revenue += it.price * it.qty;
        use.savings += Math.max(0, (it.listPrice ?? it.price) - it.price) * it.qty;
        lines.set(it.discountId, use);
      }
      const customer = customerName.get(o.customerId) ?? "";
      lines.forEach((use, id) => add(id, { ...use, customer }));
    }

    for (const s of sales) {
      if (s.status === "voided") continue;
      const lines = new Map<string, DiscountUse>();
      for (const it of s.items) {
        if (!it.discountId) continue;
        const use = lines.get(it.discountId) ?? {
          kind: "sale" as const,
          id: s.id,
          label: `#S-${s.number}`,
          createdAt: s.createdAt,
          customer: s.customerName,
          pairs: 0,
          revenue: 0,
          savings: 0,
        };
        use.pairs += it.qty;
        use.revenue += it.unitPrice * it.qty;
        // Only what the discount took off; a price the cashier typed is not the discount's doing.
        use.savings += Math.max(0, (it.listPrice ?? it.catalogPrice) - it.catalogPrice) * it.qty;
        lines.set(it.discountId, use);
      }
      lines.forEach((use, id) => add(id, use));
    }

    byId.forEach((u) => u.records.sort((x, y) => y.createdAt.localeCompare(x.createdAt)));
    return byId;
  }, [orders, sales, customers]);

  return { usage, hydrated: ordersReady && salesReady && customersReady };
}

/* ----------------------------------------------------------------- inputs */

/**
 * Several-of-many choice as a row of chips. Nothing picked means "any",
 * which the legend says out loud.
 */
export function ChipMultiSelect<T extends string | number>({
  label,
  options,
  value,
  onChange,
  anyLabel,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
  /** Shown beside the label while nothing is picked. */
  anyLabel?: string;
}) {
  const { a } = useAdminI18n();
  const keyOf = (v: T) => String(v);
  const byKey = new Map(options.map((o) => [keyOf(o.value), o.value]));
  return (
    <FieldSet className="gap-1.5">
      <FieldLegend variant="label" className="mb-0 flex w-full items-center gap-2">
        {label}
        <span className="text-xs font-normal text-muted-foreground">
          {value.length === 0
            ? (anyLabel ?? a.discounts.anyOf)
            : a.discounts.selectedCount.replace("{count}", String(value.length))}
        </span>
        {value.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="ms-auto h-6 text-muted-foreground"
            onClick={() => onChange([])}
          >
            {a.discounts.clearSelection}
          </Button>
        )}
      </FieldLegend>
      <ToggleGroup
        multiple
        variant="outline"
        size="sm"
        value={value.map(keyOf)}
        onValueChange={(next) => onChange(next.map((k) => byKey.get(String(k))!).filter((v) => v !== undefined))}
        className="flex-wrap"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={keyOf(o.value)}
            value={keyOf(o.value)}
            className="px-3 tabular-nums aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground"
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldSet>
  );
}

/** A searchable checklist of products, for "specific products" and exclusions. */
export function ProductPicker({
  products,
  value,
  onChange,
  emptyLabel,
}: {
  products: Product[];
  value: string[];
  onChange: (slugs: string[]) => void;
  /** Shown when there is nothing to list at all. */
  emptyLabel?: string;
}) {
  const { a, price } = useAdminI18n();
  const { nameOf } = useBrands();
  const [search, setSearch] = useState("");
  const [onlySelected, setOnlySelected] = useState(false);

  const selected = useMemo(() => new Set(value), [value]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (onlySelected && !selected.has(p.slug)) return false;
      if (!q) return true;
      return `${p.name} ${p.code} ${nameOf(p.brand)}`.toLowerCase().includes(q);
    });
  }, [products, search, onlySelected, selected, nameOf]);

  const toggle = (slug: string, on: boolean) =>
    onChange(on ? [...value, slug] : value.filter((s) => s !== slug));

  const selectShown = () => {
    const next = new Set(value);
    shown.forEach((p) => next.add(p.slug));
    onChange([...next]);
  };

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex flex-col gap-2 border-b bg-muted/30 p-2 sm:flex-row sm:items-center">
        <SearchInput
          value={search}
          onChange={setSearch}
          delay={0}
          placeholder={a.discounts.searchProducts}
          className="sm:max-w-none sm:flex-1"
        />
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant={onlySelected ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setOnlySelected((v) => !v)}
            aria-pressed={onlySelected}
          >
            {a.discounts.showSelected}
            <Badge variant="outline" className="h-4 px-1 text-[10px] tabular-nums">
              {value.length}
            </Badge>
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={selectShown} disabled={shown.length === 0}>
            {a.discounts.selectShown}
          </Button>
          {value.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
              {a.discounts.clearSelection}
            </Button>
          )}
        </div>
      </div>
      <ul className="max-h-80 divide-y overflow-y-auto">
        {shown.length === 0 ? (
          <li className="px-3 py-8 text-center text-xs text-muted-foreground">
            {products.length === 0 && emptyLabel ? emptyLabel : a.discounts.noProductMatch}
          </li>
        ) : (
          shown.map((p) => {
            const checked = selected.has(p.slug);
            return (
              <li key={p.slug}>
                <label
                  className={cn(
                    "flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-muted/50",
                    checked && "bg-primary/5",
                  )}
                >
                  <Checkbox checked={checked} onCheckedChange={(on) => toggle(p.slug, on)} />
                  <span className="relative size-9 shrink-0 overflow-hidden rounded-md border bg-white dark:bg-card">
                    <Image src={productImage(p)} alt="" fill sizes="36px" className="object-contain p-0.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{p.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      <span className="font-mono" dir="ltr">
                        {p.code}
                      </span>
                      {" · "}
                      {nameOf(p.brand)}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums">
                    {p.price > 0 ? price(p.price) : "—"}
                  </span>
                </label>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
