"use client";

import { ColorDot } from "@/components/admin/color-picker";
import type { Product } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { LOW_STOCK, useStock } from "@/lib/admin/stores";
import { colorName, colorsOf } from "@/lib/colors";
import { cn } from "@/lib/utils";

/**
 * Pairs of a product stocked in colors, read the way the shop counts them:
 * one line per EU size with its total, then a chip per color with its pairs
 * ("EU 42 · 13 pairs — Black 3, Red 2, White 8, Pink 0"). With `onAdjust`,
 * each chip is a button that edits exactly that size and color.
 */
export function SizeColorStock({
  product,
  onAdjust,
  columns = 1,
  align = "start",
  className,
}: {
  product: Product;
  onAdjust?: (size: number, colorId: string) => void;
  /** 2 lays the sizes out in two columns on wide screens, to keep long lists short. */
  columns?: 1 | 2;
  /** "end" pushes each size's color chips to the end of its line. */
  align?: "start" | "end";
  className?: string;
}) {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const { qtyOf } = useStock();
  const colors = colorsOf(product);

  return (
    <ul
      className={cn(
        "grid overflow-hidden rounded-lg border",
        columns === 2 && "xl:grid-cols-2 xl:[&>li:nth-child(odd)]:border-e",
        className,
      )}
    >
      {product.sizes.map((size) => {
        const total = qtyOf(product, size);
        const state = total === 0 ? "out" : total <= LOW_STOCK ? "low" : "ok";
        return (
          <li key={size} className={cn("-mb-px flex items-center gap-3 border-b px-2.5 py-1.5", state === "out" && "bg-muted/30")}>
            <div className="flex w-16 shrink-0 flex-col leading-tight">
              <span
                className={cn(
                  "text-xs font-bold tabular-nums",
                  state === "out" && "text-muted-foreground line-through",
                )}
              >
                EU {fmtSize(size)}
              </span>
              <span
                className={cn(
                  "text-[10px] tabular-nums",
                  state === "low" ? "font-semibold text-amber-700 dark:text-amber-400" : "text-muted-foreground",
                )}
              >
                {total} {a.common.pairs}
              </span>
            </div>
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-wrap gap-1",
                align === "end" && "justify-end",
              )}
            >
              {colors.map((c) => {
                const n = qtyOf(product, size, c.id);
                const label = `EU ${fmtSize(size)} · ${colorName(c, locale)} · ${n}`;
                // Neutral chips; only an empty color stands out (faded). Low stock is flagged on the size total.
                const chip = cn(
                  "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[11px]",
                  n === 0 ? "border-dashed text-muted-foreground/60" : "bg-background",
                );
                const content = (
                  <>
                    <ColorDot color={c} className="size-2.5" />
                    <span>{colorName(c, locale)}</span>
                    <span className="font-bold tabular-nums">{n}</span>
                  </>
                );
                return onAdjust ? (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onAdjust(size, c.id)}
                    title={`${a.stock.adjust}: ${label}`}
                    aria-label={label}
                    className={cn(chip, "cursor-pointer transition-colors hover:border-foreground/40 hover:bg-muted")}
                  >
                    {content}
                  </button>
                ) : (
                  <span key={c.id} aria-label={label} className={chip}>
                    {content}
                  </span>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

