"use client";

import { useMemo, useState } from "react";

import {
  EmptyRows,
  FilterChips,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumber } from "@/lib/format";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { useOrders, useReturns, useSession } from "@/lib/admin/stores";
import { orderPairs, orderTotal, type Channel, type Order, type OrderStatus } from "@/lib/admin/types";
import { useMountTime } from "@/lib/store/persisted";

type Range = "7" | "30" | "90";
const DAY = 24 * 60 * 60 * 1000;
/** Server-side stand-in for "now"; the browser swaps in the real clock after hydration. */
const BUILD_NOW = Date.UTC(2026, 11, 3);

const statuses: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
const channels: Channel[] = ["whatsapp", "instagram", "store", "website"];

const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const pctChange = (now: number, before: number) => (before === 0 ? null : ((now - before) / before) * 100);

export default function AnalyticsPage() {
  const { a, locale, price } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const { items: returns } = useReturns();
  const now = useMountTime(BUILD_NOW);
  const [range, setRange] = useState<Range>("30");

  const data = useMemo(() => {
    const days = Number(range);
    const end = now;
    const start = end - days * DAY;
    const prevStart = start - days * DAY;
    const t = (o: { createdAt: string }) => new Date(o.createdAt).getTime();

    const inRange = orders.items.filter((o) => t(o) > start && t(o) <= end);
    const inPrev = orders.items.filter((o) => t(o) > prevStart && t(o) <= start);
    const live = (list: Order[]) => list.filter((o) => o.status !== "cancelled");
    const revenue = (list: Order[]) => live(list).reduce((s, o) => s + orderTotal(o), 0);
    const pairs = (list: Order[]) => live(list).reduce((s, o) => s + orderPairs(o), 0);

    const rev = revenue(inRange);
    const prevRev = revenue(inPrev);
    const liveCount = live(inRange).length;
    const prevLiveCount = live(inPrev).length;
    const returnsInRange = returns.filter((r) => t(r) > start && t(r) <= end).length;

    // One bucket per calendar day, oldest first, including empty days.
    const buckets = Array.from({ length: days }, (_, i) => {
      const ms = end - (days - 1 - i) * DAY;
      return { key: dayKey(ms), iso: new Date(ms).toISOString(), revenue: 0, orders: 0 };
    });
    const byKey = new Map(buckets.map((b) => [b.key, b]));
    for (const o of live(inRange)) {
      const b = byKey.get(dayKey(t(o)));
      if (b) {
        b.revenue += orderTotal(o);
        b.orders++;
      }
    }

    const top = new Map<string, { name: string; pairs: number; revenue: number }>();
    for (const o of live(inRange))
      for (const item of o.items) {
        const row = top.get(item.slug) ?? { name: item.name, pairs: 0, revenue: 0 };
        row.pairs += item.qty;
        row.revenue += item.qty * item.price;
        top.set(item.slug, row);
      }

    return {
      revenue: rev,
      revenueTrend: pctChange(rev, prevRev),
      orders: inRange.length,
      ordersTrend: pctChange(inRange.length, inPrev.length),
      aov: liveCount ? rev / liveCount : 0,
      aovTrend: pctChange(liveCount ? rev / liveCount : 0, prevLiveCount ? prevRev / prevLiveCount : 0),
      pairs: pairs(inRange),
      pairsTrend: pctChange(pairs(inRange), pairs(inPrev)),
      returnRate: liveCount ? (returnsInRange / liveCount) * 100 : 0,
      buckets,
      byStatus: statuses.map((s) => ({ id: s, value: inRange.filter((o) => o.status === s).length })),
      byChannel: channels.map((c) => ({ id: c, value: revenue(inRange.filter((o) => o.channel === c)) })),
      top: [...top.values()].sort((x, y) => y.pairs - x.pairs || y.revenue - x.revenue).slice(0, 5),
    };
  }, [orders.items, returns, now, range]);

  if (!can("analytics")) return <NoAccess />;
  if (!orders.hydrated) return <LoadingRows />;

  return (
    <>
      <PageHeader
        title={a.nav.analytics}
        subtitle={a.analytics.subtitle}
        actions={
          <FilterChips
            value={range}
            onChange={setRange}
            options={(["7", "30", "90"] as const).map((r) => ({ id: r, label: `${r} ${a.analytics.days}` }))}
          />
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatCard label={a.analytics.revenue} value={price(data.revenue)} trend={data.revenueTrend} hint={a.analytics.vsPrev} />
        <StatCard label={a.analytics.orders} value={formatNumber(data.orders)} trend={data.ordersTrend} />
        <StatCard label={a.analytics.aov} value={price(data.aov)} trend={data.aovTrend} />
        <StatCard label={a.analytics.pairsSold} value={formatNumber(data.pairs)} trend={data.pairsTrend} />
        <StatCard label={a.analytics.returnRate} value={`${Math.round(data.returnRate)}%`} />
      </div>

      <RevenueChart buckets={data.buckets} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={a.analytics.ordersByStatus}>
          <HBars
            rows={data.byStatus.map((r) => ({ label: a.orders.statuses[r.id], value: r.value, display: formatNumber(r.value) }))}
          />
        </Panel>
        <Panel title={a.analytics.byChannel}>
          <HBars
            rows={data.byChannel.map((r) => ({ label: a.orders.channels[r.id], value: r.value, display: price(r.value) }))}
          />
        </Panel>
        <Panel title={a.analytics.topProducts}>
          <HBars
            rows={data.top.map((r) => ({
              label: r.name,
              value: r.pairs,
              display: `${r.pairs} ${a.analytics.units}`,
            }))}
          />
        </Panel>
      </div>

      <p className="text-[11px] text-muted-foreground">
        {a.analytics.excluded} · {formatDate(new Date(now).toISOString(), locale)}
      </p>
    </>
  );
}

/** Daily revenue as thin single-hue columns, with a hover/focus tooltip and a table fallback. */
function RevenueChart({
  buckets,
}: {
  buckets: { key: string; iso: string; revenue: number; orders: number }[];
}) {
  const { a, locale, price } = useAdminI18n();
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  const max = Math.max(1, ...buckets.map((b) => b.revenue));
  const hasData = buckets.some((b) => b.revenue > 0);
  const hovered = active != null ? buckets[active] : null;
  const ticks = [1, 0.5];

  return (
    <Panel
      title={a.analytics.revenueByDay}
      action={
        <Button size="sm" variant="ghost" onClick={() => setAsTable((v) => !v)}>
          {asTable ? a.analytics.showChart : a.analytics.showTable}
        </Button>
      }
    >
      {!hasData ? (
        <EmptyRows title={a.analytics.noData} description="" />
      ) : asTable ? (
        <div className="max-h-80 overflow-y-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-card">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="px-4 text-xs font-semibold text-muted-foreground">{a.analytics.day}</TableHead>
                <TableHead scope="col" className="px-4 text-end text-xs font-semibold text-muted-foreground">{a.analytics.orders}</TableHead>
                <TableHead scope="col" className="px-4 text-end text-xs font-semibold text-muted-foreground">{a.analytics.revenue}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...buckets].reverse().map((b) => (
                <TableRow key={b.key}>
                  <TableCell className="px-4">{formatDate(b.iso, locale)}</TableCell>
                  <TableCell className="px-4 text-end tabular-nums">{b.orders}</TableCell>
                  <TableCell className="px-4 text-end tabular-nums font-semibold">{price(b.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="p-4">
          <div className="relative h-56">
            {/* Recessive gridlines with their values */}
            {ticks.map((tick) => (
              <div
                key={tick}
                className="absolute inset-x-0 border-t border-dashed border-border"
                style={{ top: `${(1 - tick) * 100}%` }}
              >
                <span className="absolute -top-2 end-0 bg-card ps-1 text-[9px] text-muted-foreground tabular-nums">
                  {price(Math.round(max * tick))}
                </span>
              </div>
            ))}
            <div className="absolute inset-x-0 bottom-0 border-t border-border" />

            <div
              className="absolute inset-0 flex items-end gap-[2px]"
              onMouseLeave={() => setActive(null)}
            >
              {buckets.map((b, i) => (
                <div
                  key={b.key}
                  tabIndex={0}
                  role="img"
                  aria-label={`${formatDate(b.iso, locale)}: ${price(b.revenue)}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="group relative flex-1 h-full flex items-end focus:outline-none cursor-default"
                >
                  <div
                    className={`w-full rounded-t-[4px] transition-colors ${
                      active === i ? "bg-foreground" : "bg-foreground/70 dark:bg-foreground/60"
                    } group-focus-visible:ring-2 group-focus-visible:ring-ring`}
                    style={{ height: b.revenue > 0 ? `max(2px, ${(b.revenue / max) * 100}%)` : 0 }}
                  />
                </div>
              ))}
            </div>

            {hovered && active != null && (
              <div
                className="pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-lg border border-border bg-popover px-2.5 py-1.5 text-[11px] shadow-md whitespace-nowrap"
                style={{
                  insetInlineStart: `${((active + 0.5) / buckets.length) * 100}%`,
                  transform: `translate(${locale === "en" ? "-50%" : "50%"}, -100%)`,
                }}
              >
                <div className="text-muted-foreground">{formatDate(hovered.iso, locale)}</div>
                <div className="font-bold tabular-nums">{price(hovered.revenue)}</div>
                <div className="text-muted-foreground tabular-nums">
                  {hovered.orders} {a.analytics.orders}
                </div>
              </div>
            )}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted-foreground tabular-nums">
            <span>{formatDate(buckets[0].iso, locale)}</span>
            <span>{formatDate(buckets[buckets.length - 1].iso, locale)}</span>
          </div>
        </div>
      )}
    </Panel>
  );
}

/** Ranked horizontal bars: label above, one hue, value as text. */
function HBars({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const { a } = useAdminI18n();
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.every((r) => r.value === 0))
    return <EmptyRows title={a.analytics.noData} description="" />;

  return (
    <ul className="p-4 space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="space-y-1" title={`${r.label}: ${r.display}`}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate text-foreground">{r.label}</span>
            <span className="shrink-0 font-bold tabular-nums">{r.display}</span>
          </div>
          <Progress
            value={(r.value / max) * 100}
            aria-label={`${r.label}: ${r.display}`}
            className="*:data-[slot=progress-track]:h-2 **:data-[slot=progress-indicator]:rounded-full **:data-[slot=progress-indicator]:bg-foreground/70 dark:**:data-[slot=progress-indicator]:bg-foreground/60"
          />
        </li>
      ))}
    </ul>
  );
}
