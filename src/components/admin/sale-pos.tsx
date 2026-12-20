"use client";

import { Check, ChevronDown, Minus, Plus, Search, ShoppingBag } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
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
import { Input } from "@/components/ui/input";
import { GENDERS, productImage, type Product, type ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { usePosCart } from "@/lib/admin/pos-cart";
import { LOW_STOCK, useStock } from "@/lib/admin/stores";
import { useBrands } from "@/lib/store/brands";
import { colorName, colorsOf, colorSwatch, isLightSwatch } from "@/lib/colors";
import { toLatinDigits } from "@/lib/format";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/**
 * The register's catalogue: compact product cards. Clicking one opens its
 * dialog, where a color, an EU size and the number of pairs are picked and
 * added to the sale. Prices, customer and payment are set on the cart page.
 */
export function SalePos() {
  const { a, locale, price } = useAdminI18n();
  const { products } = useSeller();
  const { categories, labelOf } = useCategories();
  const { brands, nameOf: brandNameOf } = useBrands();
  const { totalOf } = useStock();
  const cart = usePosCart();
  // Card prices show the register's discounts (the lowest size price when only some sizes are cut).
  const { saleOf } = useDiscountPricing("pos");

  const [search, setSearch] = useState("");
  /** Ticked categories and brands; none ticked shows them all. */
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [brandFilter, setBrandFilter] = useState<string[]>([]);
  const [genderFilter, setGenderFilter] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  /** The product whose dialog is showing; it stays set while the dialog animates closed. */
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const openProduct = products.find((p) => p.slug === openSlug);

  const showProduct = (p: Product) => {
    setOpenSlug(p.slug);
    setDialogOpen(true);
  };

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

  /** Enter in the search opens the product whose code was typed, or the only match. */
  const openFromSearch = (typed: string) => {
    const q = typed.trim().toLowerCase();
    if (!q) return;
    const exact = products.find((p) => p.code.toLowerCase() === q);
    const only = filteredProducts.length === 1 ? filteredProducts[0] : undefined;
    const target = exact ?? only;
    if (target) showProduct(target);
  };

  return (
    <div className="space-y-4">
      {/* Search, category and brand (tick several of each), and in-stock — one row. */}
      <Card className="border py-3">
        <CardContent className="flex flex-col gap-2 xl:flex-row xl:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            delay={0}
            placeholder={a.sale.searchPlaceholder}
            onKeyDown={(e) => {
              if (e.key === "Enter") openFromSearch(e.currentTarget.value);
            }}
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
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
          aria-label={a.sale.productsPane}
        >
          {filteredProducts.map((p) => {
            const pairsOnHand = totalOf(p);
            const pairsInCart = cart.lines.reduce(
              (sum, l) => sum + (l.slug === p.slug ? l.qty : 0),
              0,
            );
            const colors = colorsOf(p);
            const sale = saleOf(p);
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => showProduct(p)}
                aria-label={`${a.sale.addToSale}: ${p.name} (${p.code})`}
                className={cn(
                  "group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-start shadow-xs transition-all hover:-translate-y-0.5 hover:border-foreground/30 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  pairsInCart > 0 && "border-primary/60",
                  pairsOnHand === 0 && "opacity-60",
                )}
              >
                <div className="relative aspect-4/3 w-full overflow-hidden bg-muted/40">
                  <Image
                    src={productImage(p)}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 220px"
                    className="object-cover transition-transform group-hover:scale-105"
                  />
                  {sale && (
                    <Badge
                      variant="secondary"
                      className="absolute top-2 end-2 h-5 max-w-[calc(100%-1rem)] truncate bg-destructive px-1.5 text-[10px] text-white"
                    >
                      {sale.discount.name}
                    </Badge>
                  )}
                  {pairsInCart > 0 && (
                    <Badge className="absolute bottom-2 start-2 h-5 px-1.5 text-[10px] tabular-nums">
                      <Check className="size-3" />
                      {pairsInCart} {a.sale.inSale}
                    </Badge>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-1 p-3">
                  <span className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                    {p.code}
                  </span>
                  <span className="line-clamp-2 text-xs leading-snug font-bold">{p.name}</span>
                  <span className="text-sm font-extrabold tabular-nums">
                    {p.price > 0 ? price(sale?.price ?? p.price) : a.products.askPrice}
                    {sale && (
                      <span className="ms-1 text-[10px] font-medium text-muted-foreground line-through">
                        {price(p.price)}
                      </span>
                    )}
                  </span>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {colors.slice(0, 4).map((c) => (
                        <span
                          key={c.id}
                          aria-hidden
                          className="size-3 shrink-0 rounded-full border border-black/20 dark:border-white/30"
                          style={{ background: colorSwatch(c) }}
                        />
                      ))}
                      {colors.length > 4 && (
                        <span className="text-[10px] text-muted-foreground">+{colors.length - 4}</span>
                      )}
                      <span
                        className={cn(
                          "truncate text-[10px] font-semibold tabular-nums",
                          pairsOnHand === 0
                            ? "text-muted-foreground"
                            : pairsOnHand <= LOW_STOCK * 2
                              ? "text-amber-700 dark:text-amber-400"
                              : "text-success",
                        )}
                      >
                        {pairsOnHand > 0 ? `${pairsOnHand} ${a.sale.inStockLabel}` : a.sale.outOfStock}
                      </span>
                    </div>
                    {/* Says what a click does: add this product. */}
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:scale-110"
                    >
                      <Plus className="size-4" />
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <Dialog
        open={dialogOpen && Boolean(openProduct)}
        onOpenChange={setDialogOpen}
        onOpenChangeComplete={(open) => !open && setOpenSlug(null)}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-3xl">
          {openProduct && (
            <ProductPicker
              key={openProduct.slug}
              product={openProduct}
              onAdded={() => setDialogOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * The inside of a product's dialog: a photo, its colors, its EU sizes with the
 * pairs on hand, and how many pairs to add. "Add to sale" stays off until a size is picked.
 */
function ProductPicker({ product: p, onAdded }: { product: Product; onAdded: () => void }) {
  const router = useRouter();
  const { a, href, locale, price, size: fmtSize } = useAdminI18n();
  const { nameOf: brandNameOf } = useBrands();
  const { qtyOf, totalOf } = useStock();
  const cart = usePosCart();
  const { priced, saleOf } = useDiscountPricing("pos");

  const colors = colorsOf(p);
  const colorStock = (c: ProductColor) => totalOf(p, c.id);
  // Starts on the first color with pairs on hand.
  const [colorId, setColorId] = useState(
    () => (colors.find((c) => colorStock(c) > 0) ?? colors[0])?.id,
  );
  const color = colors.find((c) => c.id === colorId) ?? colors[0];
  const [pickedSize, setPickedSize] = useState<number | null>(null);
  const [qty, setQty] = useState(1);

  const inSaleOf = (size: number) =>
    cart.lines.reduce(
      (sum, l) =>
        sum + (l.slug === p.slug && l.size === size && l.color?.id === color?.id ? l.qty : 0),
      0,
    );
  const stockOf = (size: number) => qtyOf(p, size, color?.id);
  /** Pairs of a size in this color still free to add. */
  const freeOf = (size: number) => Math.max(0, stockOf(size) - inSaleOf(size));

  // A size stays picked only while this color still has free pairs of it.
  const size = pickedSize !== null && freeOf(pickedSize) > 0 ? pickedSize : null;
  const free = size === null ? 0 : freeOf(size);
  const safeQty = Math.min(Math.max(1, qty), Math.max(1, free));
  const canAdd = size !== null && free > 0;

  const shown = priced(p, size ?? undefined);
  const sale = saleOf(p);
  const colorImage = color?.image?.trim();

  const changeQty = (next: number) => {
    if (size === null) return;
    if (next > free) {
      toast.warning(a.sale.maxStockWarning.replace("{count}", String(free)), {
        id: `max-${p.slug}-${size}`,
      });
      next = free;
    }
    setQty(Math.max(1, next));
  };

  const add = () => {
    if (!canAdd || size === null) return;
    cart.add(p, size, inSaleOf(size) + free, color, safeQty);
    toast.success(a.sale.addedToSale, {
      description: `${p.name} · EU ${fmtSize(size)}${color ? ` · ${colorName(color, locale)}` : ""} × ${safeQty}`,
      action: {
        label: a.sale.goToCheckout,
        onClick: () => router.push(href("/admin/sale/cart/")),
      },
    });
    onAdded();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className="grid sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      {/* Photo */}
      <div className="relative aspect-square w-full overflow-hidden bg-muted/40 sm:aspect-auto sm:min-h-full">
        <Image
          src={productImage(colorImage ? { slug: p.slug, image: colorImage } : p)}
          alt={p.name}
          fill
          sizes="(max-width: 640px) 100vw, 320px"
          className="object-cover"
        />
      </div>

      <div className="flex flex-col gap-5 p-5 pe-12">
        {/* Name, code, price */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="font-bold tracking-wider uppercase">{brandNameOf(p.brand)}</span>
            <span>·</span>
            <span className="font-mono" dir="ltr">
              {p.code}
            </span>
          </div>
          <DialogTitle className="text-lg leading-tight font-extrabold">{p.name}</DialogTitle>
          <DialogDescription render={<div />} className="flex flex-wrap items-baseline gap-2">
            <span className="text-xl font-extrabold text-foreground tabular-nums">
              {p.price > 0 ? price(shown.price) : a.products.askPrice}
            </span>
            {shown.compareAt != null && shown.compareAt > shown.price && (
              <span className="text-xs text-muted-foreground line-through tabular-nums">
                {price(shown.compareAt)}
              </span>
            )}
            {sale && (
              <Badge variant="secondary" className="h-5 bg-destructive px-1.5 text-[10px] text-white">
                {sale.discount.name}
              </Badge>
            )}
          </DialogDescription>
        </div>

        {/* Colors */}
        {colors.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold">
              {a.colors.color}:{" "}
              <span className="font-normal text-muted-foreground">
                {color ? colorName(color, locale) : ""}
              </span>
            </div>
            <div role="radiogroup" aria-label={a.colors.color} className="flex flex-wrap gap-2">
              {colors.map((c) => {
                const selected = c.id === color?.id;
                const stock = colorStock(c);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${colorName(c, locale)} (${stock})`}
                    title={`${colorName(c, locale)} (${stock})`}
                    onClick={() => {
                      setColorId(c.id);
                      setQty(1);
                    }}
                    className={cn(
                      "flex size-9 cursor-pointer items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 dark:border-white/30",
                      selected && "outline-2 outline-offset-2 outline-foreground",
                      stock === 0 && !selected && "opacity-40",
                    )}
                    style={{ background: colorSwatch(c) }}
                  >
                    {selected && (
                      <Check
                        className={cn("size-4", isLightSwatch(c) ? "text-black" : "text-white")}
                        strokeWidth={3}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* EU sizes with the pairs on hand */}
        <div className="space-y-2">
          <div className="text-xs font-semibold">
            {a.sale.size} (EU)
            {size === null && (
              <span className="ms-2 font-normal text-muted-foreground">{a.sale.pickSize}</span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
            {p.sizes.map((s) => {
              const stock = stockOf(s);
              const inSale = inSaleOf(s);
              const left = Math.max(0, stock - inSale);
              const selected = size === s;
              const disabled = left === 0;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-label={`EU ${fmtSize(s)} · ${stock}`}
                  onClick={() => {
                    setPickedSize(s);
                    setQty(1);
                  }}
                  className={cn(
                    "relative flex h-12 cursor-pointer flex-col items-center justify-center rounded-lg border tabular-nums transition-colors",
                    // One background per state: the classes would otherwise fight over it.
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : disabled
                        ? "slash-soldout cursor-not-allowed bg-muted/40 text-muted-foreground opacity-50"
                        : left <= LOW_STOCK
                          ? "border-amber-500/50 bg-amber-500/5 hover:border-foreground/40"
                          : "bg-background hover:border-foreground/40",
                  )}
                >
                  <span className="text-sm font-bold">{fmtSize(s)}</span>
                  <span className={cn("text-[10px]", selected ? "opacity-80" : "text-muted-foreground")}>
                    {stock} {a.sale.inStockLabel}
                  </span>
                  {inSale > 0 && (
                    <span
                      aria-hidden
                      className="absolute -top-1.5 -end-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[9px] font-bold text-background"
                    >
                      {inSale}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pairs to add */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold">{a.sale.qty}</div>
            {size !== null && inSaleOf(size) > 0 && (
              <div className="text-[11px] text-muted-foreground">
                {a.sale.alreadyInSale.replace("{count}", String(inSaleOf(size)))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={size === null || safeQty <= 1}
              onClick={() => changeQty(safeQty - 1)}
              aria-label="−"
              className="size-10"
            >
              <Minus className="size-4" />
            </Button>
            <Input
              type="text"
              inputMode="numeric"
              dir="ltr"
              aria-label={a.sale.qty}
              disabled={size === null}
              value={String(safeQty)}
              onChange={(e) => {
                const d = toLatinDigits(e.target.value).replace(/\D/g, "");
                changeQty(d ? parseInt(d, 10) : 1);
              }}
              onFocus={(e) => e.currentTarget.select()}
              className="h-10 w-14 px-1 text-center text-base font-bold tabular-nums"
            />
            {/* Stays clickable at the limit so the cashier is told why it won't go higher. */}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={size === null}
              onClick={() => changeQty(safeQty + 1)}
              aria-label="+"
              className={cn("size-10", size !== null && safeQty >= free && "opacity-50")}
            >
              <Plus className="size-4" />
            </Button>
          </div>
        </div>

        <Button type="submit" size="lg" disabled={!canAdd} className="mt-auto h-12 w-full text-sm font-bold">
          <ShoppingBag data-icon="inline-start" />
          {canAdd
            ? `${a.sale.addToSale} · ${price(shown.price * safeQty)}`
            : size === null
              ? a.sale.pickSize
              : a.sale.outOfStock}
        </Button>
      </div>
    </form>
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
