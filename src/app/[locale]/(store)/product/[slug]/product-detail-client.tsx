"use client";

import {
  ArrowLeft,
  ArrowRight,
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
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ProductCard } from "@/components/commerce/product-card";
import { SizeGuideDialog } from "@/components/commerce/size-guide-dialog";
import { SizePicker } from "@/components/commerce/size-picker";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getBlur,
  isLifestylePhoto,
  isOfficialProductPhoto,
  productGallerySlots,
  productCondition,
  relatedTo,
  type Product,
} from "@/data/products";
import { useStock } from "@/lib/admin/stores";
import { colorName, colorsOf, colorSwatch } from "@/lib/colors";
import { useAuth } from "@/lib/auth/google";
import {
  discountPercent,
  formatNumber,
  formatSize,
} from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/provider";
import { catalogueCopy } from "@/lib/store/catalogue-copy";
import { useStoreSettings } from "@/lib/store/store-settings";
import { useBrands } from "@/lib/store/brands";
import { sameLine, useCart } from "@/lib/store/cart";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useRecentlyViewed } from "@/lib/store/recently-viewed";
import { useSeller } from "@/lib/store/seller-store";
import {
  findVariant,
  sameShoe,
  useColorParam,
  variantParam,
  productPath,
  variantPhoto,
  variantsOf,
  type Variant,
} from "@/lib/store/variants";
import { useWishlist } from "@/lib/store/wishlist";
import { cn } from "@/lib/utils";

interface ProductDetailClientProps {
  product: Product;
  locale: Locale;
}

type GalleryItem = {
  index: number;
  isMain: boolean;
  src: string;
  label: string;
};

export function ProductDetailClient({
  product: initialProduct,
  locale,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { href, dir, t, price } = useI18n();
  const { settings } = useStoreSettings();
  const copy = catalogueCopy[locale];
  const { add, items: cartItems } = useCart();
  const { qtyOf, totalOf } = useStock();
  const { user } = useAuth();
  const { products: sellerProducts } = useSeller();
  const { nameOf: brandName } = useBrands();
  /** The product this page is for; its other colors are variants shown alongside. */
  const entry =
    sellerProducts.find((p) => p.slug === initialProduct.slug) ?? initialProduct;

  // Every color of this shoe: products sharing its name, and each product's own colors.
  const variants = useMemo(
    () => variantsOf(entry, sellerProducts),
    [entry, sellerProducts],
  );
  const showColorPhotos = settings.colorDisplay === "photos" ||
    (settings.colorDisplay === "product" && entry.colorPicker !== "swatches");
  const photos = showColorPhotos ? variants.map(variantPhoto) : [];
  const colorChoices = variants.map((variant, index) => {
    const candidate = photos[index];
    const unique = candidate && !photos.some((photo, otherIndex) => otherIndex !== index && photo === candidate);
    return { variant, photo: unique ? candidate : null };
  });
  /** Pairs of one size of a variant: only its own color, never the colors added up. */
  const variantStock = (v: Variant, size: number) =>
    qtyOf(v.product, size, v.color?.id);
  const variantTotal = (v: Variant) => totalOf(v.product, v.color?.id);

  // The chosen color lives in ?color=, so a reload or a shared link reopens it.
  // Without one, the page's own product in its first color that has pairs.
  const [colorParam, setColorParam] = useColorParam();
  const ownVariants = variants.filter((v) => v.product.slug === entry.slug);
  const variant =
    findVariant(variants, colorParam) ??
    ownVariants.find((v) => variantTotal(v) > 0) ??
    ownVariants[0] ??
    variants[0];
  /** The selected variant's product: its photos, price, sizes and stock fill the page. */
  const product = variant.product;
  const condition = productCondition(product);
  const showCondition = condition === "used" ? settings.sellUsed :
    condition === "outlet" ? settings.sellOutlet : settings.sellUsed || settings.sellOutlet;
  const selectedColor = variant.color;
  const { priced, saleOf } = useDiscountPricing();
  const { has, toggle } = useWishlist();
  const { addView } = useRecentlyViewed();

  const isLifestyle = isLifestylePhoto(product);
  const colorImage = selectedColor?.image?.trim();
  const mainBlur = getBlur(colorImage || (product.image ?? product.slug));

  // A color-specific upload shows that photo on its own until a gallery is set up for that SKU.
  const gallerySource = colorImage ? { slug: product.slug, image: colorImage } : product;
  const gallery = productGallerySlots(gallerySource).flatMap<GalleryItem>((slot) =>
    slot.src ? [{
      index: slot.index,
      isMain: slot.isMain,
      src: slot.src,
      label: slot.isMain ? t("product.mainImage") : t("product.childImage", { index: slot.index }),
    }] : [],
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const safeIdx =
    activeImageIdx >= 0 && activeImageIdx < gallery.length ? activeImageIdx : 0;
  const activeItem = gallery[safeIdx] ?? gallery[0];

  // No size is pre-selected: the add-to-cart button stays visibly inactive
  // until the buyer has actually chosen an EU size.
  const [pickedSize, setPickedSize] = useState<number | null>(null);
  const [selectedQty, setSelectedQty] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    addView(entry.slug);
  }, [addView, entry.slug]);

  const isFavorited = has(entry.slug);

  // Pairs on hand per EU size of the selected color, read live from the stock
  // store (the seller panel's counts, synced across tabs). 0 = sold out.
  const stockOf = (size: number) => variantStock(variant, size);
  const inCartOf = (size: number) =>
    cartItems.find((i) =>
      sameLine(i, { slug: product.slug, size, color: selectedColor?.id }),
    )?.qty ?? 0;

  const totalPairs = variantTotal(variant);
  const availableCount = product.sizes.filter((s) => stockOf(s) > 0).length;
  // A size stays chosen only while this color still has pairs of it.
  const selectedSize =
    pickedSize !== null && product.sizes.includes(pickedSize) && stockOf(pickedSize) > 0
      ? pickedSize
      : null;
  const selectedStock = selectedSize === null ? 0 : stockOf(selectedSize);
  const inCartForSize = selectedSize !== null ? inCartOf(selectedSize) : 0;
  const remainingForSize = Math.max(0, selectedStock - inCartForSize);
  const safeQty =
    remainingForSize > 0
      ? Math.min(Math.max(1, selectedQty), remainingForSize)
      : 0;
  const canAddMore =
    selectedSize !== null && remainingForSize > 0 && safeQty > 0;

  // Like Adidas/Nike: name the exact colorway ("Black / University Red"), not
  // the plain filter color. Only extra stock colors added on a listing have no
  // colorway of their own, so they fall back to the color's name.
  const variantLabel = (v: Variant) => {
    if (!v.color) return v.product.colorway[locale];
    if (!settings.showColorways) return colorName(v.color, locale);
    const colors = colorsOf(v.product);
    return colors.length === 1 || colors[0]?.id === v.color.id
      ? v.product.colorway[locale] || colorName(v.color, locale)
      : colorName(v.color, locale);
  };
  const showColors = settings.colorDisplay !== "off" && (colorChoices.length > 1 || selectedColor !== null);

  const handleSelectSize = (size: number) => {
    setPickedSize(size);
    setSelectedQty(1);
  };

  /** Shows another color in place: photos, price, sizes and stock all follow it. */
  const selectVariant = (next: Variant) => {
    if (next.id === variant.id) return;
    setColorParam(variantParam(next, variants));
    setActiveImageIdx(0);
    setSelectedQty(1);
    // The size carries over when the new color has it in stock (see selectedSize).
  };

  const showImage = (idx: number) =>
    setActiveImageIdx((idx + gallery.length) % gallery.length);

  const handleGalleryKeyDown = (e: React.KeyboardEvent) => {
    if (gallery.length < 2) return;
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
    if (isOfficialProductPhoto(item.src)) {
      return interactiveHover
        ? "object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
        : "object-contain";
    }
    const useLifestyleCover = isLifestyle && item.isMain;
    if (useLifestyleCover) {
      return cn(
        "object-cover object-center transition-transform duration-500",
        interactiveHover && "group-hover:scale-105",
      );
    }
    return cn(
      "object-contain p-5 sm:p-8 mix-blend-multiply dark:mix-blend-normal transition-transform duration-500",
      interactiveHover && "group-hover:scale-105",
    );
  };

  const thumbImageClass = (item: GalleryItem) => {
    if (isOfficialProductPhoto(item.src)) return "object-cover";
    const useLifestyleCover = isLifestyle && item.isMain;
    return useLifestyleCover
        ? "object-cover object-center"
        : "object-contain p-1.5 mix-blend-multiply dark:mix-blend-normal";
  };

  // Other shoes, not other colors of this one: those are the color thumbnails.
  const similarItems = useMemo(
    () => relatedTo(entry, 8).filter((p) => !sameShoe(p, entry)).slice(0, 4),
    [entry],
  );

  // Price of the chosen size (the lowest one until a size is picked), after any running discount.
  const shown = priced(product, selectedSize ?? undefined);
  const sale = saleOf(product);
  const discount =
    shown.compareAt && shown.price > 0 && shown.compareAt > shown.price
      ? discountPercent(shown.price, shown.compareAt)
      : null;

  const handleAddToCart = () => {
    if (selectedSize === null) return;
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
      const next = encodeURIComponent(href(productPath(product, sellerProducts, selectedColor?.id)));
      router.push(`${href("/login")}?next=${next}`);
      return;
    }
    // The exact variant: this color's product, the size and the color itself.
    add(product.slug, selectedSize, safeQty, selectedColor?.id);
    setSelectedQty(1);
    const picked = `EU ${formatSize(selectedSize)}${
      selectedColor ? ` · ${colorName(selectedColor, locale)}` : ""
    } × ${safeQty}`;
    toast.success(
      locale === "ku"
        ? `${product.name} (${picked}) خرایە سەبەتەوە`
        : locale === "ar"
          ? `تمت إضافة ${product.name} (${picked}) إلى السلة`
          : `${product.name} (${picked}) added to cart`,
    );
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${product.name} — Lodestar`,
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

  const activeCaption = activeItem.label;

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
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 border border-border hover:bg-secondary cursor-pointer"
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
            className="group relative w-full aspect-square bg-secondary dark:bg-card overflow-hidden"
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
                  activeItem.isMain && mainBlur
                    ? "blur"
                    : "empty"
                }
                blurDataURL={
                  activeItem.isMain ? mainBlur : undefined
                }
                sizes="(max-width: 1024px) 448px, 40vw"
                className={stageImageClass(activeItem, true)}
              />
            </button>

            {/* Top-end: Wishlist button */}
            <div className="absolute top-3.5 end-3.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => toggle(entry.slug)}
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
                      ? "fill-foreground text-foreground"
                      : "text-foreground",
                  )}
                />
              </button>
            </div>

            {/* Navigation for listings with several photos. */}
            <button
              hidden={gallery.length < 2}
              type="button"
              onClick={() => showImage(safeIdx - 1)}
              aria-label={t("product.prevPhoto")}
              className="absolute start-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              hidden={gallery.length < 2}
              type="button"
              onClick={() => showImage(safeIdx + 1)}
              aria-label={t("product.nextPhoto")}
              className="absolute end-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-background/85 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>

            {/* Bottom-start video preview badge */}
            {product.videoUrl && (
              <a
                href={product.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-3.5 start-3.5 inline-flex items-center gap-2 bg-background/90 backdrop-blur-md border border-border px-3.5 py-1.5 text-xs font-semibold hover:bg-background text-foreground transition-colors shadow-sm"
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

          <div
            hidden={gallery.length < 2}
            role="group"
            aria-label={t("product.gallerySummary")}
            className="grid grid-cols-5 gap-2 sm:gap-2.5"
          >
            {gallery.map((item) => {
              const isActive = safeIdx === item.index;
              const ariaText = `${product.name} — ${item.label}`;
              return (
                <button
                  key={item.index}
                  type="button"
                  onClick={() => setActiveImageIdx(item.index)}
                  aria-label={ariaText}
                  aria-current={isActive ? "true" : undefined}
                  title={item.label}
                  className={cn(
                    "relative aspect-square overflow-hidden border-2 bg-secondary dark:bg-card transition-all cursor-pointer",
                    isActive
                      ? "border-foreground opacity-100"
                      : "border-transparent opacity-70 hover:opacity-100",
                  )}
                >
                  <Image
                    src={item.src}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 20vw, 120px"
                    className={thumbImageClass(item)}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Details, EU Sizes with Stock Quantities, Stepper & CTA */}
        <div className="lg:col-span-7 space-y-5">
          {/* Brand & Item Code */}
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="uppercase tracking-[0.2em] text-[11px] font-bold text-foreground">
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
          <h1 className="font-heading text-3xl sm:text-5xl font-black leading-[0.95] font-stretch-condensed [word-spacing:0.15em] text-foreground">
            {product.name}
          </h1>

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
                {price(shown.price)}
              </span>
              {shown.compareAt && shown.compareAt > shown.price && (
                <>
                  <span className="text-base text-muted-foreground line-through tabular-nums">
                    {price(shown.compareAt, false)}
                  </span>
                  {discount !== null && (
                    <span className="bg-[#E01B24] text-white text-xs font-bold px-2.5 py-0.5 tabular-nums">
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
              <span className="inline-flex items-center gap-1 bg-[#E01B24]/10 px-2 py-0.5 font-bold text-[#E01B24]">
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
          <div className="text-sm leading-relaxed space-y-1 max-w-prose">
            {showCondition && (
              <p className="text-xs font-medium">{copy.condition}: {copy.conditions[condition]}</p>
            )}
            {!showColors && settings.showColorways && (
              <p className="font-bold text-foreground">
                {product.colorway[locale]}
              </p>
            )}
            <p className="text-muted-foreground">{product.description[locale]}</p>
          </div>

          {showColors && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-foreground">
                  {t("product.color")}:{" "}
                  <span className="font-semibold">{variantLabel(variant)}</span>
                  {totalPairs === 0 && (
                    <span className="ms-2 text-[11px] font-bold text-destructive">
                      {t("product.colorSoldOut")}
                    </span>
                  )}
                </p>
              </div>
              <div role="radiogroup" aria-label={t("product.color")} className="flex flex-wrap gap-2">
                {colorChoices.map(({ variant: v, photo }) => {
                  const pairs = variantTotal(v);
                  const isActive = v.id === variant.id;
                  const label = variantLabel(v);
                  const name = pairs > 0 ? label : `${label} — ${t("product.outOfStock")}`;

                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      aria-label={name}
                      title={name}
                      onClick={() => selectVariant(v)}
                      className={cn(
                        "group/color relative grid size-14 cursor-pointer place-items-center overflow-hidden border bg-secondary dark:bg-card sm:size-16",
                        isActive && "border-foreground",
                        pairs === 0 && "slash-soldout",
                        pairs === 0 && !isActive && "opacity-55",
                      )}
                    >
                      {photo ? (
                        <Image src={photo} alt="" fill sizes="64px" className="object-cover" />
                      ) : v.color ? (
                        <span
                          aria-hidden="true"
                          className="size-6 rounded-full border border-black/15"
                          style={{ background: colorSwatch(v.color) }}
                        />
                      ) : (
                        <span className="line-clamp-2 px-1 text-center text-xs">{label}</span>
                      )}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute inset-x-0 bottom-0 h-1 bg-foreground transition-opacity",
                          isActive
                            ? "opacity-100"
                            : "opacity-0 group-hover/color:opacity-40",
                        )}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* EU Size & Quantity Per Size Section */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-foreground">
                  {locale === "ku"
                    ? "قەبارە (EU)"
                    : locale === "ar"
                      ? "المقاس (EU)"
                      : "EU Size"}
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

            {/* Size Picker — sold-out sizes are struck through; pair counts stay hidden */}
            <SizePicker
              sizes={product.sizes}
              soldOutSizes={product.soldOutSizes}
              selectedSize={selectedSize}
              onSelectSize={handleSelectSize}
              stockOf={stockOf}
              inCartOf={inCartOf}
            />

            {/* Quantity selector for the selected EU size */}
            {selectedSize !== null ? (
              <div className="border border-border bg-card p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-foreground">
                      {t("product.quantityForSize", {
                        size: formatSize(selectedSize),
                      })}
                    </div>
                    {inCartForSize > 0 && (
                      <p className="text-[11px] text-muted-foreground font-medium tabular-nums">
                        {t("product.inCartShort", {
                          count: formatNumber(inCartForSize),
                        })}
                      </p>
                    )}
                  </div>

                  <div className="inline-flex h-9 items-center border border-border bg-secondary shrink-0">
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
                      onClick={() => {
                        if (safeQty >= remainingForSize) {
                          toast.warning(
                            t("product.maxStockToast", {
                              count: formatNumber(selectedStock),
                              size: formatSize(selectedSize),
                            }),
                          );
                          return;
                        }
                        setSelectedQty((q) => Math.min(remainingForSize, q + 1));
                      }}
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
            ) : availableCount === 0 ? (
              <p className="text-[11px] text-muted-foreground pt-0.5">
                {t("product.outOfStock")}
              </p>
            ) : null}
          </div>

          {/* CTA: Add to Cart */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={!canAddMore}
              aria-disabled={!canAddMore}
              className={cn(
                "w-full h-13 font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all px-5",
                canAddMore
                  ? "bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98] cursor-pointer"
                  : "bg-secondary text-muted-foreground cursor-not-allowed",
              )}
            >
              <ShoppingBag className="w-5 h-5 shrink-0" />
              <span className="truncate">{t("product.addToCart")}</span>
            </button>
          </div>

          {/* Store Guarantees Card */}
          <div className="grid grid-cols-2 gap-6 pt-5 border-t border-border text-xs">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-foreground shrink-0" />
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

            <div className="flex items-start gap-2.5">
              <Truck className="w-5 h-5 text-foreground shrink-0" />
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
        <div className="mt-16 sm:mt-24 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-heading text-3xl sm:text-5xl font-black leading-[0.95] font-stretch-condensed [word-spacing:0.15em] text-foreground">
              {locale === "ku"
                ? "کاڵای هاوشێوە"
                : locale === "ar"
                  ? "منتجات مشابهة"
                  : "Similar Pairs"}
            </h2>
            <Link
              href={href("/shop")}
              className="shrink-0 text-xs font-bold text-foreground inline-flex items-center gap-1 hover:underline"
            >
              {t("home.viewAll")}
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {similarItems.map((item) => (
              <ProductCard key={item.slug} product={item} />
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
          {/* Title kept for screen readers only: the dialog shows just the photo and arrows */}
          <DialogTitle className="sr-only">{product.name}</DialogTitle>

          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative aspect-square max-h-[68vh] w-full overflow-hidden bg-secondary dark:bg-card"
          >
            <Image
              src={activeItem.src}
              alt={`${product.name} — ${activeCaption}`}
              fill
              sizes="(max-width: 768px) 100vw, 720px"
              className={stageImageClass(activeItem, false)}
            />
            <button
              hidden={gallery.length < 2}
              type="button"
              onClick={() => showImage(safeIdx - 1)}
              aria-label={t("product.prevPhoto")}
              className="absolute start-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/90 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background shadow-md cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
            <button
              hidden={gallery.length < 2}
              type="button"
              onClick={() => showImage(safeIdx + 1)}
              aria-label={t("product.nextPhoto")}
              className="absolute end-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-background/90 backdrop-blur-md border border-border flex items-center justify-center text-foreground hover:bg-background shadow-md cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 rtl:rotate-180" />
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Size Guide Modal */}
      <SizeGuideDialog open={sizeGuideOpen} onOpenChange={setSizeGuideOpen} />
    </div>
  );
}
