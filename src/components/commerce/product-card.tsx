"use client";

import { Heart } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { getBlur, isLifestylePhoto, isOfficialProductPhoto, productImage, type Product } from "@/data/products";
import { discountPercent, formatSize } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { useDiscountPricing } from "@/lib/store/discounts";
import { useCatalogue } from "@/lib/store/seller-store";
import { productPath } from "@/lib/store/variants";
import { useWishlist } from "@/lib/store/wishlist";

interface ProductCardProps {
  /** The catalogue product at its own price; live discounts are applied here. */
  product: Product;
  priority?: boolean;
}

export function ProductCard({ product: listed, priority = false }: ProductCardProps) {
  const { href, t, price } = useI18n();
  const { has, toggle } = useWishlist();
  const { priced } = useDiscountPricing();
  // Price and compare-at price after any discount running on the website.
  const product = priced(listed);
  // A color the seller added later has no page of its own: it opens selected
  // on the page of the same shoe.
  const { products: catalogue } = useCatalogue();
  const link = href(productPath(listed, catalogue));

  const isFavorited = has(product.slug);
  const photo = productImage(product);
  const fillsTile = isLifestylePhoto(product) || isOfficialProductPhoto(photo);
  const blur = getBlur(product.image ?? product.slug);

  const isSoldOut =
    product.stock === 0 ||
    (product.soldOutSizes &&
      product.soldOutSizes.length >= product.sizes.length);

  const discount =
    product.compareAt && product.price > 0 && product.compareAt > product.price
      ? discountPercent(product.price, product.compareAt)
      : null;

  // Most of the catalogue is one physical pair, not a size run — when only
  // one size is actually left, surface it on the card itself so the buyer
  // doesn't have to open the product just to find out it isn't their size.
  const availableSizes = product.sizes.filter(
    (s) => !(product.soldOutSizes || []).includes(s),
  );
  const onlySize = availableSizes.length === 1 ? availableSizes[0] : null;

  return (
    <div className="group relative flex flex-col gap-2">
      {/* Image container */}
      <Link
        href={link}
        className="relative w-full aspect-square bg-secondary dark:bg-card overflow-hidden block"
      >
        {/* Studio shots sit on white; multiply turns that white into the
            tile's grey so the shoe reads as one clean tile on the white page.
            Not in dark mode, where multiply would darken the shoe itself. */}
        <Image
          src={photo}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          priority={priority}
          placeholder={blur ? "blur" : "empty"}
          blurDataURL={blur}
          className={`${
            fillsTile
              ? "object-cover object-center"
              : "object-contain p-3 sm:p-4 mix-blend-multiply dark:mix-blend-normal"
          } transition-transform duration-300 group-hover:scale-105 ${
            isSoldOut ? "opacity-40" : ""
          }`}
        />

        {/* Discount is the only badge: almost everything in the catalogue falls
            inside the freshness window, so a "new" badge marked nearly every
            card and stopped meaning anything. */}
        <div className="absolute top-2.5 start-2.5 flex flex-col gap-1.5 z-10">
          {discount && !isSoldOut ? (
            <span className="bg-destructive text-white text-[9px] font-bold px-2 py-0.5">
              {`-${discount}%`}
            </span>
          ) : null}
        </div>

        {/* Sold out overlay */}
        {isSoldOut && (
          <div className="absolute inset-0 flex items-center justify-center p-2">
            <span className="text-xs font-bold uppercase text-white border border-white/80 px-3 py-1 bg-black/70 backdrop-blur-xs">
              {t("product.outOfStock")}
            </span>
          </div>
        )}
      </Link>

      {/* Wishlist Button */}
      <button
        onClick={(e) => {
          e.preventDefault();
          toggle(product.slug);
        }}
        aria-label={t(isFavorited ? "product.removeFromWishlist" : "product.addToWishlist")}
        aria-pressed={isFavorited}
        className="absolute top-2.5 end-2.5 z-20 w-7 h-7 rounded-full bg-background/80 backdrop-blur-xs border border-border flex items-center justify-center text-foreground transition-transform active:scale-90"
      >
        <Heart
          className={`w-3.5 h-3.5 ${
            isFavorited ? "fill-foreground text-foreground" : "text-muted-foreground"
          }`}
        />
      </button>

      {/* Details */}
      <div className="flex flex-col gap-1 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <Link
            href={link}
            className={`text-xs sm:text-[13px] text-foreground font-medium leading-snug hover:underline transition-colors min-w-0 ${
              onlySize ? "truncate" : "line-clamp-2"
            }`}
          >
            {product.name}
          </Link>

          {/* Last size left — beside the name so it doesn't cost the card an
              extra row; only shown when it's the single deciding factor. */}
          {onlySize && !isSoldOut && (
            <span className="shrink-0 whitespace-nowrap text-[9px] sm:text-[10px] font-bold text-destructive bg-destructive/10 px-1.5 py-0.5">
              {t("product.onlySize", { size: formatSize(onlySize) })}
            </span>
          )}
        </div>

        {/* Pricing */}
        {product.price === 0 ? (
          <div className="text-xs font-semibold text-muted-foreground">
            {t("product.askPrice")}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs sm:text-sm font-bold tabular-nums text-foreground">
              {price(product.price)}
            </span>
            {product.compareAt && product.compareAt > product.price && (
              <span className="text-[10px] sm:text-xs text-muted-foreground line-through tabular-nums">
                {price(product.compareAt, false)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
