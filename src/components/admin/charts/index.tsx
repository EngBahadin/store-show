"use client";

import { ChartColumn, Minus, Table2, TrendingDown, TrendingUp } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { SortHead, useLocalSort } from "@/components/admin/data-table";
import { EmptyRows, IconAction } from "@/components/admin/ui";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminI18n } from "@/lib/admin/i18n";
import type { Comparable } from "@/lib/admin/table-query";
import { cn } from "@/lib/utils";

import type {
  BarListChartProps,
  ColumnChartProps,
  HealthTone,
  TrendChartProps,
} from "./mui-charts";
import { barListHeight } from "./sizes";

export { BAR_ROW_HEIGHT, barListHeight } from "./sizes";
export type { BarRow, HealthTone } from "./mui-charts";

/*
 * The charts of the Overview and Analytics pages. MUI X Charts (and the Emotion
 * runtime under it) is loaded on demand in the browser only: each chart below
 * is a fixed-height box that shows a skeleton until the chart has loaded, so
 * nothing on the page moves when it arrives.
 */

const load = () => import("./mui-charts");
const loading = () => <Skeleton className="size-full rounded-md" />;

const LazyTrend = dynamic(() => load().then((m) => m.TrendChart), { ssr: false, loading });
const LazyBarList = dynamic(() => load().then((m) => m.BarListChart), { ssr: false, loading });
const LazyColumns = dynamic(() => load().then((m) => m.ColumnChart), { ssr: false, loading });
const LazySparkline = dynamic(() => load().then((m) => m.Sparkline), { ssr: false, loading });
const LazyGauge = dynamic(() => load().then((m) => m.HealthGauge), { ssr: false, loading });

/** At least `height` tall; grows with its card when a neighbour in the row is taller. */
export function TrendChart(props: TrendChartProps) {
  return (
    <div className="relative flex-1" style={{ minHeight: props.height }}>
      <div className="absolute inset-0">
        <LazyTrend {...props} />
      </div>
    </div>
  );
}

export function BarListChart(props: BarListChartProps) {
  return (
    <div style={{ height: barListHeight(props.rows.length) }}>
      <LazyBarList {...props} />
    </div>
  );
}

export function ColumnChart(props: ColumnChartProps) {
  return (
    <div style={{ height: props.height }}>
      <LazyColumns {...props} />
    </div>
  );
}

export function HealthGauge(props: { value: number; tone: HealthTone; height: number; title: string }) {
  return (
    <div style={{ height: props.height }}>
      <LazyGauge {...props} />
    </div>
  );
}

/* ----------------------------------------------------------------- card */

/**
 * A chart in a card: title and description, a row of controls above the
 * chart, an empty state when there is nothing to draw, and a switch to the same
 * numbers as a table (so nothing is only reachable by hovering).
 */
export function ChartCard({
  title,
  description,
  toolbar,
  table,
  empty,
  emptyTitle,
  footer,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Controls and legend, in one row above the chart (and above the table). */
  toolbar?: ReactNode;
  /** The chart's numbers as a table; adds the chart/table switch. */
  table?: ReactNode;
  /** Nothing to draw: shows the empty state instead. */
  empty?: boolean;
  emptyTitle?: string;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { a } = useAdminI18n();
  const [asTable, setAsTable] = useState(false);
  const canSwitch = Boolean(table) && !empty;

  return (
    <Card className={cn("gap-0 py-0", className)}>
      <CardHeader className="border-b py-3">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
        {canSwitch && (
          <CardAction>
            <IconAction
              label={asTable ? a.analytics.showChart : a.analytics.showTable}
              onClick={() => setAsTable((v) => !v)}
            >
              {asTable ? <ChartColumn /> : <Table2 />}
            </IconAction>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-0">
        {empty ? (
          <EmptyRows title={emptyTitle ?? a.analytics.noData} description="" />
        ) : (
          <>
            {toolbar && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3">{toolbar}</div>
            )}
            {canSwitch && asTable ? (
              table
            ) : (
              <div className="flex flex-1 flex-col px-2 pb-3 pt-2 sm:px-3">{children}</div>
            )}
          </>
        )}
      </CardContent>
      {footer && <CardFooter className="border-t py-3 text-xs text-muted-foreground">{footer}</CardFooter>}
    </Card>
  );
}

/**
 * A plain table of a chart's numbers: the first column names the row, the rest are figures.
 * Rows that pass `values` (the raw number or text behind each cell) get the same
 * header sort menu as every other admin table.
 */
export function ChartTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: { key: string; cells: ReactNode[]; values?: Comparable[] }[];
}) {
  const sortable = rows.length > 1 && rows.every((r) => r.values);
  const sorters = Object.fromEntries(
    columns.map((_, i) => [String(i), (r: (typeof rows)[number]) => r.values?.[i]]),
  );
  const { sort, setSort, rows: sorted } = useLocalSort(rows, sorters);
  return (
    <div className="max-h-80 overflow-y-auto">
      <Table className="text-xs">
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow className="hover:bg-transparent">
            {columns.map((label, i) =>
              sortable ? (
                <SortHead key={i} id={String(i)} sort={sort} onSort={setSort} className={cn(i > 0 && "text-end")}>
                  {label}
                </SortHead>
              ) : (
                <TableHead
                  key={i}
                  scope="col"
                  className={cn("px-4 text-xs font-semibold text-muted-foreground", i > 0 && "text-end")}
                >
                  {label}
                </TableHead>
              ),
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((row) => (
            <TableRow key={row.key}>
              {row.cells.map((cell, i) => (
                <TableCell key={i} className={cn("px-4", i > 0 && "text-end tabular-nums")}>
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Legend of a trend chart: this period as a solid red line, the one before as a dashed gray one. */
export function TrendLegend({ current, previous }: { current: string; previous?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="h-0.5 w-4 rounded-full bg-foreground" />
        {current}
      </span>
      {previous && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-dashed border-[#8A8A8A] dark:border-[#737373]" />
          {previous}
        </span>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- tile */

export type KpiTileProps = {
  label: string;
  value: string;
  /** Change from the previous period: percent, or percentage points for a rate. Null when there's nothing to compare with. */
  delta: number | null;
  unit?: "percent" | "points";
  /** Which way is good news. "neutral" colours neither way. */
  goodWhen?: "up" | "down" | "neutral";
  /** One value per bucket of the period, oldest first. */
  spark?: number[];
  /** Replaces "vs previous period" under the change. */
  hint?: string;
  /** Makes the whole tile a link. */
  href?: string;
  /** Uses a muted surface and a text-only comparison. */
  compact?: boolean;
};

/** A headline number: its label, the value, the signed change from last period, and a sparkline. */
export function KpiTile({
  label,
  value,
  delta,
  unit = "percent",
  goodWhen = "up",
  spark,
  hint,
  href,
  compact = false,
}: KpiTileProps) {
  const { a, locale } = useAdminI18n();

  const known = delta != null && Number.isFinite(delta);
  const rounded = known ? (unit === "points" ? Math.round(delta * 10) / 10 : Math.round(delta)) : 0;
  const change = compact && known ? delta : rounded;
  const way = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const tone =
    !known || way === "flat" || goodWhen === "neutral" ? "neutral" : way === goodWhen ? "good" : "bad";
  const Icon = way === "up" ? TrendingUp : way === "down" ? TrendingDown : Minus;
  const sign = way === "up" ? "+" : way === "down" ? "−" : "";
  const magnitude = compact
    ? new Intl.NumberFormat(locale, {
        maximumFractionDigits: unit === "points" ? 1 : 0,
        maximumSignificantDigits: 1,
        roundingPriority: "morePrecision",
      }).format(Math.abs(change))
    : Math.abs(change);
  const comparison = hint ?? a.analytics.vsPrev;

  const tile = (
    <Card
      size="sm"
      className={cn(
        "h-full gap-2",
        compact && "bg-muted",
        href && (compact ? "transition-colors hover:bg-foreground/10" : "transition-colors hover:bg-muted/50"),
      )}
    >
      <CardHeader>
        <CardDescription className="truncate text-xs">{label}</CardDescription>
        {/* Proportional figures: a headline number reads better without tabular spacing. */}
        <CardTitle className="truncate text-xl font-bold tracking-tight sm:text-2xl">{value}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p
            title={compact && known ? comparison : undefined}
            className={cn(
              "inline-flex items-center gap-1 text-xs font-semibold",
              tone === "good" && (compact ? "text-green-700 dark:text-green-400" : "text-success"),
              tone === "bad" && (compact ? "text-red-700 dark:text-red-400" : "text-muted-foreground"),
              tone === "neutral" && "text-muted-foreground",
            )}
          >
            {known ? (
              <>
                {!compact && <Icon className="size-3.5 shrink-0" aria-hidden />}
                <bdi dir="ltr">
                  {sign}
                  {magnitude}
                  {unit === "percent" && "%"}
                </bdi>
                {unit === "points" && <span>{a.analytics.pts}</span>}
              </>
            ) : (
              "—"
            )}
          </p>
          {(!compact || known) && (
            <p className={compact ? "sr-only" : "text-[11px] leading-snug text-muted-foreground"}>{comparison}</p>
          )}
        </div>
        {!compact && spark && spark.length > 1 && (
          <div className="h-9 w-16 shrink-0 sm:w-24" aria-hidden>
            <LazySparkline data={spark} height={36} />
          </div>
        )}
      </CardContent>
    </Card>
  );

  if (!href) return tile;
  return (
    <Link
      href={href}
      className={cn("group/kpi block rounded-lg outline-none", compact && "focus-visible:ring-2 focus-visible:ring-ring")}
    >
      {tile}
    </Link>
  );
}
