"use client";

import {
  BadgePercent,
  CalendarClock,
  ChevronRight,
  Clock3,
  Hourglass,
  PackageCheck,
  PackageX,
  Plus,
  ShoppingBag,
  Tag,
  TriangleAlert,
  Truck,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  ChartCard,
  ChartTable,
  HealthGauge,
  KpiTile,
  TrendChart,
  TrendLegend,
  type HealthTone,
  type KpiTileProps,
} from "@/components/admin/charts";
import {
  DiscountStatusBadge,
  DiscountValueBadge,
  useDiscountText,
} from "@/components/admin/discount-parts";
import { EmptyRows, FilterChips, LoadingRows, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { FRESHNESS_WINDOW_DAYS, productImage, type Product } from "@/data/products";
import {
  bucketLabel,
  buildPeriod,
  byDiscount,
  compactNumber,
  pctChange,
  spanLabel,
  toTransactions,
  topProducts,
  totalsByBucket,
  totalsOf,
  within,
  type RangeId,
} from "@/lib/admin/analytics";
import { activityHref, formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import {
  LOW_STOCK,
  useActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import type { Tone } from "@/lib/admin/tones";
import { activityTone, orderStatusTone } from "@/lib/admin/tones";
import { orderTotal, type OrderStatus, type ReturnStatus } from "@/lib/admin/types";
import { formatNumber } from "@/lib/format";
import { discountStatus, productSale, useDiscounts, type Discount } from "@/lib/store/discounts";
import { useStoreSettings } from "@/lib/store/store-settings";
import { useClock } from "@/lib/store/persisted";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** Server-side stand-in for "now"; the browser swaps in the real clock after hydration. */
const BUILD_NOW = Date.UTC(2026, 11, 3);
const RANGES: RangeId[] = ["today", "7d", "30d", "90d"];
const TREND_HEIGHT = 260;
const DAY = 24 * 60 * 60 * 1000;
/** A running discount ending within this many days is flagged under "Needs attention". */
const ENDING_DAYS = 3;
/** Discounts shown as cards on the overview; the rest are on the Discounts page. */
const DISCOUNT_CARDS = 4;

type AttentionItem = {
  key: string;
  label: string;
  count: number;
  href: string;
  icon: LucideIcon;
  tone: Tone;
};

export default function AdminOverviewPage() {
  const { a, href, locale, price, size, t } = useAdminI18n();
  const { settings: storeSettings } = useStoreSettings();
  const { can, me } = useSession();
  const [range, setRange] = useState<RangeId>("30d");

  const orders = useOrders();
  const sales = useSales();
  const customers = useCustomers();
  const returns = useReturns();
  const activity = useActivity();
  const discounts = useDiscounts();
  const discountText = useDiscountText();
  const stock = useStock();
  const { qtyOf } = stock;
  const { products, healthScore, staleCount, unpricedCount, hydrated: catalogueReady } = useSeller();
  const now = useClock(BUILD_NOW);

  const period = useMemo(() => buildPeriod(range, now), [range, now]);

  const perf = useMemo(() => {
    const txns = toTransactions(orders.items, sales.items, "all", customers.items);
    const cur = within(txns, period.start, period.end);
    const prevFirst = period.prevBuckets[0].start;
    const prevLast = period.prevBuckets[period.prevBuckets.length - 1].end;
    return {
      totals: totalsOf(cur),
      // Compared with the previous period cut at the same point, so a
      // half-finished day isn't measured against a whole one.
      before: totalsOf(within(txns, period.prevStart, period.prevEnd)),
      buckets: totalsByBucket(cur, period.buckets),
      prevBuckets: totalsByBucket(within(txns, prevFirst, prevLast), period.prevBuckets),
      best: topProducts(cur, 5),
      discountSales: byDiscount(cur),
    };
  }, [orders.items, sales.items, customers.items, period]);

  const inventory = useMemo(() => {
    let pairs = 0;
    let value = 0;
    let low = 0;
    let out = 0;
    const running: { product: Product; sizes: { size: number; qty: number }[] }[] = [];
    for (const p of products) {
      const qtys = p.sizes.map((s) => ({ size: s, qty: qtyOf(p, s) }));
      const total = qtys.reduce((sum, q) => sum + q.qty, 0);
      pairs += total;
      value += total * p.price;
      const lowSizes = qtys.filter((q) => q.qty > 0 && q.qty <= LOW_STOCK);
      if (lowSizes.length) {
        low++;
        running.push({ product: p, sizes: lowSizes });
      }
      if (qtys.some((q) => q.qty === 0)) out++;
    }
    // Fewest pairs left first.
    running.sort(
      (x, y) =>
        Math.min(...x.sizes.map((s) => s.qty)) - Math.min(...y.sizes.map((s) => s.qty)) ||
        y.sizes.length - x.sizes.length,
    );
    return { pairs, value, low, out, running: running.slice(0, 6) };
  }, [products, qtyOf]);

  const ready =
    orders.hydrated &&
    sales.hydrated &&
    customers.hydrated &&
    returns.hydrated &&
    activity.hydrated &&
    discounts.hydrated &&
    stock.hydrated &&
    catalogueReady;

  const orderCount = (status: OrderStatus) => orders.items.filter((o) => o.status === status).length;
  const returnCount = (status: ReturnStatus) => returns.items.filter((r) => r.status === status).length;
  const productHref = (slug: string) => `${href("/admin/products/view/")}?slug=${encodeURIComponent(slug)}`;
  const customerName = new Map(customers.items.map((c) => [c.id, c.name]));

  const showPerformance = can("analytics");
  const showOrders = can("orders");
  const showHealth = can("products");
  const showDiscounts = can("discounts");

  const actions = (
    <>
      {can("sale", "create") && (
        <Button nativeButton={false} render={<Link href={href("/admin/sale/")} />}>
          <ShoppingBag data-icon="inline-start" />
          {a.overview.newSale}
        </Button>
      )}
      {can("orders", "create") && (
        <Button variant="outline" nativeButton={false} render={<Link href={href("/admin/orders/new/")} />}>
          <Plus data-icon="inline-start" />
          {a.overview.newOrder}
        </Button>
      )}
      {can("products", "create") && (
        <Button variant="outline" nativeButton={false} render={<Link href={href("/admin/products/new/")} />}>
          <Plus data-icon="inline-start" />
          {a.overview.addProduct}
        </Button>
      )}
      {can("discounts", "create") && (
        <Button variant="outline" nativeButton={false} render={<Link href={href("/admin/discounts/new/")} />}>
          <BadgePercent data-icon="inline-start" />
          {a.discounts.add}
        </Button>
      )}
    </>
  );

  const header = (
    <PageHeader
      title={a.nav.overview}
      subtitle={`${a.overview.welcome.replace("{name}", me?.name ?? "")} · ${storeSettings.name}`}
      actions={actions}
    />
  );

  if (!ready) {
    return (
      <>
        {header}
        <LoadingRows />
      </>
    );
  }

  /* ------------------------------------------------------- performance */

  const { totals: tt, before: bb, buckets } = perf;
  // Hours of today that haven't come yet stay off the sparklines and the line.
  const past = buckets.slice(0, period.firstFuture);
  const kpis: KpiTileProps[] = [
    {
      label: a.analytics.revenue,
      value: price(tt.revenue),
      delta: pctChange(tt.revenue, bb.revenue),
      spark: past.map((x) => x.revenue),
    },
    {
      label: a.analytics.orders,
      value: formatNumber(tt.orders),
      delta: pctChange(tt.orders, bb.orders),
      spark: past.map((x) => x.orders),
      href: showOrders ? href("/admin/orders/") : undefined,
    },
    {
      label: a.analytics.sales,
      value: formatNumber(tt.sales),
      delta: pctChange(tt.sales, bb.sales),
      spark: past.map((x) => x.sales),
    },
    {
      label: a.analytics.pairsSold,
      value: formatNumber(tt.pairs),
      delta: pctChange(tt.pairs, bb.pairs),
      spark: past.map((x) => x.pairs),
    },
  ];

  const ticks = period.buckets.map((x) => bucketLabel(x, period.granularity, locale, "tick"));
  const labels = period.buckets.map((x) => bucketLabel(x, period.granularity, locale, "full"));
  const current = buckets.map((x, i) => (i < period.firstFuture ? x.revenue : null));
  const previous = perf.prevBuckets.map((x) => x.revenue);
  const trendEmpty = current.every((v) => !v) && previous.every((v) => !v);

  /* ---------------------------------------------------- needs attention */

  const attention: AttentionItem[] = [
    ...(can("orders")
      ? [
          {
            key: "pending",
            label: a.overview.pendingOrders,
            count: orderCount("pending"),
            href: `${href("/admin/orders/")}?status=pending`,
            icon: Clock3,
            tone: "warning" as const,
          },
          {
            key: "confirmed",
            label: a.overview.toShip,
            count: orderCount("confirmed"),
            href: `${href("/admin/orders/")}?status=confirmed`,
            icon: Truck,
            tone: "info" as const,
          },
        ]
      : []),
    ...(can("returns")
      ? [
          {
            key: "requested",
            label: a.overview.returnRequests,
            count: returnCount("requested"),
            href: `${href("/admin/returns/")}?status=requested`,
            icon: Undo2,
            tone: "warning" as const,
          },
          {
            key: "approved",
            label: a.overview.approvedReturns,
            count: returnCount("approved"),
            href: `${href("/admin/returns/")}?status=approved`,
            icon: PackageCheck,
            tone: "info" as const,
          },
        ]
      : []),
    ...(can("stock")
      ? [
          {
            key: "low",
            label: a.overview.lowStock,
            count: inventory.low,
            href: `${href("/admin/stock/")}?level=low`,
            icon: TriangleAlert,
            tone: "warning" as const,
          },
          {
            key: "out",
            label: a.overview.soldOutSizes,
            count: inventory.out,
            href: `${href("/admin/stock/")}?level=out`,
            icon: PackageX,
            tone: "danger" as const,
          },
        ]
      : []),
    ...(can("products")
      ? [
          {
            key: "unpriced",
            label: a.overview.unpriced,
            count: unpricedCount,
            href: `${href("/admin/products/")}?availability=unpriced`,
            icon: Tag,
            tone: "warning" as const,
          },
          {
            key: "stale",
            label: a.overview.stale.replace("{days}", String(FRESHNESS_WINDOW_DAYS)),
            count: staleCount,
            href: `${href("/admin/products/")}?availability=stale`,
            icon: CalendarClock,
            tone: "neutral" as const,
          },
        ]
      : []),
    ...(can("discounts")
      ? [
          {
            key: "discounts-ending",
            label: a.overview.endingSoon.replace("{days}", String(ENDING_DAYS)),
            count: discounts.items.filter(
              (d) =>
                discountStatus(d, now) === "active" &&
                d.endsAt != null &&
                Date.parse(d.endsAt) - now <= ENDING_DAYS * DAY,
            ).length,
            href: `${href("/admin/discounts/")}?status=active`,
            icon: Hourglass,
            tone: "warning" as const,
          },
        ]
      : []),
  ];
  const allClear = attention.every((item) => item.count === 0);

  /* --------------------------------------------------------- discounts */

  const running = discounts.items.filter((d) => discountStatus(d, now) === "active");
  const upcoming = discounts.items.filter((d) => discountStatus(d, now) === "scheduled");
  const onSaleOnline = products.filter((p) =>
    productSale(
      p,
      running.filter((d) => d.channels.includes("website")),
    ),
  ).length;
  const byTime = (pick: (d: Discount) => string | null) => (x: Discount, y: Discount) =>
    (pick(x) ?? "\uffff").localeCompare(pick(y) ?? "\uffff");
  // Running ones ending soonest first, then the next to start.
  const discountCards = [
    ...[...running].sort(byTime((d) => d.endsAt)),
    ...[...upcoming].sort(byTime((d) => d.startsAt)),
  ].slice(0, DISCOUNT_CARDS);
  const discountSales = new Map(perf.discountSales.map((g) => [g.key, g]));
  const discountsSummary = a.overview.discountsSummary
    .replace("{active}", formatNumber(running.length))
    .replace("{scheduled}", formatNumber(upcoming.length))
    .replace("{products}", formatNumber(onSaleOnline));

  /* ------------------------------------------------------------ health */

  const healthTone: HealthTone = healthScore >= 90 ? "good" : healthScore >= 60 ? "fair" : "poor";
  const healthLabel =
    healthTone === "good" ? a.overview.healthGood : healthTone === "fair" ? a.overview.healthFair : a.overview.healthPoor;
  const badgeTone: Tone = healthTone === "good" ? "success" : healthTone === "fair" ? "warning" : "danger";
  const healthText = a.overview.healthUpdated
    .replace("{updated}", formatNumber(Math.max(0, products.length - staleCount)))
    .replace("{total}", formatNumber(products.length))
    .replace("{days}", String(FRESHNESS_WINDOW_DAYS));

  /* ------------------------------------------------------------- lists */

  const recentOrders = [...orders.items].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 6);
  const recentActivity = [...activity.items].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 6);
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const bestMax = Math.max(1, ...perf.best.map((g) => g.pairs));

  return (
    <>
      {header}

      {showPerformance && (
        <section aria-labelledby="overview-performance" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <h2 id="overview-performance" className="text-sm font-semibold">
                {a.overview.performance}
              </h2>
              <span className="text-xs text-muted-foreground">{spanLabel(period.start, period.end, locale)}</span>
            </div>
            <div className="flex items-center gap-2">
              <FilterChips
                value={range}
                onChange={setRange}
                options={RANGES.map((r) => ({ id: r, label: a.analytics.ranges[r] }))}
              />
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<Link href={href("/admin/analytics/")} />}
                className="hidden sm:inline-flex"
              >
                {a.overview.fullAnalytics}
                <ChevronRight data-icon="inline-end" className="rtl:rotate-180" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((k) => (
              <KpiTile key={k.label} {...k} />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {showPerformance && (
          <ChartCard
            className="lg:col-span-2"
            title={a.analytics.revenue}
            description={a.overview.revenueHint}
            empty={trendEmpty}
            toolbar={<TrendLegend current={a.analytics.thisPeriod} previous={a.analytics.prevPeriod} />}
            table={
              <ChartTable
                columns={[a.common.date, a.analytics.thisPeriod, a.analytics.prevPeriod]}
                rows={labels
                  .map((label, i) => ({
                    key: String(i),
                    cells: [label, current[i] == null ? "—" : price(current[i] ?? 0), price(previous[i])],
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
            />
          </ChartCard>
        )}

        {attention.length > 0 && (
          <Panel
            className={cn(!showPerformance && "lg:col-span-3")}
            title={a.overview.attention}
            description={a.overview.attentionHint}
          >
            {allClear && (
              <p className="border-b px-4 py-2.5 text-xs font-medium text-success">{a.overview.allClear}</p>
            )}
            <ul className="divide-y">
              {attention.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="flex items-center gap-3 px-4 py-2.5 text-xs outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50"
                  >
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-md border",
                        item.count ? "text-foreground" : "text-muted-foreground/60",
                      )}
                    >
                      <item.icon className="size-3.5" aria-hidden />
                    </span>
                    <span
                      className={cn("min-w-0 flex-1 truncate", item.count ? "text-foreground" : "text-muted-foreground")}
                    >
                      {item.label}
                    </span>
                    {item.count > 0 ? (
                      <StatusBadge tone={item.tone} className="tabular-nums">
                        {formatNumber(item.count)}
                      </StatusBadge>
                    ) : (
                      <span className="px-2 tabular-nums text-muted-foreground">0</span>
                    )}
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      {showDiscounts && (
        <Panel
          title={a.overview.discountsTitle}
          description={discountsSummary}
          action={
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={href("/admin/discounts/")} />}>
              {a.overview.viewAll}
              <ChevronRight data-icon="inline-end" className="rtl:rotate-180" />
            </Button>
          }
        >
          {/* What the discounts did in the period picked above. */}
          {showPerformance && (
            <dl className="grid grid-cols-3 gap-3 border-b px-4 py-3 text-xs">
              <div className="min-w-0">
                <dt className="truncate text-muted-foreground">
                  {a.analytics.onDiscount} · {a.analytics.ranges[range]}
                </dt>
                <dd className="text-base font-bold tabular-nums">
                  {formatNumber(tt.promoPairs)} {a.common.pairs}
                  <span className="ms-1.5 text-xs font-medium text-muted-foreground">
                    {tt.pairs ? `${Math.round((tt.promoPairs / tt.pairs) * 100)}%` : "—"}
                  </span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="truncate text-muted-foreground">{a.analytics.revenueOnDiscount}</dt>
                <dd className="truncate text-base font-bold tabular-nums">{price(tt.promoRevenue)}</dd>
              </div>
              <div className="min-w-0">
                <dt className="truncate text-muted-foreground">{a.analytics.savings}</dt>
                <dd className="truncate text-base font-bold tabular-nums text-destructive">{price(tt.promo)}</dd>
              </div>
            </dl>
          )}

          {discountCards.length === 0 ? (
            <EmptyRows title={a.overview.noDiscounts} description="" />
          ) : (
            <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              {discountCards.map((d) => {
                const status = discountStatus(d, now);
                const sold = discountSales.get(d.id);
                return (
                  <li key={d.id} className="min-w-0">
                    <Link
                      href={`${href("/admin/discounts/view/")}?id=${encodeURIComponent(d.id)}`}
                      className="flex h-full flex-col gap-1.5 rounded-lg border p-3 text-xs outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <DiscountValueBadge discount={d} />
                        <DiscountStatusBadge status={status} />
                      </span>
                      <span dir="auto" className="truncate text-sm font-semibold">
                        {d.name}
                      </span>
                      <span className="truncate text-[11px] text-muted-foreground">
                        {discountText.coverage(d).join(" · ")}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {status === "scheduled" && d.startsAt
                          ? a.overview.startsOn.replace("{date}", formatDateTime(d.startsAt, locale))
                          : d.endsAt
                            ? a.overview.endsOn.replace("{date}", formatDateTime(d.endsAt, locale))
                            : a.discounts.noEndDate}
                      </span>
                      {showPerformance && (
                        <span className="mt-auto flex items-baseline justify-between gap-2 border-t pt-1.5 tabular-nums">
                          <span className="text-muted-foreground">
                            {formatNumber(sold?.pairs ?? 0)} {a.common.pairs}
                          </span>
                          <span className="font-semibold text-destructive">
                            {sold?.savings ? `−${price(sold.savings)}` : "—"}
                          </span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {(showOrders || showHealth) && (
        <div className="grid gap-4 lg:grid-cols-3">
          {showOrders && (
            <Panel
              className={cn(showHealth ? "lg:col-span-2" : "lg:col-span-3")}
              title={a.overview.recentOrders}
              action={
                <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={href("/admin/orders/")} />}>
                  {a.overview.viewAll}
                  <ChevronRight data-icon="inline-end" className="rtl:rotate-180" />
                </Button>
              }
            >
              {recentOrders.length === 0 ? (
                <EmptyRows title={a.overview.noOrders} description="" />
              ) : (
                <ul className="divide-y">
                  {recentOrders.map((o) => (
                    <li key={o.id}>
                      <Link
                        href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(o.id)}`}
                        className="flex items-center gap-3 px-4 py-3 text-xs outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline gap-2">
                            <span className="font-bold tabular-nums">#{o.number}</span>
                            <span dir="auto" className="truncate text-foreground">
                              {customerName.get(o.customerId) ?? a.customers.unknown}
                            </span>
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                            {a.orders.channels[o.channel]} · {formatDateTime(o.createdAt, locale)}
                          </span>
                        </span>
                        <StatusBadge tone={orderStatusTone[o.status]} className="hidden sm:inline-flex">
                          {a.orders.statuses[o.status]}
                        </StatusBadge>
                        <span className="w-24 shrink-0 text-end font-semibold tabular-nums sm:w-32">
                          {price(orderTotal(o))}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}

          {showHealth && (
            <Panel
              className={cn(!showOrders && "lg:col-span-3")}
              title={a.overview.health}
              action={<StatusBadge tone={badgeTone}>{healthLabel}</StatusBadge>}
            >
              <div className="space-y-3 p-4">
                <HealthGauge
                  value={healthScore}
                  tone={healthTone}
                  height={140}
                  title={`${a.overview.health}: ${healthScore}% · ${healthLabel}`}
                />
                <p className="text-center text-xs text-muted-foreground">{healthText}</p>
                <dl className="grid grid-cols-3 gap-2 border-t pt-3 text-center">
                  <div className="min-w-0">
                    <dt className="truncate text-[11px] text-muted-foreground">{a.overview.products}</dt>
                    <dd className="text-sm font-bold">{formatNumber(products.length)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="truncate text-[11px] text-muted-foreground">{a.overview.pairsOnHand}</dt>
                    <dd className="text-sm font-bold">{formatNumber(inventory.pairs)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="truncate text-[11px] text-muted-foreground">{a.overview.stockValue}</dt>
                    <dd className="truncate text-sm font-bold" title={price(inventory.value)}>
                      {compactNumber(inventory.value)} {t("common.currency")}
                    </dd>
                  </div>
                </dl>
              </div>
            </Panel>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {showPerformance && (
          <Panel
            title={a.overview.bestSellers}
            description={`${a.overview.bestSellersHint} · ${a.analytics.ranges[range]}`}
          >
            {perf.best.length === 0 ? (
              <EmptyRows title={a.analytics.noData} description="" />
            ) : (
              <ul className="divide-y">
                {perf.best.map((g) => {
                  const p = bySlug.get(g.key);
                  return (
                    <li key={g.key}>
                      <Link
                        href={productHref(g.key)}
                        className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50"
                      >
                        <span className="relative size-10 shrink-0 overflow-hidden rounded-lg border bg-muted">
                          {p && <Image src={productImage(p)} alt="" fill sizes="40px" className="object-contain p-1" />}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1.5">
                          <span className="flex items-baseline justify-between gap-2 text-xs">
                            <span dir="auto" className="truncate font-semibold">{g.name ?? g.key}</span>
                            <span className="shrink-0 font-semibold tabular-nums">
                              {formatNumber(g.pairs)} {a.common.pairs}
                            </span>
                          </span>
                          {/* Meter: share of the best seller's pairs, on a lighter track of the same ink. */}
                          <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-foreground/10">
                            <span
                              className="block h-full rounded-full bg-foreground/70"
                              style={{ width: `${(g.pairs / bestMax) * 100}%` }}
                            />
                          </span>
                          <span className="block text-[11px] text-muted-foreground tabular-nums">
                            {price(g.revenue)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}

        {can("stock") && (
          <Panel
            title={a.overview.lowStockTitle}
            description={a.overview.lowStockHint.replace("{count}", String(LOW_STOCK))}
            action={
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<Link href={`${href("/admin/stock/")}?level=low`} />}
              >
                {a.overview.viewAll}
                <ChevronRight data-icon="inline-end" className="rtl:rotate-180" />
              </Button>
            }
          >
            {inventory.running.length === 0 ? (
              <EmptyRows title={a.overview.noLowStock} description="" />
            ) : (
              <ul className="divide-y">
                {inventory.running.map(({ product: p, sizes }) => (
                  <li key={p.slug}>
                    <Link
                      href={productHref(p.slug)}
                      className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-muted/50 focus-visible:bg-muted/50"
                    >
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-lg border bg-muted">
                        <Image src={productImage(p)} alt="" fill sizes="40px" className="object-contain p-1" />
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span dir="auto" className="block truncate text-xs font-semibold">{p.name}</span>
                        <span className="flex flex-wrap gap-1">
                          {sizes.map((s) => (
                            <span
                              key={s.size}
                              className="rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-400"
                            >
                              EU {size(s.size)} · {s.qty}
                            </span>
                          ))}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {can("activity") && (
          <Panel
            title={a.overview.activity}
            action={
              <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={href("/admin/activity/")} />}>
                {a.overview.viewAll}
                <ChevronRight data-icon="inline-end" className="rtl:rotate-180" />
              </Button>
            }
          >
            {recentActivity.length === 0 ? (
              <EmptyRows title={a.overview.noActivity} description="" />
            ) : (
              <ul className="divide-y">
                {recentActivity.map((e) => {
                  const link = activityHref(e);
                  return (
                    <li key={e.id} className="flex items-start gap-3 px-4 py-2.5 text-xs">
                      <StatusBadge tone={activityTone[e.action]} className="mt-0.5 shrink-0">
                        {a.activity.actions[e.action]}
                      </StatusBadge>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">
                          {link ? (
                            <Link href={href(link)} className="font-semibold hover:underline">
                              <bdi>{e.target}</bdi>
                            </Link>
                          ) : (
                            <bdi className="font-semibold">{e.target}</bdi>
                          )}
                          <span className="text-muted-foreground"> · {a.nav[e.module]}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          <bdi>{e.staffName}</bdi> · {formatDateTime(e.createdAt, locale)}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </>
  );
}
