"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react";

import {
  ADDED_COLORWAY_SLUGS,
  catalogueDate,
  FRESHNESS_WINDOW_DAYS,
  getProduct,
  lastUpdated,
  LISTING_BATCHES,
  products as initialProducts,
  type Product,
} from "@/data/products";
import {
  createPersistedStore,
  useMountTime,
  usePersistedStore,
} from "@/lib/store/persisted";
import { legacyPlaceholderColorIds, placeholderColorsFor } from "@/lib/colors";

type SellerState = {
  products: Product[];
  /** Set once saved products have been given placeholder colors, so a product later saved without colors stays that way. */
  colorsSeeded?: boolean;
  /** Set once the made-up extra colors (none with a photo) have been dropped from saved products. */
  colorsTrimmed?: boolean;
  /** Set once the photographed colorways added to the catalogue (and the renamed Jordans) reached this save. */
  colorwaysAdded?: boolean;
  /** Number of stock listing batches already applied to this save. */
  listingBatchCount: number;
};

type SellerContextValue = {
  products: Product[];
  addProduct: (product: Product) => void;
  updateProduct: (slug: string, updates: Partial<Product>) => void;
  deleteProduct: (slug: string) => void;
  toggleSizeSoldOut: (slug: string, size: number) => void;
  markAllSoldOut: (slug: string) => void;
  bulkMarkSoldOut: (slugs: string[]) => void;
  bulkDelete: (slugs: string[]) => void;
  healthScore: number;
  staleCount: number;
  unpricedCount: number;
  soldOutCount: number;
  hydrated: boolean;
};

const SellerContext = createContext<SellerContextValue | null>(null);

const store = createPersistedStore<SellerState>({
  key: "raven.seller",
  version: 1,
  initial: {
    products: initialProducts,
    colorsSeeded: true,
    colorsTrimmed: true,
    colorwaysAdded: true,
    listingBatchCount: LISTING_BATCHES.length,
  },
  parse: (payload) => {
    if (!Array.isArray(payload.products)) return null;

    const saved = (payload.products as Product[]).map((product) => {
        // Older saves without photo overrides can pick up the new seed gallery.
        const seed = product.image === undefined && product.images === undefined
          ? getProduct(product.slug)
          : undefined;
        return {
          ...product,
          ...(seed?.image && seed.images ? { image: seed.image, images: seed.images } : {}),
          // Saves from before every product had colors get placeholder ones, once.
          ...(payload.colorsSeeded || product.colors?.length
            ? {}
            : { colors: placeholderColorsFor(product) }),
          // Products still holding the old made-up colors keep only the one in their photo.
          ...(!payload.colorsTrimmed && hasLegacyPlaceholderColors(product)
            ? { colors: placeholderColorsFor(product) }
            : {}),
          // Jordans whose nickname moved from the name into the colorway, still unedited.
          ...(!payload.colorwaysAdded && RENAMED_FROM[product.slug] === product.name
            ? renamedFields(product.slug)
            : {}),
        };
      });
    // New colorways of saved shoes, added once; ones the shop deletes later stay deleted.
    const savedSlugs = new Set(saved.map((product) => product.slug));
    const missingColorways = payload.colorwaysAdded
      ? []
      : ADDED_COLORWAY_SLUGS.filter((slug) => !savedSlugs.has(slug))
          .map((slug) => getProduct(slug))
          .filter((p): p is Product => p !== undefined);
    const savedBatchCount = payload.listingBatchCount;
    const legacyBatchCount = payload.additionalListingsAdded === true ? 1 : 0;
    const appliedBatches =
      typeof savedBatchCount === "number" && Number.isInteger(savedBatchCount) && savedBatchCount >= 0
        ? savedBatchCount
        : legacyBatchCount;
    const missingListings = LISTING_BATCHES.slice(appliedBatches).flat()
      .filter((product) => !savedSlugs.has(product.slug));
    return {
      products: [...saved, ...missingColorways, ...missingListings],
      colorsSeeded: true,
      colorsTrimmed: true,
      colorwaysAdded: true,
      listingBatchCount: Math.max(appliedBatches, LISTING_BATCHES.length),
    };
  },
});

/** Old names of products whose nickname moved into their colorway. */
const RENAMED_FROM: Record<string, string> = {
  "jordan-4-thunder": 'Air Jordan 4 Retro "Thunder"',
  "jordan-1-high-lost-and-found": 'Air Jordan 1 Retro High OG "Lost & Found"',
};

function renamedFields(slug: string): Partial<Product> {
  const seed = getProduct(slug);
  return seed ? { name: seed.name, colorway: seed.colorway } : {};
}

/** True while a product's colors are exactly the old made-up set and none has its own photo. */
function hasLegacyPlaceholderColors(product: Product): boolean {
  const colors = product.colors ?? [];
  if (colors.length < 2 || colors.some((c) => c.image?.trim())) return false;
  const legacy = legacyPlaceholderColorIds(product);
  return legacy.length === colors.length && colors.every((c, i) => c.id === legacy[i]);
}

export function SellerProvider({ children }: { children: ReactNode }) {
  const { value: state, hydrated } = usePersistedStore(store);
  const { products } = state;

  // "Stale" means old in real time, so this needs the browser's clock — but not
  // until the prerendered markup has been hydrated.
  const now = useMountTime(new Date(catalogueDate).getTime());

  const addProduct = useCallback((product: Product) => {
    store.update((prev) => ({ ...prev, products: [product, ...prev.products] }));
  }, []);

  const updateProduct = useCallback(
    (slug: string, updates: Partial<Product>) => updateCatalogueProduct(slug, updates),
    [],
  );

  const deleteProduct = useCallback((slug: string) => {
    store.update((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.slug !== slug),
    }));
  }, []);

  const toggleSizeSoldOut = useCallback((slug: string, size: number) => {
    store.update((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        if (p.slug !== slug) return p;
        const currentSoldOut = p.soldOutSizes || [];
        const isSoldOut = currentSoldOut.includes(size);
        const updatedSoldOut = isSoldOut
          ? currentSoldOut.filter((s) => s !== size)
          : [...currentSoldOut, size];
        return {
          ...p,
          soldOutSizes: updatedSoldOut,
          stock: p.sizes.length - updatedSoldOut.length,
        };
      }),
    }));
  }, []);

  const markAllSoldOut = useCallback((slug: string) => {
    store.update((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.slug === slug ? { ...p, soldOutSizes: [...p.sizes], stock: 0 } : p,
      ),
    }));
  }, []);

  const bulkMarkSoldOut = useCallback((slugs: string[]) => {
    store.update((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        slugs.includes(p.slug)
          ? { ...p, soldOutSizes: [...p.sizes], stock: 0 }
          : p,
      ),
    }));
  }, []);

  const bulkDelete = useCallback((slugs: string[]) => {
    store.update((prev) => ({
      ...prev,
      products: prev.products.filter((p) => !slugs.includes(p.slug)),
    }));
  }, []);

  // Compute Store Health Metrics (matches Screen 08 & 09)
  const unpricedCount = useMemo(
    () => products.filter((p) => p.price <= 0).length,
    [products],
  );

  const soldOutCount = useMemo(
    () =>
      products.filter(
        (p) =>
          p.stock === 0 ||
          (p.soldOutSizes && p.soldOutSizes.length === p.sizes.length),
      ).length,
    [products],
  );

  const staleCount = useMemo(() => {
    const cutoff = now - FRESHNESS_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    return products.filter((p) => new Date(lastUpdated(p)).getTime() <= cutoff)
      .length;
  }, [products, now]);

  const healthScore = useMemo(() => {
    if (products.length === 0) return 100;
    const penalty =
      unpricedCount * 8 + soldOutCount * 6 + Math.min(staleCount * 2, 20);
    return Math.max(10, Math.min(100, Math.round(100 - penalty)));
  }, [products.length, unpricedCount, soldOutCount, staleCount]);

  const value = useMemo(
    () => ({
      products,
      addProduct,
      updateProduct,
      deleteProduct,
      toggleSizeSoldOut,
      markAllSoldOut,
      bulkMarkSoldOut,
      bulkDelete,
      healthScore,
      staleCount,
      unpricedCount,
      soldOutCount,
      hydrated,
    }),
    [
      products,
      addProduct,
      updateProduct,
      deleteProduct,
      toggleSizeSoldOut,
      markAllSoldOut,
      bulkMarkSoldOut,
      bulkDelete,
      healthScore,
      staleCount,
      unpricedCount,
      soldOutCount,
      hydrated,
    ],
  );

  return (
    <SellerContext.Provider value={value}>{children}</SellerContext.Provider>
  );
}

export function useSeller() {
  const ctx = useContext(SellerContext);
  if (!ctx) throw new Error("useSeller must be used inside <SellerProvider>");
  return ctx;
}

/** The live catalogue (with the seller's edits), read outside React: checkout, the register. */
export function getCatalogue(): Product[] {
  return store.peek().products;
}

/** Changes one product of the live catalogue, from inside or outside React. */
export function updateCatalogueProduct(slug: string, updates: Partial<Product>) {
  store.update((prev) => ({
    ...prev,
    products: prev.products.map((p) => (p.slug === slug ? { ...p, ...updates } : p)),
  }));
}

/** The live catalogue for components that sit above <SellerProvider> (the cart). */
export function useCatalogue() {
  const { value, hydrated } = usePersistedStore(store);
  return { products: value.products, hydrated };
}
