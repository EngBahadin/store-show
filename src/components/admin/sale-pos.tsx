"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { SearchInput } from "@/components/admin/ui";
import { GENDERS, productImage, type Product, type ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { usePosCart } from "@/lib/admin/pos-cart";
import { LOW_STOCK, useStock } from "@/lib/admin/stores";
import { useBrands } from "@/lib/store/brands";
import { colorName, colorsOf, colorSwatch, isLightSwatch } from "@/lib/colors";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** Cart lines are looked up by product, size and color ("" for a product without colors). */
const variantKey = (slug: string, size: number, colorId?: string) =>
  `${slug}:${size}:${colorId ?? ""}`;

/**
 * The register's catalogue: every card shows its colors as circular swatches
 * (with the first color selected by default) and its EU sizes below. EU sizes
 * stay unselected until clicked; clicking a size toggles one pair of that
 * product, size and selected color in the cart.
 * How many pairs, prices, customer and payment are all set on the cart page.
 */
export function SalePos() {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const { products } = useSeller();
  const { categories, labelOf } = useCategories();
  const { brands, nameOf: brandNameOf } = useBrands();
  const { qtyOf, totalOf } = useStock();
  const cart = usePosCart();
  // Card prices show the register's discounts (the lowest size price when only some sizes are cut).
  const { saleOf } = useDiscountPricing("pos");

  const [search, setSearch] = useState("");
  /** Ticked categories and brands; none ticked shows them all. */
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [brandFilter, setBrandFilter] = useState<string[]>([]);
  const [genderFilter, setGenderFilter] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  /** The active color circle on each card (slug -> color id); defaults to the first color. */
  const [colorBy, setColorBy] = useState<Record<string, string>>({});

  /** Active color of a product card: the clicked circle, or the first color by default. */
  const activeColorOf = (p: Product): ProductColor | undefined => {
    const colors = colorsOf(p);
    if (colors.length === 0) return undefined;
    return colors.find((c) => c.id === colorBy[p.slug]) ?? colors[0];
  };

  // "slug:size:color" -> the cart line holding it
  const lineByVariant = useMemo(
    () =>
      new Map(cart.lines.map((l) => [variantKey(l.slug, l.size, l.color?.id), l])),
    [cart.lines],
  );

  /** Pairs of this product, size (and color) already in the cart. */
  const inCartOf = (p: Product, size: number, colorId?: string) =>
    cart.lines.reduce(
      (sum, l) =>
        sum +
        (l.slug === p.slug &&
        l.size === size &&
        (colorId === undefined || l.color?.id === colorId)
          ? l.qty
          : 0),
      0,
    );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter.length > 0 && !categoryFilter.includes(p.category)) return false;
      if (brandFilter.length > 0 && !brandFilter.includes(p.brand)) return false;
      if (genderFilter.length > 0 && !genderFilter.includes(p.gender)) return false;
      if (inStockOnly && totalOf(p) <= 0) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        brandNameOf(p.brand).toLowerCase().includes(q) ||
        labelOf(p.category, locale).toLowerCase().includes(q)
      );
    });
  }, [
    products,
    categoryFilter,
    brandFilter,
    genderFilter,
    inStockOnly,
    totalOf,
    search,
    labelOf,
    brandNameOf,
    locale,
  ]);

  /** Pairs of a size in one color still free to sell. */
  const freeOf = (p: Product, size: number, color: ProductColor) =>
    qtyOf(p, size, color.id) - inCartOf(p, size, color.id);

  /** Selects a size and color (one pair in the cart), or explains why it can't. Returns whether it was added. */
  const select = (p: Product, size: number, color: ProductColor) => {
    const line = lineByVariant.get(variantKey(p.slug, size, color.id));
    const max = (line?.qty ?? 0) + freeOf(p, size, color);
    if (max <= 0 || (line && line.qty >= max)) {
      toast.error(a.sale.outOfStockError);
      return false;
    }
    cart.add(p, size, max, color);
    return true;
  };

  /** A size works as a toggle: the first click selects it, the next removes it. Quantity is set on the cart page. */
  const toggle = (p: Product, size: number, color: ProductColor) => {
    const line = lineByVariant.get(variantKey(p.slug, size, color.id));
    if (line) cart.remove(line.key);
    else select(p, size, color);
  };

  return (
    <div className="space-y-4">
      {/* Search, category and brand (tick several of each), and in-stock — one row. */}
      <Card className="py-3">
        <CardContent className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            delay={0}
            placeholder={a.sale.searchPlaceholder}
            className="min-w-0 flex-1 sm:max-w-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <MultiFilter
              label={a.products.category}
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categories.map((c) => ({ value: c.id, label: c.label[locale] }))}
            />
            <MultiFilter
              label={a.products.brand}
              value={brandFilter}
              onChange={setBrandFilter}
              options={brands.map((b) => ({ value: b.id, label: b.name }))}
            />
            <MultiFilter
              label={a.products.gender}
              value={genderFilter}
              onChange={setGenderFilter}
              options={GENDERS.map((g) => ({ value: g, label: a.products.genders[g] }))}
            />
            <Button
              type="button"
              variant={inStockOnly ? "default" : "outline"}
              onClick={() => setInStockOnly((v) => !v)}
              className="h-9 text-xs"
            >
              {a.sale.inStockOnly}
            </Button>
          </div>
        </CardContent>
      </Card>

      {filteredProducts.length === 0 ? (
        <Empty className="border bg-card py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>{a.common.noResults}</EmptyTitle>
            <EmptyDescription>{a.common.noResultsHint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
          aria-label={a.sale.productsPane}
        >
          {filteredProducts.map((p) => {
            const pairsOnHand = totalOf(p);
            const pairsInCart = cart.lines.reduce(
              (sum, l) => sum + (l.slug === p.slug ? l.qty : 0),
              0,
            );
            const colors = colorsOf(p);
            const activeColor = activeColorOf(p);
            return (
              <Card key={p.slug} size="sm" className="gap-3 py-3.5">
                <CardContent className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-card">
                      <Image
                        src={productImage(p)}
                        alt={p.name}
                        fill
                        sizes="56px"
                        className="object-contain p-1"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="secondary"
                          className="h-4.5 px-1.5 font-mono text-[10px]"
                          dir="ltr"
                        >
                          {p.code}
                        </Badge>
                        {pairsInCart > 0 ? (
                          <Badge className="h-4.5 px-1.5 text-[10px] tabular-nums">
                            {pairsInCart}{" "}
                            {pairsInCart === 1 ? a.common.pair : a.common.pairs}
                          </Badge>
                        ) : (
                          <span
                            className={cn(
                              "text-[10px] font-semibold tabular-nums",
                              pairsOnHand === 0
                                ? "text-muted-foreground"
                                : pairsOnHand <= LOW_STOCK * 2
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-success",
                            )}
                          >
                            {pairsOnHand > 0
                              ? `${pairsOnHand} ${a.sale.inStockLabel}`
                              : a.sale.outOfStock}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs font-bold leading-snug">
                        {p.name}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold tabular-nums">
                          {p.price > 0 ? price(saleOf(p)?.price ?? p.price) : a.products.askPrice}
                          {saleOf(p) && (
                            <span className="ms-1 text-[10px] font-medium text-muted-foreground line-through">
                              {price(p.price)}
                            </span>
                          )}
                        </span>
                        <span className="truncate text-[10px] text-muted-foreground">
                          {labelOf(p.category, locale)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/*
                    Color circles (first color selected by default) + EU sizes (selected only on click).
                    Clicking an EU size toggles one pair of that size & selected color in the cart.
                  */}
                  <div className="space-y-2.5 border-t pt-2.5">
                    {colors.length > 0 ? (
                      <div className="flex items-center justify-between gap-2">
                        <div
                          role="radiogroup"
                          aria-label={a.colors.color}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {colors.map((c) => {
                            const isSelected = activeColor?.id === c.id;
                            const colorStock = p.sizes.reduce(
                              (sum, sz) => sum + qtyOf(p, sz, c.id),
                              0,
                            );
                            const colorInCart = cart.lines.reduce(
                              (sum, l) =>
                                sum + (l.slug === p.slug && l.color?.id === c.id ? l.qty : 0),
                              0,
                            );
                            return (
                              <button
                                key={c.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                aria-label={colorName(c, locale)}
                                title={`${colorName(c, locale)} (${colorStock})`}
                                onClick={() =>
                                  setColorBy((prev) => ({ ...prev, [p.slug]: c.id }))
                                }
                                className={cn(
                                  "relative flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 dark:border-white/30",
                                  colorStock === 0 &&
                                    colorInCart === 0 &&
                                    !isSelected &&
                                    "opacity-45",
                                  isSelected &&
                                    "ring-2 ring-primary ring-offset-2 ring-offset-card",
                                )}
                                style={{ background: colorSwatch(c) }}
                              >
                                {isSelected && (
                                  <Check
                                    className={cn(
                                      "size-3",
                                      isLightSwatch(c) ? "text-black" : "text-white",
                                    )}
                                    strokeWidth={3}
                                  />
                                )}
                                {colorInCart > 0 && !isSelected && (
                                  <span
                                    aria-hidden
                                    className="absolute -top-0.5 -end-0.5 size-2 rounded-full bg-primary ring-1 ring-card"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {activeColor && (
                          <span className="truncate text-[11px] font-medium text-muted-foreground">
                            {colorName(activeColor, locale)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px] text-muted-foreground">
                        {a.colors.noColorsYet}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {p.sizes.map((s) => {
                        const stock = activeColor
                          ? qtyOf(p, s, activeColor.id)
                          : qtyOf(p, s);
                        const activeLine = activeColor
                          ? lineByVariant.get(variantKey(p.slug, s, activeColor.id))
                          : undefined;
                        const active = Boolean(activeLine);
                        const otherColorsInCart = cart.lines.some(
                          (l) =>
                            l.slug === p.slug &&
                            l.size === s &&
                            l.color?.id !== activeColor?.id,
                        );
                        // A size selected in the cart stays clickable even if stock is 1.
                        const disabled = !activeColor || (stock === 0 && !active);
                        return (
                          <Button
                            key={s}
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={disabled}
                            aria-pressed={active}
                            aria-label={`EU ${fmtSize(s)} · ${stock}`}
                            onClick={() => activeColor && toggle(p, s, activeColor)}
                            className={cn(
                              "relative h-7 gap-1 px-2 text-[11px] tabular-nums",
                              disabled && "slash-soldout bg-card text-muted-foreground opacity-45",
                              !active && !disabled && stock <= LOW_STOCK && "border-amber-500/50 bg-amber-500/5",
                              !active && otherColorsInCart && "border-primary/60",
                              active && "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                            )}
                          >
                            <span className="font-bold">{fmtSize(s)}</span>
                            <span className="opacity-60">·</span>
                            <span>{stock}</span>
                            {/* Pairs of this size in another color already in the sale: a corner dot. */}
                            {otherColorsInCart && !active && (
                              <span
                                aria-hidden
                                className="absolute -top-1 -end-1 size-2.5 rounded-full bg-primary ring-2 ring-card"
                              />
                            )}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * A filter dropdown where any number of options are ticked. Nothing ticked
 * means all; the trigger names the one ticked option, or counts several.
 */
function MultiFilter({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { a } = useAdminI18n();
  const summary =
    value.length === 0
      ? a.common.all
      : value.length === 1
        ? (options.find((o) => o.value === value[0])?.label ?? value[0])
        : String(value.length);
  return (
    // Own wrapper, so the menu's hidden focus guards never sit in a spaced layout.
    <div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              aria-label={label}
              className={cn(
                "h-9 min-w-36 justify-between gap-2 text-xs font-normal data-popup-open:bg-muted",
                value.length > 0 && "border-primary/60",
              )}
            />
          }
        >
          <span className="text-muted-foreground">{label}:</span>
          <span className="max-w-32 flex-1 truncate text-start font-medium">{summary}</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-52">
          {options.map((o) => (
            <DropdownMenuCheckboxItem
              key={o.value}
              checked={value.includes(o.value)}
              closeOnClick={false}
              onCheckedChange={(checked) =>
                onChange(checked ? [...value, o.value] : value.filter((v) => v !== o.value))
              }
              className="text-xs"
            >
              {o.label}
            </DropdownMenuCheckboxItem>
          ))}
          {value.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onChange([])} className="text-xs">
                {a.common.clearFilters}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
