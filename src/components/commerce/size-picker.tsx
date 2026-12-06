"use client";

import { formatSize } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

interface SizePickerProps {
  sizes: number[];
  soldOutSizes?: number[];
  selectedSize: number | null;
  onSelectSize: (size: number) => void;
  className?: string;
  sizeClassName?: string;
  /** Pairs on hand per size. When given, each size shows its count and 0 means sold out. */
  stockOf?: (size: number) => number;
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
}: SizePickerProps) {
  const { locale } = useI18n();

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {sizes.map((size) => {
        const pairs = stockOf ? stockOf(size) : null;
        const isSoldOut = soldOutSizes.includes(size) || pairs === 0;
        const isLow = pairs !== null && pairs > 0 && pairs <= LOW_STOCK_PAIRS;
        const isSelected = selectedSize === size;

        if (isSoldOut) {
          return (
            <button
              key={size}
              type="button"
              disabled
              title={
                locale === "ku"
                  ? "ئەم قەبارەیە نەماوە"
                  : locale === "ar"
                    ? "هذا المقاس نفد"
                    : "Size sold out"
              }
              className={`slash-soldout flex-none rounded-lg border border-border flex items-center justify-center font-medium text-muted-foreground/40 cursor-not-allowed select-none bg-secondary/30 ${sizeClassName}`}
            >
              {formatSize(size)}
            </button>
          );
        }

        return (
          <button
            key={size}
            type="button"
            onClick={() => onSelectSize(size)}
            aria-pressed={isSelected}
            title={
              pairs !== null
                ? locale === "ku"
                  ? `${pairs} جووت بەردەستە`
                  : locale === "ar"
                    ? `${pairs} أزواج متوفرة`
                    : `${pairs} pairs in stock`
                : undefined
            }
            className={`relative flex-none rounded-lg border transition-all select-none flex items-center justify-center font-semibold ${
              isSelected
                ? "bg-primary text-primary-foreground border-primary font-bold shadow-sm scale-[1.03]"
                : "border-border text-foreground hover:border-foreground/50 hover:bg-secondary"
            } ${sizeClassName}`}
          >
            {formatSize(size)}
            {isLow && (
              <span className="absolute -top-1.5 -end-1.5 min-w-4 h-4 px-1 rounded-full bg-[#E01B24] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                {pairs}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
