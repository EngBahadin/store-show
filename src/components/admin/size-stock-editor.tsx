"use client";

import { MapPin, Minus, Plus, X } from "lucide-react";
import { useId, useState } from "react";

import { StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAdminI18n } from "@/lib/admin/i18n";
import {
  emptyPairs,
  rowTotal,
  SIZE_CHOICES,
  type SizeRow,
} from "@/lib/admin/product-actions";
import { formatNumber, toLatinDigits } from "@/lib/format";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

const pressed =
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

/**
 * Sizes for a product, each with its own pair count per branch. Picking a size
 * adds a row; every row can be stepped or typed into, and removed again.
 */
export function SizeStockEditor({
  rows,
  onChange,
}: {
  rows: SizeRow[];
  onChange: (rows: SizeRow[]) => void;
}) {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const fillId = useId();
  const [fill, setFill] = useState("1");

  const setSizes = (sizes: number[]) => {
    const bySize = new Map(rows.map((r) => [r.size, r]));
    onChange(
      [...sizes]
        .sort((x, y) => x - y)
        .map((size) => bySize.get(size) ?? { size, pairs: emptyPairs() }),
    );
  };

  const setCell = (size: number, branchId: string, qty: number) =>
    onChange(
      rows.map((r) =>
        r.size === size ? { ...r, pairs: { ...r.pairs, [branchId]: Math.max(0, qty) } } : r,
      ),
    );

  const fillAll = () => {
    const n = parseInt(fill, 10);
    if (!Number.isFinite(n)) return;
    onChange(rows.map((r) => ({ ...r, pairs: emptyPairs(Math.max(0, n)) })));
  };

  const branchTotal = (branchId: string) =>
    rows.reduce((sum, r) => sum + (r.pairs[branchId] ?? 0), 0);
  const grandTotal = rows.reduce((sum, r) => sum + rowTotal(r), 0);

  return (
    <div className="space-y-4">
      <ToggleGroup
        multiple
        variant="outline"
        spacing={2}
        value={rows.map((r) => String(r.size))}
        onValueChange={(next) => setSizes(next.map(Number))}
        className="flex-wrap"
        aria-label={a.products.sizes}
      >
        {SIZE_CHOICES.map((size) => (
          <ToggleGroupItem
            key={size}
            value={String(size)}
            className={cn("size-10 font-semibold tabular-nums", pressed)}
          >
            {fmtSize(size)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
          {a.products.pickSizesHint}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2 rounded-lg bg-muted/50 px-3 py-2.5">
            <label htmlFor={fillId} className="text-xs font-medium text-muted-foreground me-auto">
              {a.products.fillAll}
            </label>
            <Input
              id={fillId}
              inputMode="numeric"
              dir="ltr"
              value={fill}
              onChange={(e) => setFill(toLatinDigits(e.target.value).replace(/\D/g, ""))}
              className="h-8 w-16 bg-background text-center tabular-nums"
            />
            <span className="self-center text-xs text-muted-foreground">{a.common.pairs}</span>
            <Button type="button" size="sm" variant="outline" onClick={fillAll} className="h-8">
              {a.products.applyToAll}
            </Button>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3 font-semibold">{a.products.euSize}</TableHead>
                  {site.branches.map((b) => (
                    <TableHead key={b.id} className="px-3 text-center font-semibold">
                      <span
                        className="inline-flex max-w-40 items-center gap-1 truncate"
                        title={b.name[locale]}
                      >
                        <MapPin className="size-3 shrink-0 text-muted-foreground" />
                        <span className="truncate">{b.name[locale]}</span>
                      </span>
                    </TableHead>
                  ))}
                  <TableHead className="px-3 text-center font-semibold">{a.common.total}</TableHead>
                  <TableHead className="w-10 px-2">
                    <span className="sr-only">{a.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const total = rowTotal(row);
                  return (
                    <TableRow key={row.size}>
                      <TableCell className="px-3 font-bold tabular-nums whitespace-nowrap">
                        EU {fmtSize(row.size)}
                      </TableCell>
                      {site.branches.map((b) => (
                        <TableCell key={b.id} className="px-3">
                          <div className="flex justify-center">
                            <PairStepper
                              value={row.pairs[b.id] ?? 0}
                              onChange={(qty) => setCell(row.size, b.id, qty)}
                              label={`EU ${fmtSize(row.size)} · ${b.name[locale]}`}
                            />
                          </div>
                        </TableCell>
                      ))}
                      <TableCell className="px-3 text-center">
                        {total === 0 ? (
                          <StatusBadge tone="neutral">{a.products.soldOut}</StatusBadge>
                        ) : (
                          <span className="font-extrabold tabular-nums">
                            {formatNumber(total)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setSizes(rows.filter((r) => r.size !== row.size).map((r) => r.size))}
                          aria-label={`${a.stock.removeSize} EU ${fmtSize(row.size)}`}
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell className="px-3 font-bold">{a.common.total}</TableCell>
                  {site.branches.map((b) => (
                    <TableCell key={b.id} className="px-3 text-center font-bold tabular-nums">
                      {formatNumber(branchTotal(b.id))}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 text-center font-extrabold tabular-nums">
                    {formatNumber(grandTotal)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

/** − [n] + control for a pair count; accepts Latin and Arabic-Indic digits. */
export function PairStepper({
  value,
  onChange,
  label,
  max,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  max?: number;
}) {
  return (
    <div className="inline-flex h-8 items-center rounded-lg border bg-background">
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
        className="h-full w-10 border-x bg-transparent text-center text-xs font-bold tabular-nums outline-none focus-visible:bg-muted/50"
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
