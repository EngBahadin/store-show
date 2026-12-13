"use client";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  ZoomIn,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { SizeGuideDialog } from "@/components/commerce/size-guide-dialog";
import { LOW_STOCK_PAIRS, SizePicker } from "@/components/commerce/size-picker";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getBlur,
  isLifestylePhoto,
  PRODUCT_GALLERY_SIZE,
  productGallerySlots,
  productImage,
  relatedTo,
  type Product,
} from "@/data/products";
import { useStock } from "@/lib/admin/stores";
import { colorName, colorsOf, colorSwatch } from "@/lib/colors";
import { useAuth } from "@/lib/auth/google";
import {
  discountPercent,
  formatNumber,
  formatPrice,
  formatRelativeTime,
  formatSize,
} from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import type { MessageKey } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";
import { useBrands } from "@/lib/store/brands";
import { useCart } from "@/lib/store/cart";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useMountTime } from "@/lib/store/persisted";
import { useRecentlyViewed } from "@/lib/store/recently-viewed";
import { useSeller } from "@/lib/store/seller-store";
import { useWishlist } from "@/lib/store/wishlist";
import { cn } from "@/lib/utils";

interface ProductDetailClientProps {
  product: Product;
  locale: Locale;
}

/**
 * Distinct non-mirrored detail framings used when a product's 4 child image
 * slots do not yet have dedicated uploaded files (`product.images`). As soon as
 * a real child photo is provided in Admin or `src/data/products.ts`, it renders
 * unmodified at full scale.
 */
const DEFAULT_CHILD_VIEWS: readonly {
  frameClass: string;
  labelKey: MessageKey;
}[] = [
  { frameClass: "scale-[1.28] origin-[50%_54%]", labelKey: "product.viewProfile" },
  { frameClass: "scale-[1.58] origin-[16%_55%]", labelKey: "product.viewSideLeft" },
  { frameClass: "scale-[1.58] origin-[84%_55%]", labelKey: "product.viewSideRight" },
  { frameClass: "scale-[1.5] origin-[50%_72%]", labelKey: "product.viewSole" },
];

type GalleryItem = {
  index: number;
  childNumber: number | null;
  isMain: boolean;
  isCustom: boolean;
  src: string;
  label: string;
  viewHint: string | null;
  frameClass: string;
};

export function ProductDetailClient({
  product: initialProduct,
  locale,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { href, dir, t } = useI18n();
  const { add, items: cartItems } = useCart();
  const { qtyOf, totalOf } = useStock();
  const { user } = useAuth();
  const { products: sellerProducts } = useSeller();
  const { nameOf: brandName } = useBrands();
  const product =
    sellerProducts.find((p) => p.slug === initialProduct.slug) ?? initialProduct;
  const { priced, saleOf } = useDiscountPricing();
  const { has, toggle } = useWishlist();
  const { addView } = useRecentlyViewed();

  const isLifestyle = isLifestylePhoto(product);
  const mainBlur = getBlur(product.image ?? product.slug);

  // Always 5 images: slot 0 is the main image, slots 1–4 are the 4 child images.
  const gallery = useMemo<GalleryItem[]>(() => {
    const mainSrc = productImage(product);
    return productGallerySlots(product).map((slot) => {
      if (slot.isMain) {
        return {
          index: 0,
          childNumber: null,
          isMain: true,
          isCustom: true,
          src: mainSrc,
          label: t("product.mainImage"),
          viewHint: null,
          frameClass: "",
        };
      }
      const childNum = slot.childNumber!;
      const hasCustom = slot.src !== null;
      const preset = DEFAULT_CHILD_VIEWS[childNum - 1] ?? DEFAULT_CHILD_VIEWS[0];
      return {
        index: slot.index,
        childNumber: childNum,
        isMain: false,
        isCustom: hasCustom,
        src: slot.src ?? mainSrc,
        label: t("product.childImage", { index: childNum }),
        viewHint: hasCustom ? null : t(preset.labelKey),
        frameClass: hasCustom ? "" : preset.frameClass,
      };
    });
  }, [product, t]);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const safeIdx =
    activeImageIdx >= 0 && activeImageIdx < gallery.length ? activeImageIdx : 0;
  const activeItem = gallery[safeIdx] ?? gallery[0];

  // No size is pre-selected: the add-to-cart button stays visibly inactive
  // until the buyer has actually chosen an EU size.
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [selectedQty, setSelectedQty] = useState(1);
  // Picked from the color dropdown that opens once an EU size is chosen.
  const [selectedColorId, setSelectedColorId] = useState<string | null>(null);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    addView(product.slug);
  }, [addView, product.slug]);

  // Real clock, frozen at hydration (see useMountTime) — used only to render
  // an honest "added X ago" line straight from the product's own `addedAt`.
  const now = useMountTime(new Date(product.addedAt).getTime());
  const addedLabel =
    locale === "ku"
      ? `زیادکراوە ${formatRelativeTime(product.addedAt, now, locale)}`
      : locale === "ar"
        ? `أُضيف ${formatRelativeTime(product.addedAt, now, locale)}`
        : `Added ${formatRelativeTime(product.addedAt, now, locale)}`;

  const currency = locale === "en" ? "IQD" : "د.ع";
  const isFavorited = has(product.slug);

  // Pairs on hand per EU size, synced live with the admin stock store (0 = sold out).
  const stockOf = (size: number) => qtyOf(product, size);
  const inCartOf = (size: number) =>
    cartItems.find((i) => i.slug === product.slug && i.size === size)?.qty ?? 0;

  const totalPairs = totalOf(product);
  const availableCount = product.sizes.filter((s) => stockOf(s) > 0).length;
  const productColors = colorsOf(product);
  const needsColor = productColors.length > 0;
  const selectedColor =
    productColors.find((c) => c.id === selectedColorId) ?? null;
  const colorStockOf = (colorId: string) =>
    selectedSize !== null ? qtyOf(product, selectedSize, colorId) : 0;
  // Pairs of the chosen size, narrowed to the chosen color once one is picked.
  const selectedStock =
    selectedSize === null
      ? 0
      : selectedColor
        ? colorStockOf(selectedColor.id)
        : stockOf(selectedSize);
  const inCartForSize = selectedSize !== null ? inCartOf(selectedSize) : 0;
  const remainingForSize = Math.max(0, selectedStock - inCartForSize);
  const safeQty =
    remainingForSize > 0
      ? Math.min(Math.max(1, selectedQty), remainingForSize)
      : 0;
  const canAddMore =
    selectedSize !== null &&
    (!needsColor || selectedColor !== null) &&
    remainingForSize > 0 &&
    safeQty > 0;

  const pairUnit = (count: number) =>
    count === 1 ? t("product.pair") : t("product.pairs");

  const handleSelectSize = (size: number) => {
    setSelectedSize(size);
    setSelectedQty(1);
    // Keep the color if it is still in stock for the new size, otherwise ask again.
    setSelectedColorId((prev) =>
      prev && qtyOf(product, size, prev) > 0 ? prev : null,
    );
  };

  const showImage = (idx: number) =>
    setActiveImageIdx((idx + gallery.length) % gallery.length);

  const handleGalleryKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      showImage(dir === "rtl" ? safeIdx - 1 : safeIdx + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      showImage(dir === "rtl" ? safeIdx + 1 : safeIdx - 1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === "number") {
      const delta = endX - touchStartXRef.current;
      if (Math.abs(delta) > 40) {
        const swipeNext = dir === "rtl" ? delta > 0 : delta < 0;
        showImage(swipeNext ? safeIdx + 1 : safeIdx - 1);
      }
    }
    touchStartXRef.current = null;
  };

  const stageImageClass = (item: GalleryItem, interactiveHover: boolean) => {
    const useLifestyleCover = isLifestyle && (item.isMain || !item.isCustom);
    if (useLifestyleCover) {
      return cn(
        "object-cover object-center transition-transform duration-500",
        item.isCustom
          ? interactiveHover && "group-hover:scale-105"
          : item.frameClass,
      );
    }
    return cn(
      "object-contain p-5 sm:p-8 drop-shadow-sm transition-transform duration-500",
      item.isCustom
        ? interactiveHover && "group-hover:scale-105"
        : item.frameClass,
    );
  };

  const thumbImageClass = (item: GalleryItem) => {
    const useLifestyleCover = isLifestyle && (item.isMain || !item.isCustom);
    return cn(
      useLifestyleCover ? "object-cover object-center" : "object-contain p-1.5",
      !item.isCustom && item.frameClass,
    );
  };

  const similarItems = useMemo(() => relatedTo(product, 4), [product]);

  // Price of the chosen size (the lowest one until a size is picked), after any running discount.
  const shown = priced(product, selectedSize ?? undefined);
  const sale = saleOf(product);
  const discount =
    shown.compareAt && shown.price > 0 && shown.compareAt > shown.price
      ? discountPercent(shown.price, shown.compareAt)
      : null;

  const handleAddToCart = () => {
    if (selectedSize === null) return;
    if (needsColor && !selectedColor) {
      toast.error(
        locale === "ku"
          ? "تکایە ڕەنگێک هەڵبژێرە"
          : locale === "ar"
            ? "يرجى اختيار اللون"
            : "Please choose a color",
      );
      return;
    }
    if (!canAddMore) {
      toast.error(
        t("product.maxStockToast", {
          count: formatNumber(selectedStock),
          size: formatSize(selectedSize),
        }),
      );
      return;
    }
    // Adding to the cart needs a signed-in (Google) account.
    if (!user) {
      toast.info(
        locale === "ku"
          ? "تکایە سەرەتا بە جیمەیڵ بچۆ ژوورەوە"
          : locale === "ar"
            ? "يرجى تسجيل الدخول بحساب Gmail أولاً"
            : "Please sign in with Gmail first",
      );
      const next = encodeURIComponent(href(`/product/${product.slug}/`));
      router.push(`${href("/login")}?next=${next}`);
      return;
    }
    add(product.slug, selectedSize, safeQty);
    setSelectedQty(1);
    const variant = `EU ${formatSize(selectedSize)}${
      selectedColor ? ` · ${colorName(selectedColor, locale)}` : ""
    } × ${safeQty}`;
    toast.success(
      locale === "ku"
        ? `${product.name} (${variant}) خرایە سەبەتەوە`
        : locale === "ar"
          ? `تمت إضافة ${product.name} (${variant}) إلى السلة`
          : `${product.name} (${variant}) added to cart`,
    );
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} — RAVEN`,
          text: product.description[locale],
          url: window.location.href,
        });
      } catch {
        // cancelled
      }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      toast.success(t("product.linkCopied"));
    }
  };

  const activeCaption = activeItem.viewHint
    ? `${activeItem.label} · ${activeItem.viewHint}`
    : activeItem.label;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 text-foreground transition-colors">
      {/* Top Breadcrumbs / Back navigation */}
      <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t("product.back")}
            className="p-2 -ms-2 hover:bg-secondary rounded-full text-foreground transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
            <Link href={href("/")} className="hover:text-foreground">
              {t("nav.home")}
            </Link>
            <span>/</span>
            <Link href={href("/shop")} className="hover:text-foreground">
              {t("nav.shop")}
            </Link>
            <span>/</span>
            <span className="text-foreground font-semibold truncate max-w-[200px]">
              {product.name}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-lg border border-border hover:bg-secondary cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>{t("product.share")}</span>
        </button>
      </div>

      {/* Main Product Layout: 2 Columns on Desktop, Single Column on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column: 5-Image Showcase (1 Main Image + 4 Child Images) */}
        <div
          className="lg:col-span-5 w-full max-w-md mx-auto lg:max-w-none space-y-3"
          onKeyDown={handleGalleryKeyDown}
        >
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="group relative w-full aspect-square bg-white dark:bg-secondary/25 rounded-lg overflow-hidden border border-border shadow-sm"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`${product.name} — ${activeCaption} (${t("product.clickToZoom")})`}
              className="relative block w-full h-full cursor-zoom-in overflow-hidden"
            >
              <Image
                src={activeItem.src}
                alt={`${product.name} — ${activeCaption}`}
                fill
                priority={activeItem.isMain}
                placeholder={
                  (activeItem.isMain || !activeItem.isCustom) && mainBlur
                    ? "blur"
                    : "empty"
                }
                blurDataURL={
                  activeItem.isMain || !activeItem.isCustom ? mainBlur : undefined
                }
                sizes="(max-width: 1024px) 448px, 40vw"
                className={stageImageClass(activeItem, true)}
              />
            </button>

            {/* Top-start: Stock + Active photo role badge */}
            <div className="pointer-events-none absolute top-3.5 start-3.5 flex flex-wrap items-center gap-1.5 max-w-[70%]">
              <span className="bg-background/85 backdrop-blur-md border border-border text-foreground text-[11px] font-bold px-3 py-1 rounded-lg shadow-sm tabular-nums">
                {availableCount === 0 || totalPairs === 0
                  ? t("product.outOfStock")
                  : `${t("product.inStock")} · ${t("product.totalPairs", {
                      count: formatNumber(totalPairs),
                    })}`}
              </span>
              <span
                className={cn(
                  "text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-sm border",
                  activeItem.isMain
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background/85 backdrop-blur-md text-foreground border-border",
                )}
              >
                {activeItem.isMain ? t("product.mainImage") : activeItem.label}
              </span>
            </div>

            {/* Top-end: Wishlist + Zoom buttons */}
            <div className="absolute top-3.5 end-3.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => toggle(product.slug)}
                aria-label={
                  isFavorited
                    ? t("product.removeFromWishlist")
                    : t("product.addToWishlist")
                }
                className="w-10 h-10 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-md cursor-pointer"
              >
                <Heart
                  className={cn(
                    "w-4 h-4",
                    isFavorited
                      ? "fill-[#E01B24] text-[#E01B24]"
                      : "text-foreground",
                  )}
                />
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label={t("product.clickToZoom")}
                title={t("product.clickToZoom")}
                className="w-10 h-10 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-md cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Prev / Next arrows across all 5 photos */}
            <button
              type="button"
              onClick={() => showImage(safeIdx - 1)}
              aria-label={t("product.prevPhoto")}
              className="absolute start-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => showImage(safeIdx + 1)}
              aria-label={t("product.nextPhoto")}
              className="absolute end-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>

            {/* Bottom-end photo counter (always X / 5) */}
            <span
              className="pointer-events-none absolute bottom-3.5 end-3.5 bg-background/85 backdrop-blur-md border border-border text-foreground text-[11px] font-bold px-2.5 py-1 rounded-lg tabular-nums shadow-sm"
              dir="ltr"
            >
              {safeIdx + 1} / {PRODUCT_GALLERY_SIZE}
            </span>

            {/* Bottom-start video preview badge */}
            {product.videoUrl && (
              <a
                href={product.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-3.5 start-3.5 inline-flex items-center gap-2 bg-background/90 backdrop-blur-md border border-border rounded-lg px-3.5 py-1.5 text-xs font-semibold hover:bg-background text-foreground transition-colors shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-foreground text-foreground" />
                <span>
                  {locale === "ku"
                    ? "ڤیدیۆی کاڵا"
                    : locale === "ar"
                      ? "فيديو المنتج"
                      : "Watch Video"}
                </span>
              </a>
            )}
          </div>

          {/* 5-Image Thumbnail Strip: Slot 1 = Main Image, Slots 2–5 = 4 Child Images */}
          <div
            role="group"
            aria-label={t("product.gallerySummary")}
            className="grid grid-cols-5 gap-2 sm:gap-2.5"
          >
            {gallery.map((item) => {
              const isActive = safeIdx === item.index;
              const ariaText = item.viewHint
                ? `${product.name} — ${item.label} (${item.viewHint})`
                : `${product.name} — ${item.label}`;
              return (
                <button
                  key={item.index}
                  type="button"
                  onClick={() => setActiveImageIdx(item.index)}
                  aria-label={ariaText}
                  aria-current={isActive ? "true" : undefined}
                  title={item.viewHint ? `${item.label} · ${item.viewHint}` : item.label}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-lg border-2 bg-white dark:bg-secondary/30 transition-all cursor-pointer",
                    isActive
                      ? "border-primary ring-2 ring-primary/25 opacity-100"
                      : "border-border opacity-75 hover:opacity-100 hover:border-foreground/40",
                  )}
                >
                  <Image
                    src={item.src}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 20vw, 120px"
                    className={thumbImageClass(item)}
                  />
                  {item.isMain ? (
                    <span className="absolute inset-x-0 bottom-0 bg-primary/95 py-0.5 text-center text-[8px] sm:text-[9px] font-bold uppercase tracking-wide text-primary-foreground leading-tight">
                      {t("product.mainBadge")}
                    </span>
                  ) : (
                    <span
                      dir="ltr"
                      className={cn(
                        "absolute bottom-1 end-1 min-w-4 h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums border",
                        isActive
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background/85 text-foreground border-border/80 backdrop-blur-xs",
                      )}
                    >
                      {item.childNumber}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 px-0.5 text-[11px] text-muted-foreground">
            <span>{t("product.gallerySummary")}</span>
            <span className="font-medium text-foreground truncate">
              {activeCaption}
            </span>
          </div>
        </div>

        {/* Right Column: Details, EU Sizes with Stock Quantities, Stepper & CTA */}
        <div className="lg:col-span-7 space-y-5">
          {/* Brand & Item Code */}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="uppercase tracking-wider font-bold text-foreground bg-secondary px-2.5 py-1 rounded-md">
              {brandName(product.brand)}
            </span>
            <span>
              {locale === "ku"
                ? "کۆدی کاڵا"
                : locale === "ar"
                  ? "رمز المنتج"
                  : "Code"}
              :{" "}
              <span className="font-mono text-foreground font-semibold">
                {product.code}
              </span>
            </span>
          </div>

          {/* Product Name */}
          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground leading-snug tracking-tight">
            {product.name}
          </h1>

          {/* Honest freshness line — real addedAt */}
          <p className="text-[11px] text-muted-foreground -mt-3">{addedLabel}</p>

          {/* Pricing line */}
          {product.price === 0 ? (
            <div className="text-lg font-bold text-muted-foreground">
              {locale === "ku"
                ? "داوای نرخ بکە"
                : locale === "ar"
                  ? "طلب السعر"
                  : "Price on request"}
            </div>
          ) : (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                {formatPrice(shown.price, currency)}
              </span>
              {shown.compareAt && shown.compareAt > shown.price && (
                <>
                  <span className="text-base text-muted-foreground line-through tabular-nums">
                    {formatPrice(shown.compareAt, "").trim()}
                  </span>
                  {discount !== null && (
                    <span className="bg-[#E01B24] text-white text-xs font-bold px-2.5 py-0.5 rounded-lg tabular-nums">
                      {`-${discount}%`}
                    </span>
                  )}
                </>
              )}
            </div>
          )}

          {/* The running sale, and which sizes it covers when it isn't all of them */}
          {sale && (
            <div className="-mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#E01B24]/10 px-2 py-0.5 font-bold text-[#E01B24]">
                <Tag className="size-3" />
                {sale.discount.name}
              </span>
              {!sale.allSizes && (
                <span className="text-muted-foreground">
                  {locale === "ku"
                    ? "نرخی داشکاو بۆ قەبارەکانی"
                    : locale === "ar"
                      ? "سعر التخفيض للمقاسات"
                      : "Sale price on sizes"}{" "}
                  <span className="font-semibold text-foreground tabular-nums" dir="ltr">
                    EU {sale.sizes.map(formatSize).join(", ")}
                  </span>
                </span>
              )}
            </div>
          )}

          {/* Colorway & Short Details */}
          <div className="p-3.5 rounded-lg bg-secondary/50 border border-border text-xs leading-relaxed space-y-1">
            <p className="font-bold text-foreground">
              {product.colorway[locale]}
            </p>
            <p className="text-muted-foreground">{product.description[locale]}</p>
          </div>

          {/* Colors this product comes in, with pairs left (of the chosen EU size, once one is picked) */}
          {needsColor && selectedSize === null && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-foreground">
                {locale === "ku"
                  ? "ڕەنگەکان"
                  : locale === "ar"
                    ? "الألوان"
                    : "Colors"}
              </span>
              <ul className="flex flex-wrap gap-1.5">
                {productColors.map((c) => {
                  const pairs = totalOf(product, c.id);
                  return (
                    <li
                      key={c.id}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-secondary/50 px-2.5 text-xs font-medium",
                        pairs === 0 && "opacity-45 line-through",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="size-3.5 rounded-full border border-black/20 dark:border-white/30"
                        style={{ background: colorSwatch(c) }}
                      />
                      {colorName(c, locale)}
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {formatNumber(pairs)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* EU Size & Quantity Per Size Section */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-foreground">
                  {locale === "ku"
                    ? "قەبارە و بڕی بەردەست (EU)"
                    : locale === "ar"
                      ? "المقاس والكمية المتوفرة (EU)"
                      : "EU Size & Quantity"}
                </span>
                <span className="inline-flex items-center rounded-lg bg-secondary border border-border px-2 py-0.5 text-[10px] font-bold text-muted-foreground tabular-nums">
                  {totalPairs > 0
                    ? `${t("product.totalPairs", {
                        count: formatNumber(totalPairs),
                      })} · ${t("product.sizesLeft", {
                        available: availableCount,
                        total: product.sizes.length,
                      })}`
                    : t("product.outOfStock")}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="text-xs text-muted-foreground underline hover:text-foreground transition-colors cursor-pointer"
              >
                {t("product.sizeGuide")}
              </button>
            </div>

            {/* Scarcity note when only 1–2 EU sizes remain */}
            {availableCount > 0 && availableCount <= 2 && (
              <div className="inline-flex items-center gap-1.5 bg-[#E01B24]/10 border border-[#E01B24]/30 text-[#E01B24] text-[11px] font-bold px-2.5 py-1 rounded-lg">
                {locale === "ku"
                  ? `تەنها ${availableCount} قەبارە ماوە`
                  : locale === "ar"
                    ? `تبقّى ${availableCount} مقاسات فقط`
                    : `Only ${availableCount} ${availableCount === 1 ? "size" : "sizes"} left`}
              </div>
            )}

            {/* Size Picker — every EU size shows its exact available pair quantity */}
            <SizePicker
              sizes={product.sizes}
              soldOutSizes={product.soldOutSizes}
              selectedSize={selectedSize}
              onSelectSize={handleSelectSize}
              stockOf={stockOf}
              inCartOf={inCartOf}
            />

            {/* Color dropdown — appears once an EU size is clicked */}
            {selectedSize !== null && needsColor && (
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-foreground">
                  {locale === "ku" ? "ڕەنگ" : locale === "ar" ? "اللون" : "Color"}
                  <span className="ms-1.5 font-normal text-muted-foreground" dir="ltr">
                    · EU {formatSize(selectedSize)}
                  </span>
                </span>
                <Select
                  items={productColors.map((c) => ({
                    value: c.id,
                    label: colorName(c, locale),
                  }))}
                  value={selectedColorId}
                  onValueChange={(v) => {
                    setSelectedColorId(v ?? null);
                    setSelectedQty(1);
                  }}
                >
                  <SelectTrigger
                    aria-label={
                      locale === "ku" ? "ڕەنگ" : locale === "ar" ? "اللون" : "Color"
                    }
                    className={cn(
                      "h-11 w-full bg-card text-sm",
                      !selectedColor && "border-primary/60 ring-2 ring-primary/15",
                    )}
                  >
                    <SelectValue>
                      {() =>
                        selectedColor ? (
                          <span className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="size-4 rounded-full border border-black/20 dark:border-white/30"
                              style={{ background: colorSwatch(selectedColor) }}
                            />
                            <span className="font-semibold">
                              {colorName(selectedColor, locale)}
                            </span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {formatNumber(colorStockOf(selectedColor.id))}{" "}
                              {pairUnit(colorStockOf(selectedColor.id))}
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {locale === "ku"
                              ? "ڕەنگێک هەڵبژێرە"
                              : locale === "ar"
                                ? "اختر اللون"
                                : "Choose a color"}
                          </span>
                        )
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {productColors.map((c) => {
                      const pairs = colorStockOf(c.id);
                      return (
                        <SelectItem key={c.id} value={c.id} disabled={pairs <= 0}>
                          <span
                            aria-hidden="true"
                            className="size-3.5 rounded-full border border-black/20 dark:border-white/30"
                            style={{ background: colorSwatch(c) }}
                          />
                          <span className={cn(pairs <= 0 && "line-through")}>
                            {colorName(c, locale)}
                          </span>
                          <span
                            className={cn(
                              "ms-auto text-xs tabular-nums",
                              pairs <= 0
                                ? "text-muted-foreground"
                                : pairs <= LOW_STOCK_PAIRS
                                  ? "text-destructive"
                                  : "text-success",
                            )}
                          >
                            {pairs <= 0 ? t("product.outShort") : formatNumber(pairs)}
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Compact legend */}
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[10px] text-muted-foreground pt-0.5">
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
                {t("product.inStock")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-destructive" />
                {t("product.lowStockLabel")} (≤{LOW_STOCK_PAIRS})
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-muted-foreground/35"
                />
                {t("product.soldOutSize")} (0)
              </span>
            </div>

            {/* Quantity selector for the selected EU size */}
            {selectedSize !== null ? (
              <div className="rounded-lg border border-border bg-card p-3.5 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-foreground">
                      {t("product.quantityForSize", {
                        size: formatSize(selectedSize),
                      })}
                    </div>
                    <p
                      className={cn(
                        "text-[11px] font-semibold tabular-nums",
                        selectedStock <= LOW_STOCK_PAIRS
                          ? "text-destructive"
                          : "text-success",
                      )}
                    >
                      {t("product.availableStock", {
                        count: formatNumber(selectedStock),
                        unit: pairUnit(selectedStock),
                      })}
                      {inCartForSize > 0 && (
                        <span className="text-muted-foreground font-medium">
                          {" · "}
                          {t("product.inCartShort", {
                            count: formatNumber(inCartForSize),
                          })}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="inline-flex h-9 items-center rounded-lg border border-border bg-secondary shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedQty((q) => Math.max(1, q - 1))}
                      disabled={remainingForSize <= 0 || safeQty <= 1}
                      aria-label={t("cart.decrease")}
                      className="flex h-full w-9 items-center justify-center text-foreground hover:bg-background/60 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed rounded-s-lg"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span
                      dir="ltr"
                      className="w-9 text-center text-xs font-extrabold tabular-nums text-foreground"
                    >
                      {safeQty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedQty((q) => Math.min(remainingForSize, q + 1))
                      }
                      disabled={remainingForSize <= 0 || safeQty >= remainingForSize}
                      aria-label={t("cart.increase")}
                      className="flex h-full w-9 items-center justify-center text-foreground hover:bg-background/60 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed rounded-e-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {remainingForSize === 0 && (
                  <p className="text-[11px] font-medium text-destructive">
                    {t("product.allInCart", {
                      count: formatNumber(selectedStock),
                      size: formatSize(selectedSize),
                    })}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground pt-0.5">
                {availableCount === 0
                  ? t("product.outOfStock")
                  : t("product.pickSizeHint")}
              </p>
            )}
          </div>

          {/* CTA: Add to Cart */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={!canAddMore}
              aria-disabled={!canAddMore}
              className={cn(
                "w-full h-13 rounded-lg font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all shadow-lg px-5",
                canAddMore
                  ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98] hover:shadow-xl cursor-pointer"
                  : "bg-secondary text-muted-foreground shadow-none cursor-not-allowed",
              )}
            >
              <ShoppingBag className="w-5 h-5 shrink-0" />
              <span className="truncate">
                {t("product.addToCart")}
                {canAddMore && selectedSize !== null && (
                  <span className="font-semibold opacity-90 tabular-nums" dir="ltr">
                    {" · "}EU {formatSize(selectedSize)}
                    {selectedColor && ` · ${colorName(selectedColor, locale)}`} × {safeQty}
                  </span>
                )}
                {canAddMore && product.price > 0 && safeQty > 1 && (
                  <span className="font-extrabold tabular-nums">
                    {" — "}
                    {formatPrice(shown.price * safeQty, currency)}
                  </span>
                )}
              </span>
            </button>
          </div>

          {/* Store Guarantees Card */}
          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border text-xs">
            <div className="flex items-center gap-2 p-3 rounded-lg bg-secondary/40 border border-border">
              <ShieldCheck className="w-4 h-4 text-[#E01B24] shrink-0" />
              <div>
                <p className="font-bold text-foreground">
                  {locale === "ku"
                    ? "100% ڕەسەن"
                    : locale === "ar"
                      ? "100% أصلي"
                      : "100% Authentic"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {locale === "ku"
                    ? "ڕاستەوخۆ لە ڕەفەوە"
                    : locale === "ar"
                      ? "مباشرة من الرف"
                      : "Direct from shelves"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-3 rounded-lg bg-secondary/40 border border-border">
              <Truck className="w-4 h-4 text-[#E01B24] shrink-0" />
              <div>
                <p className="font-bold text-foreground">
                  {locale === "ku"
                    ? "گەیاندنی خێرا"
                    : locale === "ar"
                      ? "توصيل سريع"
                      : "Fast Delivery"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {locale === "ku"
                    ? "سلێمانی و تەواوی عێراق"
                    : locale === "ar"
                      ? "السليمانية وكل العراق"
                      : "Sulaymaniyah & all Iraq"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Similar Items Section */}
      {similarItems.length > 0 && (
        <div className="mt-14 border-t border-border pt-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">
              {locale === "ku"
                ? "کاڵای هاوشێوە"
                : locale === "ar"
                  ? "منتجات مشابهة"
                  : "Similar Pairs"}
            </h2>
            <Link
              href={href("/shop")}
              className="text-xs text-muted-foreground hover:text-foreground font-semibold"
            >
              {t("home.viewAll")}
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {similarItems.map((item) => (
              <Link
                key={item.slug}
                href={href(`/product/${item.slug}`)}
                className="group flex flex-col space-y-2 p-2.5 rounded-lg border border-border/80 bg-white dark:bg-card hover:border-foreground/30 transition-all shadow-2xs"
              >
                <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-white dark:bg-secondary/20">
                  <Image
                    src={productImage(item)}
                    alt={item.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 25vw"
                    placeholder={getBlur(item.slug) ? "blur" : "empty"}
                    blurDataURL={getBlur(item.slug)}
                    className={cn(
                      isLifestylePhoto(item)
                        ? "object-cover object-center"
                        : "object-contain p-2.5 sm:p-3",
                      "transition-transform duration-300 group-hover:scale-105",
                    )}
                  />
                </div>
                <div>
                  <div className="text-xs font-bold text-foreground line-clamp-1 group-hover:underline">
                    {item.name}
                  </div>
                  <div className="text-xs font-extrabold text-foreground mt-1 tabular-nums">
                    {item.price > 0
                      ? formatPrice(item.price, currency)
                      : locale === "ku"
                        ? "داوای نرخ"
                        : locale === "ar"
                          ? "طلب السعر"
                          : "Ask price"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox Image Dialog (browse all 5 images zoomed in) */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent
          onKeyDown={handleGalleryKeyDown}
          className="sm:max-w-2xl p-0 gap-0 overflow-hidden"
        >
          <DialogHeader className="border-b border-border px-4 py-3 pe-12">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 flex-wrap">
              <span className="truncate">{product.name}</span>
              <span
                className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded-lg",
                  activeItem.isMain
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-foreground border border-border",
                )}
              >
                {activeCaption}
              </span>
              <span
                className="text-xs font-semibold text-muted-foreground tabular-nums ms-auto"
                dir="ltr"
              >
                {safeIdx + 1} / {PRODUCT_GALLERY_SIZE}
              </span>
            </DialogTitle>
          </DialogHeader>

          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative aspect-square max-h-[68vh] w-full overflow-hidden bg-white dark:bg-secondary/25"
          >
            <Image
              src={activeItem.src}
              alt={`${product.name} — ${activeCaption}`}
              fill
              sizes="(max-width: 768px) 100vw, 720px"
              className={stageImageClass(activeItem, false)}
            />
            <button
              type="button"
              onClick={() => showImage(safeIdx - 1)}
              aria-label={t("product.prevPhoto")}
              className="absolute start-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/90 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background shadow-md cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => showImage(safeIdx + 1)}
              aria-label={t("product.nextPhoto")}
              className="absolute end-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/90 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background shadow-md cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 rtl:rotate-180" />
            </button>
          </div>

          <div className="grid grid-cols-5 gap-2 border-t border-border bg-card p-3">
            {gallery.map((item) => {
              const isActive = safeIdx === item.index;
              return (
                <button
                  key={item.index}
                  type="button"
                  onClick={() => setActiveImageIdx(item.index)}
                  aria-label={item.label}
                  aria-current={isActive ? "true" : undefined}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-lg border-2 bg-white dark:bg-secondary/30 transition-all cursor-pointer",
                    isActive
                      ? "border-primary ring-2 ring-primary/25 opacity-100"
                      : "border-border opacity-70 hover:opacity-100",
                  )}
                >
                  <Image
                    src={item.src}
                    alt=""
                    fill
                    sizes="96px"
                    className={thumbImageClass(item)}
                  />
                  {item.isMain ? (
                    <span className="absolute inset-x-0 bottom-0 bg-primary/95 py-px text-center text-[8px] font-bold uppercase text-primary-foreground">
                      {t("product.mainBadge")}
                    </span>
                  ) : (
                    <span
                      dir="ltr"
                      className="absolute bottom-1 end-1 min-w-3.5 h-3.5 px-1 rounded-full bg-background/85 text-foreground text-[8px] font-bold flex items-center justify-center tabular-nums border border-border/70"
                    >
                      {item.childNumber}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Size Guide Modal */}
      <SizeGuideDialog open={sizeGuideOpen} onOpenChange={setSizeGuideOpen} />
    </div>
  );
}
