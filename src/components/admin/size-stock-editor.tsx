"use client";

import { Minus, Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { ColorTag } from "@/components/admin/color-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import {
  cellOf,
  rowTotal,
  setCell as setColorCell,
  SIZE_CHOICES,
  type SizeRow,
} from "@/lib/admin/product-actions";
import { colorName } from "@/lib/colors";
import { formatNumber, toLatinDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Sizes for a product, each with its own pair count, as one grid of size
 * tiles: tapping an unused size adds it with one pair, an added size shows
 * its pair stepper in place and an × to take it off again. When the product
 * is stocked in colors, every size gets one stepper per color instead.
 */
export function SizeStockEditor({
  rows,
  onChange,
  hideSummary = false,
  colors = [],
}: {
  rows: SizeRow[];
  onChange: (rows: SizeRow[]) => void;
  /** Show only the size grid, without the totals / "set every size" bar. */
  hideSummary?: boolean;
  /** The product's colors; empty counts pairs per size only. */
  colors?: ProductColor[];
}) {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const fillId = useId();
  const [fill, setFill] = useState("1");

  const bySize = new Map(rows.map((r) => [r.size, r]));
  // Every standard size, plus any odd size the product already carries.
  const choices = [...new Set([...SIZE_CHOICES, ...rows.map((r) => r.size)])].sort((x, y) => x - y);

  const colored = colors.length > 0;
  const sorted = (next: SizeRow[]) => [...next].sort((x, y) => x.size - y.size);
  // A new size starts with one pair (of the first color, when there are colors).
  const addSize = (size: number) =>
    onChange(
      sorted([
        ...rows,
        colored
          ? { size, pairs: 1, colors: Object.fromEntries(colors.map((c, i) => [c.id, i === 0 ? 1 : 0])) }
          : { size, pairs: 1 },
      ]),
    );
  const removeSize = (size: number) => onChange(rows.filter((r) => r.size !== size));
  const setCell = (size: number, qty: number) =>
    onChange(rows.map((r) => (r.size === size ? { ...r, pairs: Math.max(0, qty) } : r)));
  const setColor = (size: number, colorId: string, qty: number) =>
    onChange(rows.map((r) => (r.size === size ? setColorCell(r, colors, colorId, qty) : r)));

  const fillAll = () => {
    const n = parseInt(fill, 10);
    if (!Number.isFinite(n)) return;
    const pairs = Math.max(0, n);
    onChange(
      rows.map((r) =>
        colored
          ? { ...r, colors: Object.fromEntries(colors.map((c) => [c.id, pairs])), pairs: pairs * colors.length }
          : { ...r, pairs },
      ),
    );
  };

  const grandTotal = rows.reduce((sum, r) => sum + rowTotal(r), 0);

  const summary =
    rows.length === 0 ? (
      <p className="text-center text-xs text-muted-foreground">{a.products.pickSizesHint}</p>
    ) : hideSummary ? null : (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2">
        <span className="me-auto text-xs font-semibold tabular-nums">
          {rows.length} {a.products.sizes} · {formatNumber(grandTotal)} {a.common.pairs}
        </span>
        <label htmlFor={fillId} className="text-xs text-muted-foreground">
          {a.products.fillAll}
        </label>
        <Input
          id={fillId}
          inputMode="numeric"
          dir="ltr"
          value={fill}
          onChange={(e) => setFill(toLatinDigits(e.target.value).replace(/\D/g, ""))}
          className="h-8 w-14 bg-background text-center tabular-nums"
        />
        <Button type="button" size="sm" variant="outline" onClick={fillAll} className="h-8">
          {a.products.applyToAll}
        </Button>
      </div>
    );

  if (colored) {
    const unused = choices.filter((size) => !bySize.has(size));
    return (
      <div className="space-y-3">
        <div role="group" aria-label={a.common.add} className="flex flex-wrap gap-1.5">
            {unused.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => addSize(size)}
                aria-label={`${a.common.add} EU ${fmtSize(size)}`}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-dashed bg-card px-2 text-xs font-bold tabular-nums text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50 hover:text-foreground"
              >
                <Plus className="size-3 opacity-60" />
                {fmtSize(size)}
              </button>
            ))}
            <AddSizeControl variant="chip" taken={rows.map((r) => r.size)} onAdd={addSize} />
        </div>

        {rows.length > 0 && (
          <div
            role="group"
            aria-label={a.products.sizes}
            className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-2"
          >
            {rows.map((row) => {
              const label = `EU ${fmtSize(row.size)}`;
              const empty = rowTotal(row) === 0;
              return (
                <div
                  key={row.size}
                  className={cn(
                    "space-y-1.5 rounded-lg border p-2",
                    empty ? "border-amber-500/50 bg-card" : "border-primary/40 bg-card",
                  )}
                >
                  <div className="flex items-center gap-2 ps-1">
                    <span className="text-sm font-bold tabular-nums">{fmtSize(row.size)}</span>
                    <span className="me-auto text-[11px] text-muted-foreground tabular-nums">
                      {formatNumber(rowTotal(row))} {a.common.pairs}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSize(row.size)}
                      aria-label={`${a.stock.removeSize} ${label}`}
                      title={a.stock.removeSize}
                      className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  {colors.map((color) => (
                    <div key={color.id} className="flex items-center gap-2">
                      <ColorTag color={color} className="flex-1 ps-1 text-xs" />
                      <PairStepper
                        value={cellOf(row, color.id)}
                        onChange={(qty) => setColor(row.size, color.id, qty)}
                        label={`${label} · ${colorName(color, locale)}`}
                        className="h-7 w-[6.5rem] shrink-0"
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {summary}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label={a.products.sizes}
        className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2"
      >
        {choices.map((size) => {
          const row = bySize.get(size);
          const label = `EU ${fmtSize(size)}`;

          if (!row) {
            return (
              <button
                key={size}
                type="button"
                onClick={() => addSize(size)}
                aria-label={`${a.common.add} ${label}`}
                className="group flex h-[4.75rem] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed bg-card text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50 hover:text-foreground"
              >
                <span className="text-sm font-bold tabular-nums">{fmtSize(size)}</span>
                <Plus className="size-3.5 opacity-60 group-hover:opacity-100" />
              </button>
            );
          }

          const empty = rowTotal(row) === 0;
          return (
            <div
              key={size}
              className={cn(
                "flex h-[4.75rem] flex-col justify-between rounded-lg border p-1.5",
                empty ? "border-amber-500/50 bg-card" : "border-primary/40 bg-card",
              )}
            >
              <div className="flex items-center justify-between ps-1">
                <span className="text-sm font-bold tabular-nums">{fmtSize(size)}</span>
                <button
                  type="button"
                  onClick={() => removeSize(size)}
                  aria-label={`${a.stock.removeSize} ${label}`}
                  title={a.stock.removeSize}
                  className="flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <PairStepper
                value={row.pairs}
                onChange={(qty) => setCell(size, qty)}
                label={label}
                className="w-full"
              />
            </div>
          );
        })}
        <AddSizeControl variant="tile" taken={rows.map((r) => r.size)} onAdd={addSize} />
      </div>

      {summary}
    </div>
  );
}

/**
 * Adds an EU size that isn't in the standard list (a half size like 42.5, or
 * something outside 35–48): a button that turns into a small size input.
 */
export function AddSizeControl({
  variant,
  taken,
  onAdd,
}: {
  /** tile: tall grid tile · row: grid tile one input high · chip: inline. */
  variant: "tile" | "row" | "chip";
  taken: number[];
  onAdd: (size: number) => void;
}) {
  const { a, size: fmtSize } = useAdminI18n();
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  const close = () => {
    setOpen(false);
    setText("");
  };

  const submit = () => {
    const parsed = parseFloat(toLatinDigits(text).replace(",", ".").replace("٫", "."));
    // EU sizes go in half steps.
    const size = Math.round(parsed * 2) / 2;
    if (!Number.isFinite(size) || size < 15 || size > 55) {
      toast.error(a.products.invalidSize);
      return;
    }
    if (taken.includes(size)) {
      toast.error(a.products.sizeExists.replace("{size}", fmtSize(size)));
      return;
    }
    onAdd(size);
    close();
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "cursor-pointer border border-dashed border-primary/40 text-primary transition-colors hover:border-primary hover:bg-primary/5",
          variant === "tile"
            ? "flex h-[4.75rem] flex-col items-center justify-center gap-1 rounded-lg text-xs font-semibold"
            : variant === "row"
              ? "flex min-h-11 items-center justify-center gap-1 rounded-lg text-xs font-semibold"
              : "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold",
        )}
      >
        <Plus className={variant === "tile" ? "size-4" : "size-3"} />
        {a.products.addEuSize}
      </button>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-lg border border-primary/40 bg-card p-1.5",
        variant === "tile"
          ? "h-[4.75rem] flex-col justify-center"
          : variant === "row"
            ? "min-h-11"
            : "h-7 rounded-md p-0.5",
      )}
    >
      <label htmlFor={inputId} className="sr-only">
        {a.products.addEuSize}
      </label>
      <Input
        id={inputId}
        autoFocus
        inputMode="decimal"
        dir="ltr"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter adds the size instead of submitting the product form.
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
          if (e.key === "Escape") close();
        }}
        placeholder={a.products.sizePlaceholder}
        className={cn("bg-background text-center tabular-nums", variant === "chip" ? "h-6 w-20 text-xs" : "h-7 w-full min-w-0 text-xs")}
      />
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={submit}
          aria-label={a.common.add}
          title={a.common.add}
          className="flex size-6 cursor-pointer items-center justify-center rounded-md bg-primary text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={close}
          aria-label={a.common.cancel}
          title={a.common.cancel}
          className="flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

/** − [n] + control for a pair count; accepts Latin and Arabic-Indic digits. */
export function PairStepper({
  value,
  onChange,
  label,
  max,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  max?: number;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex h-8 items-center rounded-lg border bg-background", className)}>
      <button
        type="button"
        onClick={() => onChange(Math.max(0, value - 1))}
        disabled={value <= 0}
        aria-label={`− ${label}`}
        className="flex h-full w-7 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="size-3.5" />
      </button>
      <input
        inputMode="numeric"
        dir="ltr"
        aria-label={label}
        value={String(value)}
        onChange={(e) => {
          const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
          const next = digits === "" ? 0 : parseInt(digits, 10);
          onChange(max != null ? Math.min(max, next) : next);
        }}
        onFocus={(e) => e.target.select()}
        className="h-full w-10 min-w-0 flex-1 border-x bg-transparent text-center text-xs font-bold tabular-nums outline-none"
      />
      <button
        type="button"
        onClick={() => onChange(max != null ? Math.min(max, value + 1) : value + 1)}
        disabled={max != null && value >= max}
        aria-label={`+ ${label}`}
        className="flex h-full w-7 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
