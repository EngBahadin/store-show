"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import {
  ChartCard,
  ChartTable,
  KpiTile,
  TrendChart,
  TrendLegend,
  type KpiTileProps,
} from "@/components/admin/charts";
import { FilterChips, LoadingRows, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import {
  bucketLabel,
  buildPeriod,
  pctChange,
  spanLabel,
  toTransactions,
  topProducts,
  totalsByBucket,
  totalsOf,
  within,
  type RangeId,
} from "@/lib/admin/analytics";
import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import {
  LOW_STOCK,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { orderStatusTone, type Tone } from "@/lib/admin/tones";
import { orderTotal, type OrderStatus, type ReturnStatus } from "@/lib/admin/types";
import { formatNumber } from "@/lib/format";
import { discountStatus, useDiscounts } from "@/lib/store/discounts";
import { useClock } from "@/lib/store/persisted";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** Server-side stand-in for "now"; the browser swaps in the real clock after hydration. */
const BUILD_NOW = Date.UTC(2026, 11, 3);
const RANGES: RangeId[] = ["today", "7d", "30d", "90d"];
const TREND_HEIGHT = 260;
const DAY = 24 * 60 * 60 * 1000;
const ENDING_DAYS = 3;
const ROW_LINK = "outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted";

type AttentionItem = {
  label: string;
  count: number;
  href: string;
  tone: Tone;
  allowed: boolean;
};

export default function AdminOverviewPage() {
  const { a, href, locale, price, currencyCode } = useAdminI18n();
  const { can } = useSession();
  const [range, setRange] = useState<RangeId>("30d");

  const orders = useOrders();
  const sales = useSales();
  const customers = useCustomers();
  const returns = useReturns();
  const discounts = useDiscounts();
  const { qtyOf, hydrated: stockReady } = useStock();
  const { products, unpricedCount, hydrated: catalogueReady } = useSeller();
  const now = useClock(BUILD_NOW);

  const showPerformance = can("analytics");
  const showOrders = can("orders");
  const showReturns = can("returns");
  const showStock = can("stock");
  const showProducts = can("products");
  const showDiscounts = can("discounts");

  const period = useMemo(() => buildPeriod(range, now), [range, now]);

  const perf = useMemo(() => {
    if (!showPerformance) return null;

    const txns = toTransactions(orders.items, sales.items, "all", customers.items);
    const cur = within(txns, period.start, period.end);
    const prevFirst = period.prevBuckets[0].start;
    const prevLast = period.prevBuckets[period.prevBuckets.length - 1].end;
    return {
      totals: totalsOf(cur),
      // Compare periods at the same point, including when the current day is only partly over.
      before: totalsOf(within(txns, period.prevStart, period.prevEnd)),
      buckets: totalsByBucket(cur, period.buckets),
      prevBuckets: totalsByBucket(within(txns, prevFirst, prevLast), period.prevBuckets),
      best: topProducts(cur, 5),
    };
  }, [showPerformance, orders.items, sales.items, customers.items, period]);

  const stockCounts = useMemo(() => {
    let low = 0;
    let out = 0;
    if (showStock) {
      for (const product of products) {
        const quantities = product.sizes.map((size) => qtyOf(product, size));
        if (quantities.some((qty) => qty > 0 && qty <= LOW_STOCK)) low++;
        if (quantities.includes(0)) out++;
      }
    }
    return { low, out };
  }, [showStock, products, qtyOf]);

  const ready =
    (!(showPerformance || showOrders) || (orders.hydrated && customers.hydrated)) &&
    (!showPerformance || sales.hydrated) &&
    (!showReturns || returns.hydrated) &&
    (!showDiscounts || discounts.hydrated) &&
    (!showStock || stockReady) &&
    (!(showProducts || showStock) || catalogueReady);

  const header = <PageHeader title={a.nav.overview} />;
  if (!ready) {
    return (
      <>
        {header}
        <LoadingRows />
      </>
    );
  }

  const orderCount = (status: OrderStatus) => orders.items.filter((order) => order.status === status).length;
  const returnCount = (status: ReturnStatus) => returns.items.filter((item) => item.status === status).length;

  const attention: AttentionItem[] = [
    {
      label: a.overview.pendingOrders,
      count: orderCount("pending"),
      href: `${href("/admin/orders/")}?status=pending`,
      tone: "warning",
      allowed: showOrders,
    },
    {
      label: a.overview.toShip,
      count: orderCount("confirmed"),
      href: `${href("/admin/orders/")}?status=confirmed`,
      tone: "info",
      allowed: showOrders,
    },
    {
      label: a.overview.returnRequests,
      count: returnCount("requested"),
      href: `${href("/admin/returns/")}?status=requested`,
      tone: "warning",
      allowed: showReturns,
    },
    {
      label: a.overview.approvedReturns,
      count: returnCount("approved"),
      href: `${href("/admin/returns/")}?status=approved`,
      tone: "info",
      allowed: showReturns,
    },
    {
      label: a.overview.lowStock,
      count: stockCounts.low,
      href: `${href("/admin/stock/")}?level=low`,
      tone: "warning",
      allowed: showStock,
    },
    {
      label: a.overview.soldOutSizes,
      count: stockCounts.out,
      href: `${href("/admin/stock/")}?level=out`,
      tone: "danger",
      allowed: showStock,
    },
    {
      label: a.overview.unpriced,
      count: unpricedCount,
      href: `${href("/admin/products/")}?availability=unpriced`,
      tone: "warning",
      allowed: showProducts,
    },
    {
      label: a.overview.endingSoon.replace("{days}", String(ENDING_DAYS)),
      count: discounts.items.filter(
        (discount) =>
          discountStatus(discount, now) === "active" &&
          discount.endsAt != null &&
          Date.parse(discount.endsAt) - now <= ENDING_DAYS * DAY,
      ).length,
      href: `${href("/admin/discounts/")}?status=active`,
      tone: "warning",
      allowed: showDiscounts,
    },
  ];
  const showAttention = attention.some((item) => item.allowed);
  const activeAttention = attention.filter((item) => item.allowed && item.count > 0);

  const kpis: KpiTileProps[] = perf
    ? [
        {
          label: a.analytics.revenue,
          value: price(perf.totals.revenue),
          delta: pctChange(perf.totals.revenue, perf.before.revenue),
        },
        {
          label: a.analytics.orders,
          value: formatNumber(perf.totals.orders),
          delta: pctChange(perf.totals.orders, perf.before.orders),
          href: showOrders ? href("/admin/orders/") : undefined,
        },
        {
          label: a.analytics.sales,
          value: formatNumber(perf.totals.sales),
          delta: pctChange(perf.totals.sales, perf.before.sales),
        },
        {
          label: a.analytics.pairsSold,
          value: formatNumber(perf.totals.pairs),
          delta: pctChange(perf.totals.pairs, perf.before.pairs),
        },
      ]
    : [];

  const ticks = period.buckets.map((bucket) => bucketLabel(bucket, period.granularity, locale, "tick"));
  const labels = period.buckets.map((bucket) => bucketLabel(bucket, period.granularity, locale, "full"));
  const current = perf?.buckets.map((bucket, i) => (i < period.firstFuture ? bucket.revenue : null)) ?? [];
  const previous = perf?.prevBuckets.map((bucket) => bucket.revenue) ?? [];
  const trendEmpty = current.every((value) => !value) && previous.every((value) => !value);
  const recentOrders = showOrders
    ? [...orders.items].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 5)
    : [];
  const customerName = new Map(customers.items.map((customer) => [customer.id, customer.name]));

  return (
    <>
      {header}

      {perf && (
        <section aria-labelledby="overview-performance" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="overview-performance" className="text-sm font-semibold">{a.overview.performance}</h2>
              <p className="text-xs text-muted-foreground">
                {spanLabel(period.start, period.end, locale)} · {a.analytics.vsPrev}
              </p>
            </div>
            <FilterChips
              value={range}
              onChange={setRange}
              options={RANGES.map((id) => ({ id, label: a.analytics.ranges[id] }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((kpi) => <KpiTile key={kpi.label} {...kpi} compact />)}
          </div>
        </section>
      )}

      {(perf || showAttention) && (
        <div className={cn("grid items-start gap-4", perf && showAttention && "lg:grid-cols-3")}>
          {perf && (
            <ChartCard
              className={cn(showAttention && "lg:col-span-2")}
              title={a.analytics.revenue}
              empty={trendEmpty}
              toolbar={<TrendLegend current={a.analytics.thisPeriod} previous={a.analytics.prevPeriod} />}
              table={
                <ChartTable
                  columns={[a.common.date, a.analytics.thisPeriod, a.analytics.prevPeriod]}
                  rows={labels
                    .map((label, i) => ({
                      key: String(i),
                      cells: [label, current[i] == null ? "—" : price(current[i]), price(previous[i])],
                    }))
                    .reverse()}
                />
              }
            >
              <TrendChart
                height={TREND_HEIGHT}
                title={`${a.analytics.revenue} · ${a.analytics.ranges[range]}`}
                ticks={ticks}
                labels={labels}
                current={current}
                previous={previous}
                currentLabel={a.analytics.thisPeriod}
                previousLabel={a.analytics.prevPeriod}
                format={price}
                formatTick={currencyCode === "USD" ? (value) => price(value, false) : undefined}
              />
            </ChartCard>
          )}

          {showAttention && (
            <Panel title={a.overview.attention}>
              {activeAttention.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">{a.overview.allClear}</p>
              ) : (
                <ul className="divide-y">
                  {activeAttention.map((item) => (
                    <li key={item.href}>
                      <Link href={item.href} className={cn("flex items-center justify-between gap-3 px-4 py-2.5 text-xs", ROW_LINK)}>
                        <span>{item.label}</span>
                        <StatusBadge tone={item.tone} className="shrink-0 tabular-nums">
                          {formatNumber(item.count)}
                        </StatusBadge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}

      {(showOrders || perf) && (
        <div className={cn("grid items-start gap-4", showOrders && perf && "lg:grid-cols-2")}>
          {showOrders && (
            <Panel
              title={a.overview.recentOrders}
              action={
                <Link href={href("/admin/orders/")} className="text-xs font-medium text-muted-foreground hover:underline">
                  {a.overview.viewAll}
                </Link>
              }
            >
              {recentOrders.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">{a.overview.noOrders}</p>
              ) : (
                <ul className="divide-y">
                  {recentOrders.map((order) => (
                    <li key={order.id}>
                      <Link
                        href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(order.id)}`}
                        className={cn("flex items-center justify-between gap-3 px-4 py-3 text-xs", ROW_LINK)}
                      >
                        <span className="min-w-0">
                          <span className="flex items-baseline gap-2">
                            <span className="shrink-0 font-semibold tabular-nums">#{order.number}</span>
                            <span dir="auto" className="truncate">
                              {customerName.get(order.customerId) ?? a.customers.unknown}
                            </span>
                          </span>
                          <span className="mt-1 block text-[11px] text-muted-foreground">
                            {formatDateTime(order.createdAt, locale)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="font-semibold tabular-nums">{price(orderTotal(order))}</span>
                          <StatusBadge tone={orderStatusTone[order.status]}>{a.orders.statuses[order.status]}</StatusBadge>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {perf && (
            <Panel title={a.overview.bestSellers}>
              {perf.best.length === 0 ? (
                <p className="px-4 py-3 text-xs text-muted-foreground">{a.analytics.noData}</p>
              ) : (
                <ul className="divide-y">
                  {perf.best.map((product) => {
                    const rowClass = "flex items-center justify-between gap-3 px-4 py-3 text-xs";
                    const content = (
                      <>
                        <span dir="auto" className="min-w-0 font-medium">{product.name ?? product.key}</span>
                        <span className="shrink-0 tabular-nums">
                          {formatNumber(product.pairs)} {a.common.pairs}
                        </span>
                      </>
                    );
                    return (
                      <li key={product.key}>
                        {showProducts ? (
                          <Link
                            href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(product.key)}`}
                            className={cn(rowClass, ROW_LINK)}
                          >
                            {content}
                          </Link>
                        ) : (
                          <div className={rowClass}>{content}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
