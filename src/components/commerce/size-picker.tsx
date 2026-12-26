"use client";

import { formatNumber, formatSize } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

interface SizePickerProps {
  sizes: number[];
  soldOutSizes?: number[];
  selectedSize: number | null;
  onSelectSize: (size: number) => void;
  className?: string;
  sizeClassName?: string;
  /** Pairs on hand per EU size. When given, every size tile shows its live quantity and 0 means sold out. */
  stockOf?: (size: number) => number;
  /** Pairs of this EU size already in the shopper's cart (optional corner badge). */
  inCartOf?: (size: number) => number;
}

/** At or below this many pairs a size is flagged as running low. */
export const LOW_STOCK_PAIRS = 2;

export function SizePicker({
  sizes,
  soldOutSizes = [],
  selectedSize,
  onSelectSize,
  className = "",
  sizeClassName = "w-[42px] h-[42px] text-sm",
  stockOf,
  inCartOf,
}: SizePickerProps) {
  const { t } = useI18n();
  const showQty = Boolean(stockOf);

  if (!showQty) {
    return (
      <div className={cn("flex flex-wrap gap-2", className)}>
        {sizes.map((size) => {
          const isSoldOut = soldOutSizes.includes(size);
          const isSelected = selectedSize === size;
          const formatted = formatSize(size);

          if (isSoldOut) {
            return (
              <button
                key={size}
                type="button"
                disabled
                title={t("product.soldOutSize")}
                aria-label={`EU ${formatted} — ${t("product.soldOutSize")}`}
                className={cn(
                  "slash-soldout flex-none border border-border flex items-center justify-center font-medium text-muted-foreground/40 cursor-not-allowed select-none bg-secondary/30 tabular-nums",
                  sizeClassName,
                )}
              >
                {formatted}
              </button>
            );
          }

          return (
            <button
              key={size}
              type="button"
              onClick={() => onSelectSize(size)}
              aria-pressed={isSelected}
              aria-label={`EU ${formatted}`}
              className={cn(
                "relative flex-none border transition-all select-none flex items-center justify-center font-semibold cursor-pointer tabular-nums",
                isSelected
                  ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm scale-[1.03]"
                  : "border-border text-foreground hover:border-foreground/50 hover:bg-secondary",
                sizeClassName,
              )}
            >
              {formatted}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={cn("grid grid-cols-6 sm:grid-cols-8 gap-1.5", className)}>
      {sizes.map((size) => {
        const rawPairs = stockOf!(size);
        const isSoldOut = soldOutSizes.includes(size) || rawPairs <= 0;
        const pairs = isSoldOut ? 0 : rawPairs;
        const isLow = pairs > 0 && pairs <= LOW_STOCK_PAIRS;
        const isSelected = selectedSize === size;
        const inCart = inCartOf ? inCartOf(size) : 0;
        const formatted = formatSize(size);

        if (isSoldOut) {
          return (
            <button
              key={size}
              type="button"
              disabled
              title={`EU ${formatted} · ${t("product.soldOutSize")}`}
              aria-label={`EU ${formatted} — ${t("product.soldOutSize")}`}
              className="relative flex h-10 flex-col items-center justify-center border border-border/70 bg-secondary/35 px-1 text-muted-foreground/45 cursor-not-allowed select-none"
            >
              <span className="inline-flex items-baseline gap-0.5 leading-none" dir="ltr">
                <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
                  EU
                </span>
                <span className="text-sm font-bold line-through tabular-nums">
                  {formatted}
                </span>
              </span>
            </button>
          );
        }

        const cartSummary =
          inCart > 0 ? ` — ${t("product.inCartShort", { count: formatNumber(inCart) })}` : "";

        return (
          <button
            key={size}
            type="button"
            onClick={() => onSelectSize(size)}
            aria-pressed={isSelected}
            title={`EU ${formatted}${cartSummary}`}
            aria-label={`EU ${formatted}${cartSummary}`}
            className={cn(
              "relative flex h-10 flex-col items-center justify-center border px-1 transition-all select-none cursor-pointer",
              isSelected
                ? "bg-foreground text-background border-foreground"
                : isLow
                  ? "bg-card border-dashed border-foreground/50 text-foreground hover:border-solid hover:border-foreground"
                  : "bg-card border-border text-foreground hover:border-foreground/50 hover:bg-secondary/70",
            )}
          >
            <span className="inline-flex items-baseline gap-0.5 leading-none" dir="ltr">
              <span
                className={cn(
                  "text-[9px] font-semibold uppercase tracking-wide",
                  isSelected ? "text-background/70" : "text-muted-foreground",
                )}
              >
                EU
              </span>
              <span className="text-sm font-extrabold tabular-nums">
                {formatted}
              </span>
            </span>

            {inCart > 0 && (
              <span
                aria-hidden="true"
                dir="ltr"
                className={cn(
                  "absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums shadow-xs border border-background",
                  isSelected
                    ? "bg-primary text-primary-foreground"
                    : "bg-primary text-primary-foreground",
                )}
              >
                ×{inCart}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
