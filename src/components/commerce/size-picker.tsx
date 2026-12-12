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

  const pairUnit = (count: number) =>
    count === 1 ? t("product.pair") : t("product.pairs");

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
                  "slash-soldout flex-none rounded-lg border border-border flex items-center justify-center font-medium text-muted-foreground/40 cursor-not-allowed select-none bg-secondary/30 tabular-nums",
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
                "relative flex-none rounded-lg border transition-all select-none flex items-center justify-center font-semibold cursor-pointer tabular-nums",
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
    <div className={cn("grid grid-cols-4 sm:grid-cols-5 gap-2", className)}>
      {sizes.map((size) => {
        const rawPairs = stockOf!(size);
        const isSoldOut = soldOutSizes.includes(size) || rawPairs <= 0;
        const pairs = isSoldOut ? 0 : rawPairs;
        const isLow = pairs > 0 && pairs <= LOW_STOCK_PAIRS;
        const isSelected = selectedSize === size;
        const inCart = inCartOf ? inCartOf(size) : 0;
        const formatted = formatSize(size);
        const unit = pairUnit(pairs);

        if (isSoldOut) {
          return (
            <button
              key={size}
              type="button"
              disabled
              title={`EU ${formatted} · 0 ${t("product.pairs")} (${t("product.soldOutSize")})`}
              aria-label={`EU ${formatted} — 0 ${t("product.pairs")}, ${t("product.soldOutSize")}`}
              className="relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg border border-border/70 bg-secondary/35 px-1.5 py-2 text-muted-foreground/45 cursor-not-allowed select-none"
            >
              <span className="inline-flex items-baseline gap-0.5 leading-none" dir="ltr">
                <span className="text-[9px] font-semibold uppercase tracking-wide opacity-70">
                  EU
                </span>
                <span className="text-sm font-bold line-through tabular-nums">
                  {formatted}
                </span>
              </span>
              <span className="text-[10px] font-medium leading-tight tabular-nums text-muted-foreground/55">
                0 · {t("product.outShort")}
              </span>
            </button>
          );
        }

        const stockSummary = t("product.availableStock", {
          count: formatNumber(pairs),
          unit,
        });
        const cartSummary =
          inCart > 0 ? `, ${t("product.inCartShort", { count: formatNumber(inCart) })}` : "";

        return (
          <button
            key={size}
            type="button"
            onClick={() => onSelectSize(size)}
            aria-pressed={isSelected}
            title={`EU ${formatted} · ${stockSummary}${cartSummary}`}
            aria-label={`EU ${formatted} — ${stockSummary}${cartSummary}`}
            className={cn(
              "relative flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-2 transition-all select-none cursor-pointer",
              isSelected
                ? "bg-primary text-primary-foreground border-primary shadow-sm ring-2 ring-primary/20"
                : isLow
                  ? "bg-card border-destructive/35 text-foreground hover:border-destructive hover:bg-destructive/5"
                  : "bg-card border-border text-foreground hover:border-foreground/50 hover:bg-secondary/70",
            )}
          >
            <span className="inline-flex items-baseline gap-0.5 leading-none" dir="ltr">
              <span
                className={cn(
                  "text-[9px] font-semibold uppercase tracking-wide",
                  isSelected ? "text-primary-foreground/70" : "text-muted-foreground",
                )}
              >
                EU
              </span>
              <span className="text-sm font-extrabold tabular-nums">
                {formatted}
              </span>
            </span>

            <span
              className={cn(
                "inline-flex items-center gap-1 text-[10px] font-semibold leading-tight tabular-nums whitespace-nowrap",
                isSelected
                  ? "text-primary-foreground/90"
                  : isLow
                    ? "text-destructive"
                    : "text-success",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  isSelected
                    ? isLow
                      ? "bg-destructive"
                      : "bg-primary-foreground/80"
                    : isLow
                      ? "bg-destructive"
                      : "bg-success",
                )}
              />
              <span>
                {formatNumber(pairs)} {unit}
              </span>
            </span>

            {inCart > 0 && (
              <span
                aria-hidden="true"
                dir="ltr"
                className={cn(
                  "absolute -top-1.5 -end-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums shadow-xs border border-background",
                  isSelected
                    ? "bg-destructive text-white"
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
