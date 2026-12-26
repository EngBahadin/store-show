"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import {
  BarListChart,
  ChartCard,
  ChartTable,
  ColumnChart,
  KpiTile,
  TrendChart,
  TrendLegend,
  type BarRow,
  type KpiTileProps,
} from "@/components/admin/charts";
import { SortHead, useLocalSort } from "@/components/admin/data-table";
import { ColorTag } from "@/components/admin/color-picker";
import { EmptyRows, FilterChips, LoadingRows, NoAccess, PageHeader, Panel } from "@/components/admin/ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Gender } from "@/data/products";
import {
  ORDER_STATUSES,
  OTHER,
  SALE_STATUSES,
  UNKNOWN,
  averageOrder,
  bucketIndex,
  bucketLabel,
  buildPeriod,
  byCity,
  byDimension,
  byDiscount,
  byHour,
  byPayment,
  bySize,
  byStaff,
  byStatus,
  byWeekday,
  cancelRate,
  formatRate,
  formatStamp,
  pctChange,
  returnsWithin,
  spanLabel,
  summarizeReturns,
  toTransactions,
  topCustomers,
  topProducts,
  totalsByBucket,
  totalsOf,
  within,
  type Dimension,
  type RangeId,
  type SourceId,
  type Totals,
  type Txn,
} from "@/lib/admin/analytics";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useReturns, useSales, useSession } from "@/lib/admin/stores";
import { colorName } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useDiscounts } from "@/lib/store/discounts";
import { useClock } from "@/lib/store/persisted";
import { useSeller } from "@/lib/store/seller-store";

/** Server-side stand-in for "now"; the browser swaps in the real clock after hydration. */
const BUILD_NOW = Date.UTC(2026, 11, 3);

const RANGES: RangeId[] = ["7d", "30d", "90d", "12m"];
const SOURCES: SourceId[] = ["all", "orders", "pos"];
const DIMENSIONS: Dimension[] = ["brand", "category", "gender", "color"];

type Metric = "revenue" | "orders" | "pairs";
type Busy = "weekday" | "hour";

const METRICS: Metric[] = ["revenue", "orders", "pairs"];
const metricOf: Record<Metric, (t: Totals) => number> = {
  revenue: (t) => t.revenue,
  orders: (t) => t.orders + t.sales,
  pairs: (t) => t.pairs,
};

/** Days of the week in calendar order, as Date#getDay numbers: Saturday first in Kurdistan and Iraq. */
const WEEK: Record<Locale, number[]> = {
  en: [1, 2, 3, 4, 5, 6, 0],
  ku: [6, 0, 1, 2, 3, 4, 5],
  ar: [6, 0, 1, 2, 3, 4, 5],
};

const TREND_HEIGHT = 280;
const COLUMN_HEIGHT = 240;

const pad = (n: number) => String(n).padStart(2, "0");
const percentOf = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");
const rateOf = (part: number, whole: number) => (whole ? (part / whole) * 100 : null);

/** Index of the largest value, or -1 when every value is 0. */
function peakOf(rows: BarRow[]) {
  let best = -1;
  rows.forEach((r, i) => {
    if (r.value > 0 && (best === -1 || r.value > rows[best].value)) best = i;
  });
  return best;
}

/** "+12%" / "−4%" for a table cell, "—" when there is nothing to compare with. */
function changeText(now: number | null, before: number) {
  if (now == null) return "—";
  const change = pctChange(now, before);
  if (change == null) return "—";
  const r = Math.round(change);
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%`;
}

export default function AnalyticsPage() {
  const { a, locale, href, price, size, currencyCode } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const sales = useSales();
  const { items: customers } = useCustomers();
  const { items: returns } = useReturns();
  const { products } = useSeller();
  const { nameOf } = useBrands();
  const { labelOf } = useCategories();
  const { items: discountRules } = useDiscounts();
  const now = useClock(BUILD_NOW);

  const [range, setRange] = useState<RangeId>("30d");
  const [source, setSource] = useState<SourceId>("all");
  const [metric, setMetric] = useState<Metric>("revenue");
  const [dimension, setDimension] = useState<Dimension>("brand");
  const [busy, setBusy] = useState<Busy>("weekday");

  const period = useMemo(() => buildPeriod(range, now), [range, now]);
  const txns = useMemo(
    () => toTransactions(orders.items, sales.items, source, customers),
    [orders.items, sales.items, source, customers],
  );

  const data = useMemo(() => {
    const prevFirst = period.prevBuckets[0].start;
    const prevLast = period.prevBuckets[period.prevBuckets.length - 1].end;

    const cur = within(txns, period.start, period.end);
    // KPIs compare with the previous period cut at the same point; the trend
    // line shows that period whole.
    const prev = within(txns, period.prevStart, period.prevEnd);
    const buckets = totalsByBucket(cur, period.buckets);
    const prevBuckets = totalsByBucket(within(txns, prevFirst, prevLast), period.prevBuckets);

    // Returns are filed against orders, so their rate is per order that stands.
    const liveOrders = (list: Txn[]) => list.filter((x) => x.kind === "order" && x.live);
    const curReturns = returnsWithin(returns, period.start, period.end);
    const prevReturns = returnsWithin(returns, period.prevStart, period.prevEnd);
    const ordersPerBucket = totalsByBucket(liveOrders(cur), period.buckets).map((t) => t.live);
    const returnsPerBucket = period.buckets.map(() => 0);
    for (const r of curReturns) {
      const i = bucketIndex(period.buckets, Date.parse(r.createdAt));
      if (i !== -1) returnsPerBucket[i]++;
    }

    return {
      cur,
      totals: totalsOf(cur),
      before: totalsOf(prev),
      buckets,
      prevBuckets,
      returnRate: rateOf(curReturns.length, liveOrders(cur).length),
      prevReturnRate: rateOf(prevReturns.length, liveOrders(prev).length),
      returnSpark: returnsPerBucket.map((n, i) => rateOf(n, ordersPerBucket[i]) ?? 0),
      returns: summarizeReturns(curReturns),
    };
  }, [txns, returns, period]);

  if (!can("analytics")) return <NoAccess />;
  if (!orders.hydrated || !sales.hydrated) return <LoadingRows />;

  const { cur, totals: t, before: b, buckets } = data;
  const placed = (x: Totals) => x.orders + x.sales;
  const countLabel =
    source === "orders" ? a.analytics.orders : source === "pos" ? a.analytics.sales : a.analytics.transactions;
  const count = (v: number) => formatNumber(v);
  const pairs = (v: number) => `${formatNumber(v)} ${a.common.pairs}`;
  const productHref = (slug: string) => `${href("/admin/products/view/")}?slug=${encodeURIComponent(slug)}`;

  /* ------------------------------------------------------------ KPIs */

  const kpis: KpiTileProps[] = [
    {
      label: a.analytics.revenue,
      value: price(t.revenue),
      delta: pctChange(t.revenue, b.revenue),
      spark: buckets.map((x) => x.revenue),
    },
    {
      label: countLabel,
      value: formatNumber(placed(t)),
      delta: pctChange(placed(t), placed(b)),
      spark: buckets.map(placed),
    },
    {
      label: a.analytics.aov,
      value: price(averageOrder(t)),
      delta: pctChange(averageOrder(t), averageOrder(b)),
      spark: buckets.map(averageOrder),
    },
    {
      label: a.analytics.pairsSold,
      value: formatNumber(t.pairs),
      delta: pctChange(t.pairs, b.pairs),
      spark: buckets.map((x) => x.pairs),
    },
    {
      label: a.analytics.customers,
      value: formatNumber(t.customers),
      delta: pctChange(t.customers, b.customers),
      spark: buckets.map((x) => x.customers),
    },
    {
      // Typed-in order discounts and markdowns, plus what the discounts under Admin → Discounts took off.
      label: a.analytics.discounts,
      value: price(t.discounts + t.promo),
      delta: pctChange(t.discounts + t.promo, b.discounts + b.promo),
      goodWhen: "neutral",
      hint: t.promo > 0 ? a.analytics.fromDiscounts.replace("{amount}", price(t.promo)) : undefined,
      spark: buckets.map((x) => x.discounts + x.promo),
    },
    {
      label: a.analytics.returnRate,
      value: source === "pos" || data.returnRate == null ? "—" : formatRate(data.returnRate),
      delta:
        source !== "pos" && data.returnRate != null && data.prevReturnRate != null
          ? data.returnRate - data.prevReturnRate
          : null,
      unit: "points",
      goodWhen: "down",
      hint: a.analytics.returnRateHint,
      spark: source === "pos" ? undefined : data.returnSpark,
    },
    {
      label: a.analytics.cancelRate,
      value: formatRate(cancelRate(t)),
      delta: placed(t) && placed(b) ? cancelRate(t) - cancelRate(b) : null,
      unit: "points",
      goodWhen: "down",
      spark: buckets.map(cancelRate),
    },
  ];

  /* ----------------------------------------------------------- trend */

  const ticks = period.buckets.map((x) => bucketLabel(x, period.granularity, locale, "tick"));
  const labels = period.buckets.map((x) => bucketLabel(x, period.granularity, locale, "full"));
  const current = buckets.map((x, i) => (i < period.firstFuture ? metricOf[metric](x) : null));
  const previous = data.prevBuckets.map(metricOf[metric]);
  const formatMetric = metric === "revenue" ? price : count;
  const trendEmpty = current.every((v) => !v) && previous.every((v) => !v);
  const prevSpan = spanLabel(
    period.prevBuckets[0].start,
    period.prevBuckets[period.prevBuckets.length - 1].end,
    locale,
  );

  /* ------------------------------------------------------ breakdowns */

  const statusRows: BarRow[] =
    source === "pos"
      ? byStatus(cur, "sale", SALE_STATUSES).map((r) => ({ id: r.key, label: a.sale.statuses[r.key], value: r.count }))
      : byStatus(cur, "order", ORDER_STATUSES).map((r) => ({
          id: r.key,
          label: a.orders.statuses[r.key],
          value: r.count,
        }));
  const statusTotal = statusRows.reduce((s, r) => s + r.value, 0);

  const best = topProducts(cur, 8);

  const dimensionName = (key: string) => {
    if (dimension === "color") {
      const c = dimensionRows.find((g) => g.key === key)?.color;
      return c ? colorName(c, locale) : a.colors.noColor;
    }
    if (key === UNKNOWN) return a.analytics.unknown;
    if (dimension === "brand") return nameOf(key);
    if (dimension === "category") return labelOf(key, locale);
    return a.products.genders[key as Gender] ?? key;
  };
  const dimensionRows = byDimension(cur, products, dimension);
  const dimensionRevenue = dimensionRows.reduce((s, g) => s + g.revenue, 0);

  // Sales at each discount's price; the name follows a renamed discount, a deleted one keeps its old name.
  const discountRows = byDiscount(cur);
  const discountName = (g: { key: string; name?: string }) =>
    discountRules.find((d) => d.id === g.key)?.name ?? g.name ?? g.key;
  const discountHref = (id: string) => `${href("/admin/discounts/view/")}?id=${encodeURIComponent(id)}`;
  const discountExists = (id: string) => discountRules.some((d) => d.id === id);

  const sizeRows: BarRow[] = bySize(cur).map((g) => ({ id: String(g.key), label: `EU ${size(g.key)}`, value: g.pairs }));

  const weekday = byWeekday(cur);
  const busyRows: BarRow[] =
    busy === "weekday"
      ? WEEK[locale].map((d) => ({ id: String(d), label: a.analytics.weekdays[d], value: weekday[d].count }))
      : byHour(cur).map((g) => ({
          id: String(g.key),
          label: `${pad(g.key)}:00 – ${pad((g.key + 1) % 24)}:00`,
          value: g.count,
        }));
  const busyTick = (row: BarRow) =>
    busy === "weekday" ? a.analytics.weekdaysShort[Number(row.id)] : pad(Number(row.id));

  const payments = byPayment(cur);
  const paymentRevenue = payments.reduce((s, g) => s + g.revenue, 0);
  const staff = byStaff(cur);
  const cities = byCity(cur, 6);
  const cityName = (key: string) => (key === UNKNOWN ? a.analytics.unknown : key === OTHER ? a.analytics.other : key);
  const rs = data.returns;
  const customersTop = topCustomers(cur, 8);

  return (
    <>
      <PageHeader title={a.nav.analytics} subtitle={a.analytics.subtitle} />

      {/* Every filter of the page, in one row above the charts. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        <div role="group" aria-label={a.analytics.range}>
          <FilterChips
            value={range}
            onChange={setRange}
            options={RANGES.map((r) => ({ id: r, label: a.analytics.ranges[r] }))}
          />
        </div>
        <div role="group" aria-label={a.analytics.source}>
          <FilterChips
            value={source}
            onChange={setSource}
            options={SOURCES.map((s) => ({ id: s, label: a.analytics.sources[s] }))}
          />
        </div>
        <p className="text-xs text-muted-foreground sm:ms-auto">{spanLabel(period.start, period.end, locale)}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <KpiTile key={k.label} {...k} />
        ))}
      </div>

      <ChartCard
        title={a.analytics.trend}
        description={`${spanLabel(period.start, period.end, locale)} · ${a.analytics.prevPeriod}: ${prevSpan}`}
        empty={trendEmpty}
        toolbar={
          <>
            <FilterChips
              value={metric}
              onChange={setMetric}
              options={METRICS.map((m) => ({ id: m, label: a.analytics.metrics[m] }))}
            />
            <TrendLegend current={a.analytics.thisPeriod} previous={a.analytics.prevPeriod} />
          </>
        }
        table={
          <ChartTable
            columns={[a.common.date, a.analytics.thisPeriod, a.analytics.prevPeriod, a.analytics.change]}
            rows={labels
              .map((label, i) => ({
                key: String(i),
                cells: [
                  label,
                  current[i] == null ? "—" : formatMetric(current[i] ?? 0),
                  formatMetric(previous[i]),
                  changeText(current[i], previous[i]),
                ],
                values: [i, current[i], previous[i], current[i] == null ? null : pctChange(current[i] ?? 0, previous[i])],
              }))
              .reverse()}
          />
        }
      >
        <TrendChart
          height={TREND_HEIGHT}
          title={`${a.analytics.trend} · ${a.analytics.metrics[metric]}`}
          ticks={ticks}
          labels={labels}
          current={current}
          previous={previous}
          currentLabel={a.analytics.thisPeriod}
          previousLabel={a.analytics.prevPeriod}
          format={formatMetric}
          formatTick={metric === "revenue" && currencyCode === "USD" ? (value) => price(value, false) : undefined}
          integer={metric !== "revenue"}
        />
      </ChartCard>

      <div className="grid gap-4">
        <ChartCard
          title={source === "pos" ? a.analytics.salesByStatus : a.analytics.ordersByStatus}
          description={source === "pos" ? a.analytics.salesByStatusHint : a.analytics.ordersByStatusHint}
          empty={statusTotal === 0}
          table={
            <ChartTable
              columns={[a.common.status, a.analytics.count, a.analytics.share]}
              rows={statusRows.map((r) => ({
                key: r.id,
                cells: [r.label, count(r.value), percentOf(r.value, statusTotal)],
                values: [r.label, r.value, r.value],
              }))}
            />
          }
        >
          {/* Workflow order, not ranked: the stages read like a funnel. */}
          <BarListChart
            title={source === "pos" ? a.analytics.salesByStatus : a.analytics.ordersByStatus}
            rows={statusRows}
            seriesLabel={a.analytics.count}
            format={count}
          />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={a.analytics.topProducts}
          description={a.analytics.topProductsHint}
          empty={best.length === 0}
          table={
            <ChartTable
              columns={[a.products.product, a.analytics.units, a.analytics.revenue]}
              rows={best.map((g) => ({
                key: g.key,
                cells: [
                  <Link key="name" href={productHref(g.key)} className="font-medium hover:underline">
                    {g.name ?? g.key}
                  </Link>,
                  count(g.pairs),
                  price(g.revenue),
                ],
                values: [g.name ?? g.key, g.pairs, g.revenue],
              }))}
            />
          }
        >
          <BarListChart
            title={a.analytics.topProducts}
            rows={best.map((g) => ({ id: g.key, label: g.name ?? g.key, value: g.pairs }))}
            seriesLabel={a.analytics.units}
            format={pairs}
            short={count}
            labelWidth={148}
          />
        </ChartCard>

        <ChartCard
          title={a.analytics.breakdown}
          description={a.analytics.dimensions[dimension]}
          empty={dimensionRevenue === 0}
          toolbar={
            <FilterChips
              value={dimension}
              onChange={setDimension}
              options={DIMENSIONS.map((d) => ({ id: d, label: a.analytics.dimensions[d] }))}
            />
          }
          table={
            <ChartTable
              columns={[a.analytics.dimensions[dimension], a.analytics.units, a.analytics.revenue, a.analytics.share]}
              rows={dimensionRows.map((g) => ({
                key: g.key,
                cells: [
                  g.color ? <ColorTag key="name" color={g.color} /> : dimensionName(g.key),
                  count(g.pairs), price(g.revenue), percentOf(g.revenue, dimensionRevenue)],
                values: [dimensionName(g.key), g.pairs, g.revenue, g.revenue],
              }))}
            />
          }
        >
          <BarListChart
            title={`${a.analytics.breakdown} · ${a.analytics.dimensions[dimension]}`}
            rows={dimensionRows.map((g) => ({ id: g.key, label: dimensionName(g.key), value: g.revenue }))}
            seriesLabel={a.analytics.revenue}
            format={price}
          />
        </ChartCard>
      </div>

      <ChartCard
        title={a.analytics.discountPerf}
        description={a.analytics.discountPerfHint}
        empty={discountRows.length === 0}
        emptyTitle={a.analytics.noDiscountSales}
        toolbar={
          <dl className="grid w-full grid-cols-3 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">{a.analytics.onDiscount}</dt>
              <dd className="text-base font-bold tabular-nums">
                {pairs(t.promoPairs)}{" "}
                <span className="text-xs font-medium text-muted-foreground">{percentOf(t.promoPairs, t.pairs)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{a.analytics.revenueOnDiscount}</dt>
              <dd className="text-base font-bold tabular-nums">{price(t.promoRevenue)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{a.analytics.savings}</dt>
              <dd className="text-base font-bold tabular-nums text-foreground">{price(t.promo)}</dd>
            </div>
          </dl>
        }
        table={
          <ChartTable
            columns={[
              a.analytics.discount,
              a.analytics.uses,
              a.analytics.units,
              a.analytics.revenue,
              a.analytics.savings,
            ]}
            rows={discountRows.map((g) => ({
              key: g.key,
              cells: [
                can("discounts") && discountExists(g.key) ? (
                  <Link key="name" href={discountHref(g.key)} className="font-medium hover:underline">
                    {discountName(g)}
                  </Link>
                ) : (
                  discountName(g)
                ),
                count(g.count),
                count(g.pairs),
                price(g.revenue),
                price(g.savings),
              ],
              values: [discountName(g), g.count, g.pairs, g.revenue, g.savings],
            }))}
          />
        }
        footer={
          can("discounts") ? (
            <Link href={href("/admin/discounts/")} className="font-medium text-foreground hover:underline">
              {a.analytics.manageDiscounts}
            </Link>
          ) : undefined
        }
      >
        <BarListChart
          title={a.analytics.discountPerf}
          rows={discountRows.map((g) => ({ id: g.key, label: discountName(g), value: g.revenue }))}
          seriesLabel={a.analytics.revenue}
          format={price}
          labelWidth={148}
        />
      </ChartCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title={a.analytics.sizeDemand}
          description={a.analytics.sizeDemandHint}
          empty={sizeRows.every((r) => r.value === 0)}
          table={
            <ChartTable
              columns={[a.stock.size, a.analytics.units, a.analytics.share]}
              rows={sizeRows.map((r) => ({
                key: r.id,
                cells: [r.label, count(r.value), percentOf(r.value, t.pairs)],
                values: [Number(r.id), r.value, r.value],
              }))}
            />
          }
        >
          <ColumnChart
            title={a.analytics.sizeDemand}
            height={COLUMN_HEIGHT}
            rows={sizeRows}
            tick={(row) => size(Number(row.id))}
            seriesLabel={a.analytics.units}
            format={pairs}
            highlight={peakOf(sizeRows)}
            integer
          />
        </ChartCard>

        <ChartCard
          title={a.analytics.busiest}
          description={a.analytics.busiestHint}
          empty={busyRows.every((r) => r.value === 0)}
          toolbar={
            <FilterChips
              value={busy}
              onChange={setBusy}
              options={[
                { id: "weekday" as const, label: a.analytics.byWeekday },
                { id: "hour" as const, label: a.analytics.byHour },
              ]}
            />
          }
          table={
            <ChartTable
              columns={[busy === "weekday" ? a.analytics.day : a.analytics.byHour, countLabel]}
              rows={busyRows.map((r, i) => ({ key: r.id, cells: [r.label, count(r.value)], values: [i, r.value] }))}
            />
          }
        >
          <ColumnChart
            title={`${a.analytics.busiest} · ${busy === "weekday" ? a.analytics.byWeekday : a.analytics.byHour}`}
            height={COLUMN_HEIGHT}
            rows={busyRows}
            tick={busyTick}
            seriesLabel={countLabel}
            format={count}
            highlight={peakOf(busyRows)}
            integer
          />
        </ChartCard>
      </div>

      {source !== "orders" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title={a.analytics.payments}
            description={a.analytics.paymentsHint}
            empty={paymentRevenue === 0}
            table={
              <ChartTable
                columns={[a.sale.paymentMethod, a.analytics.sales, a.analytics.revenue, a.analytics.share]}
                rows={payments.map((g) => ({
                  key: g.key,
                  cells: [a.sale.payments[g.key], count(g.count), price(g.revenue), percentOf(g.revenue, paymentRevenue)],
                  values: [a.sale.payments[g.key], g.count, g.revenue, g.revenue],
                }))}
              />
            }
          >
            <BarListChart
              title={a.analytics.payments}
              rows={payments.map((g) => ({ id: g.key, label: a.sale.payments[g.key], value: g.revenue }))}
              seriesLabel={a.analytics.revenue}
              format={price}
            />
          </ChartCard>

          <ChartCard
            title={a.analytics.staff}
            description={a.analytics.staffHint}
            empty={staff.length === 0}
            table={
              <ChartTable
                columns={[a.sale.cashier, a.analytics.sales, a.analytics.units, a.analytics.revenue]}
                rows={staff.map((g) => ({
                  key: g.key,
                  cells: [g.name ?? "—", count(g.count), count(g.pairs), price(g.revenue)],
                  values: [g.name ?? null, g.count, g.pairs, g.revenue],
                }))}
              />
            }
          >
            <BarListChart
              title={a.analytics.staff}
              rows={staff.map((g) => ({ id: g.key, label: g.name ?? "—", value: g.revenue }))}
              seriesLabel={a.analytics.revenue}
              format={price}
            />
          </ChartCard>
        </div>
      )}

      {source !== "pos" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            title={a.analytics.cities}
            description={a.analytics.citiesHint}
            empty={cities.length === 0}
            table={
              <ChartTable
                columns={[a.common.city, a.analytics.orders, a.analytics.revenue]}
                rows={cities.map((g) => ({
                  key: g.key,
                  cells: [cityName(g.key), count(g.count), price(g.revenue)],
                  values: [cityName(g.key), g.count, g.revenue],
                }))}
              />
            }
          >
            <BarListChart
              title={a.analytics.cities}
              rows={cities.map((g) => ({ id: g.key, label: cityName(g.key), value: g.count }))}
              seriesLabel={a.analytics.orders}
              format={count}
            />
          </ChartCard>

          <ChartCard
            title={a.analytics.returns}
            description={a.analytics.returnsHint}
            empty={rs.total === 0}
            emptyTitle={a.analytics.noReturns}
            toolbar={
              <dl className="grid w-full grid-cols-3 gap-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">{a.analytics.requests}</dt>
                  <dd className="text-base font-bold">{count(rs.total)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {a.returns.types.return} / {a.returns.types.exchange}
                  </dt>
                  <dd className="text-base font-bold">
                    {count(rs.byType.return)} / {count(rs.byType.exchange)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{a.analytics.refunds}</dt>
                  <dd className="text-base font-bold">{price(rs.refunds)}</dd>
                </div>
              </dl>
            }
            table={
              <ChartTable
                columns={[a.returns.reason, a.analytics.count, a.analytics.share]}
                rows={rs.byReason.map((r) => ({
                  key: r.key,
                  cells: [a.returns.reasons[r.key], count(r.count), percentOf(r.count, rs.total)],
                  values: [a.returns.reasons[r.key], r.count, r.count],
                }))}
              />
            }
            footer={
              can("returns") ? (
                <Link href={href("/admin/returns/")} className="font-medium text-foreground hover:underline">
                  {a.overview.viewAll}
                </Link>
              ) : undefined
            }
          >
            <BarListChart
              title={`${a.analytics.returns} · ${a.analytics.byReason}`}
              rows={rs.byReason.map((r) => ({ id: r.key, label: a.returns.reasons[r.key], value: r.count }))}
              seriesLabel={a.analytics.requests}
              format={count}
            />
          </ChartCard>
        </div>
      )}

      <Panel title={a.analytics.topCustomers} description={a.analytics.topCustomersHint}>
        {customersTop.length === 0 ? (
          <EmptyRows title={a.analytics.noCustomers} description="" />
        ) : (
          <TopCustomersTable rows={customersTop} />
        )}
      </Panel>

      <p className="text-[11px] text-muted-foreground">
        {a.analytics.excluded} {a.analytics.timezone}
      </p>
    </>
  );
}

/** Best customers of the period, with the shared header sort menu. */
function TopCustomersTable({ rows }: { rows: ReturnType<typeof topCustomers> }) {
  const { a, locale, href, price } = useAdminI18n();
  const { can } = useSession();
  const count = (v: number) => formatNumber(v);
  const { sort, setSort, rows: sorted } = useLocalSort(rows, {
    name: (c) => c.name || null,
    count: (c) => c.count,
    spent: (c) => c.spent,
    last: (c) => c.last,
  });
  return (
    <Table className="text-xs">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <SortHead id="name" sort={sort} onSort={setSort}>{a.analytics.customer}</SortHead>
          <SortHead id="count" sort={sort} onSort={setSort} className="text-end">{a.customers.purchases}</SortHead>
          <SortHead id="spent" sort={sort} onSort={setSort} className="text-end">{a.analytics.spent}</SortHead>
          <SortHead id="last" sort={sort} onSort={setSort} className="hidden text-end sm:table-cell">
            {a.analytics.lastPurchase}
          </SortHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="px-4 font-medium">
              {can("customers") ? (
                <Link
                  href={`${href("/admin/customers/view/")}?id=${encodeURIComponent(c.id)}`}
                  className="hover:underline"
                >
                  <bdi>{c.name || a.customers.unknown}</bdi>
                </Link>
              ) : (
                <bdi>{c.name || a.customers.unknown}</bdi>
              )}
            </TableCell>
            <TableCell className="px-4 text-end tabular-nums">{count(c.count)}</TableCell>
            <TableCell className="px-4 text-end font-semibold tabular-nums">{price(c.spent)}</TableCell>
            <TableCell className="hidden px-4 text-end tabular-nums text-muted-foreground sm:table-cell">
              {formatStamp(c.last, locale)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
