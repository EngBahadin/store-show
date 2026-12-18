"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { Search, X } from "lucide-react";
import Image from "next/image";
import { useMemo } from "react";

import { ColorDot } from "@/components/admin/color-picker";
import { FIELD_SURFACE } from "@/components/admin/ui";
import { resolveProductImageSrc, type Product } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { colorsOf } from "@/lib/colors";
import { formatNumber, toLatinDigits } from "@/lib/format";
import { useBrands } from "@/lib/store/brands";
import { shoeKey } from "@/lib/store/variants";
import { cn } from "@/lib/utils";

type NameOption = {
  /** The product whose details get copied: the newest one with this name. */
  product: Product;
  /** Every product sharing this name, one per color. */
  variants: Product[];
  label: string;
  keywords: string;
};

const normalise = (text: string) =>
  toLatinDigits(text).toLocaleLowerCase().replace(/\s+/g, " ").trim();

const newestFirst = (x: Product, y: Product) =>
  y.addedAt.localeCompare(x.addedAt);

/**
 * The product name as free text, with existing products suggested while
 * typing. Picking one fills the name and hands the product to `onPick`, so
 * the form can copy its details for a new color of the same shoe.
 */
export function ProductNameField({
  id,
  value,
  onChange,
  products,
  onPick,
  placeholder,
}: {
  id?: string;
  value: string;
  onChange: (name: string) => void;
  products: Product[];
  onPick: (product: Product) => void;
  placeholder?: string;
}) {
  const { a } = useAdminI18n();
  const { brands } = useBrands();

  // One suggestion per name: the colors of one shoe are separate products.
  const options = useMemo(() => {
    const byName = new Map<string, Product[]>();
    for (const p of products) {
      // The same rule the storefront uses to show them as one shoe's colors.
      const key = shoeKey(p);
      if (!key) continue;
      byName.set(key, [...(byName.get(key) ?? []), p]);
    }
    return [...byName.values()].map((group): NameOption => {
      const variants = [...group].sort(newestFirst);
      const product = variants[0];
      const brand = brands.find((b) => b.id === product.brand)?.name ?? product.brand;
      return {
        product,
        variants,
        label: product.name,
        keywords: `${brand} ${variants.map((v) => v.code).join(" ")}`,
      };
    });
  }, [products, brands]);

  return (
    <Autocomplete.Root
      items={options}
      value={value}
      onValueChange={(next) => onChange(next)}
      itemToStringValue={(item) => item.label}
      filter={(item, query) => {
        const needle = normalise(query);
        return !needle || normalise(`${item.label} ${item.keywords}`).includes(needle);
      }}
      openOnInputClick
    >
      <Autocomplete.InputGroup
        className={cn(
          "relative flex h-9 w-full min-w-0 items-center gap-1.5 rounded-lg border border-input ps-2 pe-1 transition-colors outline-none ring-0 focus-within:border-foreground/40 focus-within:ring-0 dark:bg-input/30",
          FIELD_SURFACE,
        )}
      >
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <Autocomplete.Input
          id={id}
          placeholder={placeholder}
          required
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {value && (
          <Autocomplete.Clear
            aria-label={a.common.close}
            className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </Autocomplete.Clear>
        )}
      </Autocomplete.InputGroup>

      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} className="isolate z-50 outline-none">
          <Autocomplete.Popup className="flex max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-64 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[transform,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 empty:hidden">
            <Autocomplete.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 scroll-py-1 outline-none data-empty:hidden">
              {(item: NameOption) => {
                const colors = item.variants.flatMap((v) => colorsOf(v));
                const brand = brands.find((b) => b.id === item.product.brand)?.name;
                return (
                  <Autocomplete.Item
                    key={item.product.slug}
                    value={item}
                    // Enter on a highlighted item clicks it too.
                    onClick={() => onPick(item.product)}
                    className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                  >
                    <span className="relative size-9 shrink-0 overflow-hidden rounded-md border bg-card">
                      <Image
                        src={resolveProductImageSrc(item.product.image ?? item.product.slug)}
                        alt=""
                        fill
                        sizes="36px"
                        className="object-contain p-0.5"
                      />
                    </span>
                    <span className="min-w-0 flex-1 text-start">
                      <span className="block truncate font-medium">{item.label}</span>
                      <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                        {brand && <span className="truncate">{brand}</span>}
                        {colors.length > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1">
                            · {colors.slice(0, 6).map((c) => <ColorDot key={c.id} color={c} className="size-2.5" />)}
                            {a.products.colorsInStore.replace("{count}", String(new Set(colors.map((c) => c.id)).size))}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground" dir="ltr">
                      {item.product.price > 0 ? formatNumber(item.product.price) : ""}
                    </span>
                  </Autocomplete.Item>
                );
              }}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
