"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EmptyState } from "@/components/commerce/empty-state";
import { ProductCard } from "@/components/commerce/product-card";
import {
  GENDER_FILTERS,
  ShopFilters,
  type GenderFilter,
} from "@/components/commerce/shop-filters";
import { SortSelect } from "@/components/commerce/sort-select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ProductColor } from "@/data/products";
import { colorsOf } from "@/lib/colors";
import { useI18n } from "@/lib/i18n/provider";
import { FALLBACK_BRAND, useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { formatSize } from "@/lib/format";
import {
  createQueryMatcher,
  hasSizeInStock,
  isSortOption,
  priceBandLabel,
  priceBand,
  sortProducts,
  type SortOption,
} from "@/lib/store/shop-filter";

/** The search box's id: the header's search button focuses it. */
const SHOP_SEARCH_ID = "shop-search";

/** How long typing must pause before the query is written to the URL. */
const QUERY_URL_DELAY = 300;

function ShopContent() {
  const { locale, t, price } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { products: rawProducts } = useSeller();
  const { settings } = useStoreSettings();
  // Sale filter and price sort go by what shoppers pay; the cards apply the discount themselves.
  const { priced } = useDiscountPricing();
  const { categories } = useCategories();
  const { brands: allBrands } = useBrands();
  // Only brands that are actually stocked are worth a filter chip.
  const brands = useMemo(
    () =>
      allBrands.filter(
        (b) => b.id !== FALLBACK_BRAND && rawProducts.some((p) => p.brand === b.id),
      ),
    [allBrands, rawProducts],
  );
  // Same for categories: a chip that can only ever show "no results" is noise.
  const stockedCategories = useMemo(
    () => categories.filter((c) => rawProducts.some((p) => p.category === c.id)),
    [categories, rawProducts],
  );
  // Every colour something is stocked in, once each, in catalogue order.
  const stockedColors = useMemo(() => {
    if (settings.colorDisplay === "off") return [];
    const seen = new Map<string, ProductColor>();
    for (const p of rawProducts) {
      for (const c of colorsOf(p)) if (!seen.has(c.id)) seen.set(c.id, c);
    }
    return [...seen.values()];
  }, [rawProducts, settings.colorDisplay]);

  // ── Filters live in the URL ────────────────────────────────────────────
  // So header/footer links (/shop?category=running, ?sale=true…) apply even
  // when the shop is already open, the back button undoes a filter, and a
  // filtered list can be shared. Gender, category, brand and color each take
  // several values as a comma list (?brand=nike,adidas); unknown ones are
  // ignored, and none chosen means all.
  const { selectedGender, selectedCategory, selectedBrand, selectedColor } = useMemo(() => {
    const list = (name: string, isKnown: (id: string) => boolean) =>
      (searchParams.get(name) ?? "").split(",").filter((id) => id && isKnown(id));
    return {
      selectedGender: list("gender", (id) =>
        (GENDER_FILTERS as readonly string[]).includes(id),
      ) as GenderFilter[],
      selectedCategory: list("category", (id) => categories.some((c) => c.id === id)),
      selectedBrand: list("brand", (id) => allBrands.some((b) => b.id === id)),
      selectedColor: list("color", (id) => stockedColors.some((c) => c.id === id)),
    };
  }, [searchParams, categories, allBrands, stockedColors]);
  const onlySale = searchParams.get("sale") === "true";
  // From the home page's "Find your pair" row: ?size=42 (several allowed,
  // comma-separated) and one ?price= band.
  const selectedSize = useMemo(
    () =>
      (searchParams.get("size") ?? "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isFinite(n) && n >= 30 && n <= 50),
    [searchParams],
  );
  const selectedPrice = priceBand(searchParams.get("price"));
  const sortParam = searchParams.get("sort");
  const sortOption: SortOption = isSortOption(sortParam) ? sortParam : "newest";
  const urlQuery = searchParams.get("q") ?? "";

  const setParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === "") params.delete(key);
        else params.set(key, value);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // ── Search box ─────────────────────────────────────────────────────────
  // The list filters on every keystroke; the URL catches up once typing
  // pauses. If the URL's query changes from outside (a link, the back
  // button), the box follows it — but not when the change is our own write,
  // which would clobber letters typed in the meantime.
  const [query, setQuery] = useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  const [writtenQuery, setWrittenQuery] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    if (urlQuery !== writtenQuery) setQuery(urlQuery);
  }

  useEffect(() => {
    const next = query.trim();
    if (next === urlQuery) return;
    const id = setTimeout(() => {
      setWrittenQuery(next);
      setParams({ q: next || null });
    }, QUERY_URL_DELAY);
    return () => clearTimeout(id);
  }, [query, urlQuery, setParams]);

  // The header's search button links here with #search: focus the box.
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (window.location.hash === "#search") inputRef.current?.focus();
  }, []);

  const [filtersOpen, setFiltersOpen] = useState(false);

  const filteredProducts = useMemo(() => {
    const matchesQuery = createQueryMatcher(query, allBrands, categories);
    const result = rawProducts.filter((p) => {
      // Within one filter a product needs to match any chosen value; across
      // filters it has to match them all.
      if (selectedCategory.length > 0 && !selectedCategory.includes(p.category)) return false;
      // Unisex pairs are for adults of either sex, so they show under Men and
      // Women alike; Kids shows only pairs made for kids.
      if (
        selectedGender.length > 0 &&
        !(selectedGender as readonly string[]).includes(p.gender) &&
        !(p.gender === "unisex" && selectedGender.some((g) => g !== "kids"))
      ) {
        return false;
      }
      if (selectedBrand.length > 0 && !selectedBrand.includes(p.brand)) return false;
      if (
        selectedColor.length > 0 &&
        !colorsOf(p).some((c) => selectedColor.includes(c.id))
      ) {
        return false;
      }
      if (onlySale) {
        const shown = priced(p);
        if (!(shown.compareAt && shown.compareAt > shown.price)) return false;
      }
      if (selectedSize.length > 0 && !selectedSize.some((s) => hasSizeInStock(p, s))) {
        return false;
      }
      if (selectedPrice) {
        const pays = priced(p).price;
        if (!(pays >= selectedPrice.min && pays <= selectedPrice.max)) return false;
      }
      return matchesQuery(p);
    });
    return sortProducts(result, sortOption, (p) => priced(p).price);
  }, [
    rawProducts,
    priced,
    allBrands,
    categories,
    query,
    selectedCategory,
    selectedGender,
    selectedBrand,
    selectedColor,
    onlySale,
    selectedSize,
    selectedPrice,
    sortOption,
  ]);

  // How many filter values are on: shown on the phone's Filters button.
  const activeFilterCount =
    selectedCategory.length +
    selectedGender.length +
    selectedBrand.length +
    selectedColor.length +
    selectedSize.length +
    (selectedPrice ? 1 : 0) +
    (onlySale ? 1 : 0);
  const hasActiveFilters = query.trim() !== "" || activeFilterCount > 0;

  const clearQuery = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  const resetFilters = () => {
    setQuery("");
    setWrittenQuery("");
    // Keep the chosen sort: it orders the list, it doesn't narrow it.
    setParams({
      q: null,
      category: null,
      gender: null,
      brand: null,
      color: null,
      sale: null,
      size: null,
      price: null,
    });
  };

  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  const filterPanel = (
    <ShopFilters
      values={{
        gender: selectedGender,
        category: selectedCategory,
        brand: selectedBrand,
        color: selectedColor,
        sale: onlySale,
      }}
      categories={stockedCategories}
      brands={brands}
      colors={stockedColors}
      onChange={setParams}
      onReset={resetFilters}
      hasActiveFilters={hasActiveFilters}
    />
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-5 pb-24 text-foreground transition-colors">
      {/* Top Search & Sort Controls */}
      <div className="flex gap-2">
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            // Enter applies the query right away and closes the phone keyboard.
            e.preventDefault();
            const next = query.trim();
            if (next !== urlQuery) {
              setWrittenQuery(next);
              setParams({ q: next || null });
            }
            inputRef.current?.blur();
          }}
        >
          <Search
            aria-hidden
            className="pointer-events-none w-4 h-4 text-muted-foreground absolute top-1/2 -translate-y-1/2 start-3.5"
          />
          <input
            ref={inputRef}
            id={SHOP_SEARCH_ID}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            dir="auto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query) {
                e.preventDefault();
                clearQuery();
              }
            }}
            aria-label={tr("گەڕان", "بحث", "Search")}
            placeholder={tr(
              "گەڕان بە ناو، براند یان کۆد...",
              "ابحث بالاسم أو الماركة أو الرمز...",
              "Search name, brand or code...",
            )}
            // 16px on phones: anything smaller makes iOS Safari zoom the page on focus.
            className="w-full h-10 bg-card border border-border rounded-lg ps-10 pe-9 text-base sm:text-xs text-foreground placeholder:text-muted-foreground outline-none focus:outline-none focus:border-foreground/40 transition-colors [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={clearQuery}
              aria-label={tr("سڕینەوەی گەڕان", "مسح البحث", "Clear search")}
              className="absolute top-1/2 -translate-y-1/2 end-2 w-6 h-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        {/* Phones and tablets: the filters open in a sheet. */}
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className={`lg:hidden relative h-10 px-3.5 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
            activeFilterCount > 0
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-secondary"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{tr("فلتەر", "تصفية", "Filters")}</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex size-4 items-center justify-center rounded-full bg-primary-foreground text-[10px] font-bold text-primary">
              {activeFilterCount}
            </span>
          )}
        </button>

        <SortSelect
          value={sortOption}
          onValueChange={(next) => setParams({ sort: next === "newest" ? null : next })}
          className="shrink-0 max-sm:[&_[data-slot=select-value]]:hidden"
        />
      </div>

      {/* Filter sidebar on the left side in every language, then the products.
          RTL runs a row right to left, so there the row is reversed. */}
      <div className="lg:flex lg:items-start lg:gap-6 rtl:flex-row-reverse">
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto scrollbar-none p-0.5">
          {filterPanel}
        </aside>
        <div className="flex-1 min-w-0 space-y-4">
          {/* Size and price have no panel of their own (they come from the
              home page), so they show here as chips that can be removed. */}
          {(selectedSize.length > 0 || selectedPrice) && (
            <div className="flex flex-wrap gap-2">
              {selectedSize.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    const rest = selectedSize.filter((x) => x !== s);
                    setParams({ size: rest.length ? rest.join(",") : null });
                  }}
                  aria-label={`${t("shop.removeFilter")}: EU ${formatSize(s)}`}
                  className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span dir="ltr">EU {formatSize(s)}</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              ))}
              {selectedPrice && (
                <button
                  type="button"
                  onClick={() => setParams({ price: null })}
                  aria-label={`${t("shop.removeFilter")}: ${priceBandLabel(selectedPrice.id, t, price)}`}
                  className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {priceBandLabel(selectedPrice.id, t, price)}
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Results count */}
          <div className="text-xs text-muted-foreground" aria-live="polite">
            {filteredProducts.length}{" "}
            {tr("کاڵا دۆزرایەوە", "منتج", filteredProducts.length === 1 ? "pair found" : "pairs found")}
          </div>

          {/* Product Grid or Empty State */}
          {filteredProducts.length === 0 ? (
            <EmptyState type="no-results" query={query.trim()} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
              {filteredProducts.map((product) => (
                <ProductCard key={product.slug} product={product} />
              ))}
            </div>
          )}
        </div>

      </div>

      {/* Filters sheet for smaller screens */}
      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="left" className="w-[88vw]! max-w-sm! gap-0 p-0 bg-card">
          <SheetHeader className="sr-only">
            <SheetTitle>{tr("فلتەر", "تصفية", "Filters")}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4 pt-12">{filterPanel}</div>
          <div className="border-t border-border p-4">
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="h-10 w-full rounded-lg bg-primary text-xs font-bold text-primary-foreground cursor-pointer"
            >
              {tr(
                `پیشاندانی ${filteredProducts.length} کاڵا`,
                `عرض ${filteredProducts.length} منتج`,
                `Show ${filteredProducts.length} ${filteredProducts.length === 1 ? "pair" : "pairs"}`,
              )}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#8A8A8A]">Loading shop...</div>}>
      <ShopContent />
    </Suspense>
  );
}
