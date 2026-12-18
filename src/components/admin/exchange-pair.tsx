"use client";

import { ArrowLeftRight, ArrowRight, Undo2 } from "lucide-react";
import Image from "next/image";

import { ColorDot } from "@/components/admin/color-picker";
import { Badge } from "@/components/ui/badge";
import { productImage, type ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { colorName } from "@/lib/colors";
import { cn } from "@/lib/utils";

/** One side of an exchange: the pair that comes back, or the one that goes out. */
export type PairSide = {
  slug: string;
  name: string;
  image?: string;
  /** Optional while the replacement's EU size is still being chosen. */
  size?: number;
  color?: ProductColor;
  qty?: number;
  /** Unit price (IQD). */
  price?: number;
};

type Tone = "return" | "exchange";

const toneClasses: Record<Tone, { box: string; pendingBox: string; icon: string }> = {
  return: {
    box: "border-border bg-card",
    pendingBox: "border-dashed border-border bg-card",
    icon: "border border-border bg-card text-foreground",
  },
  exchange: {
    box: "border-sky-500/30 bg-card",
    pendingBox: "border-dashed border-sky-500/40 bg-card",
    icon: "border border-sky-500/30 bg-card text-sky-700 dark:text-sky-400",
  },
};

function SideCard({ side, tone, label }: { side?: PairSide; tone: Tone; label: string }) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const Icon = tone === "return" ? Undo2 : ArrowLeftRight;
  const t = toneClasses[tone];
  const complete = Boolean(side && side.size !== undefined);

  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col gap-2.5 rounded-xl border p-3.5 transition-colors",
        !side ? "border-dashed bg-card" : complete ? t.box : t.pendingBox,
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold">
        <span className={cn("flex size-5 items-center justify-center rounded-full", t.icon)}>
          <Icon className="size-3" />
        </span>
        <span>{label}</span>
      </div>
      {side ? (
        <div className="flex items-center gap-3">
          <div className="relative size-13 shrink-0 overflow-hidden rounded-lg border bg-background">
            <Image
              src={productImage({ slug: side.slug, image: side.image })}
              alt=""
              fill
              sizes="52px"
              className="object-contain p-1"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="truncate text-sm font-semibold">{side.name}</div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {side.color && (
                <Badge variant="outline" className="h-5 gap-1.5 bg-background px-1.5 font-medium">
                  <ColorDot color={side.color} className="size-2.5" />
                  {colorName(side.color, locale)}
                </Badge>
              )}
              {side.size !== undefined ? (
                <Badge variant="secondary" className="h-5 px-1.5 font-semibold tabular-nums">
                  EU {fmtSize(side.size)}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="h-5 border-dashed border-amber-500/50 bg-amber-500/10 px-1.5 font-medium text-amber-700 dark:text-amber-400"
                >
                  {a.returns.pickSizeBadge}
                </Badge>
              )}
              {side.price !== undefined && (
                <span className="font-medium text-muted-foreground tabular-nums">
                  {side.qty && side.qty > 1 ? `${side.qty} × ` : ""}
                  {price(side.price)}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex h-13 items-center text-xs text-muted-foreground">{a.returns.chooseReplacement}</div>
      )}
    </div>
  );
}

/** What the customer pays (> 0) or gets back (< 0) for an exchange. */
export function PriceDiffRow({ diff, className }: { diff: number; className?: string }) {
  const { a, price } = useAdminI18n();
  return (
    <div
      className={cn(
        "flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold",
        diff > 0
          ? "border-emerald-500/25 bg-card text-emerald-700 dark:text-emerald-400"
          : diff < 0
            ? "border-border bg-card text-foreground"
            : "border-border/60 bg-card text-muted-foreground",
        className,
      )}
    >
      <span>{diff > 0 ? a.returns.customerPays : diff < 0 ? a.returns.customerGetsBack : a.returns.samePrice}</span>
      {diff !== 0 && <span className="tabular-nums">{price(Math.abs(diff))}</span>}
    </div>
  );
}

/**
 * The two products of an exchange side by side: first the pair that comes
 * back, then the one the customer takes instead. A plain return shows only
 * the first card.
 */
export function ExchangePair({
  from,
  to,
  exchange = true,
  diff,
}: {
  from: PairSide;
  to?: PairSide;
  /** False for a plain return: only the returned card shows. */
  exchange?: boolean;
  /** Shown under the cards when given and the replacement is chosen. */
  diff?: number;
}) {
  const { a } = useAdminI18n();
  const showDiff = exchange && to && diff !== undefined && (to.size !== undefined || diff !== 0);
  return (
    <div className="space-y-2.5">
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        <SideCard side={from} tone="return" label={a.returns.returnedItem} />
        {exchange && (
          <>
            <span
              aria-hidden
              className="flex size-7 shrink-0 items-center justify-center self-center rounded-full border bg-background text-muted-foreground shadow-2xs"
            >
              <ArrowRight className="size-3.5 max-sm:rotate-90 rtl:sm:rotate-180" />
            </span>
            <SideCard side={to} tone="exchange" label={a.returns.exchangedFor} />
          </>
        )}
      </div>
      {showDiff && <PriceDiffRow diff={diff!} />}
    </div>
  );
}

/** Compact two-line form for tables and lists: returned pair, then (for an exchange) the replacement. */
export function ExchangeLines({ from, to }: { from: PairSide; to?: PairSide }) {
  const { locale, size: fmtSize } = useAdminI18n();
  const line = (side: PairSide, tone: Tone, showName: boolean) => {
    const Icon = tone === "return" ? Undo2 : ArrowLeftRight;
    return (
      <div className="flex min-w-0 items-center gap-1.5 tabular-nums">
        <Icon
          className={cn(
            "size-3 shrink-0",
            tone === "return" ? "text-muted-foreground" : "text-sky-700 dark:text-sky-400",
          )}
        />
        {showName && <span className="max-w-[160px] truncate font-semibold text-foreground">{side.name}</span>}
        {side.color && <ColorDot color={side.color} className="size-2.5" />}
        <span className="truncate">
          {side.color ? `${colorName(side.color, locale)} · ` : ""}
          {side.size !== undefined ? `EU ${fmtSize(side.size)}` : "—"}
          {side.qty && side.qty > 1 ? ` ×${side.qty}` : ""}
        </span>
      </div>
    );
  };
  return (
    <div className="space-y-0.5 text-[11px] text-muted-foreground">
      {line(from, "return", true)}
      {to && line(to, "exchange", to.slug !== from.slug)}
    </div>
  );
}
