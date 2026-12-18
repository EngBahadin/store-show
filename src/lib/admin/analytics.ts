import type { Product, ProductColor } from "@/data/products";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";

import {
  orderPairs,
  orderTotal,
  salePairs,
  saleTotal,
  type Channel,
  type Customer,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type ReturnKind,
  type ReturnReason,
  type ReturnRequest,
  type ReturnStatus,
  type Sale,
  type SaleStatus,
} from "./types";

/**
 * The numbers behind the Overview and Analytics pages, worked out from the
 * orders, register sales and returns kept in localStorage. Pure functions with
 * no React, so every figure on both pages comes from the same arithmetic.
 *
 * Time is bucketed in the browser's local time zone: these pages only render
 * after localStorage has been read, so there is no server render to disagree
 * with, and "Tuesday" or "14:00" should mean the shop's own clock.
 */

/* -------------------------------------------------------------- periods */

export type RangeId = "today" | "7d" | "30d" | "90d" | "12m";
export type Granularity = "hour" | "day" | "week" | "month";

/** A slice of time, start inclusive, end exclusive (ms since epoch). */
export type Bucket = { start: number; end: number };

export type Period = {
  range: RangeId;
  granularity: Granularity;
  /** The current period. It runs to the end of today (or this month), so a record saved a moment ago is always in it. */
  start: number;
  end: number;
  /** The same stretch one period earlier, cut at the same point as "now" so a half-finished period is compared fairly. */
  prevStart: number;
  prevEnd: number;
  buckets: Bucket[];
  /** Bucket i of the previous period lines up with bucket i of the current one. */
  prevBuckets: Bucket[];
  /** Index of the first bucket that hasn't begun yet (later hours of today); `buckets.length` when there is none. */
  firstFuture: number;
};

const HOUR = 60 * 60 * 1000;

function startOfDay(ms: number) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar arithmetic, so a day stays a day across a DST change. */
function addDays(ms: number, days: number) {
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function addMonths(ms: number, months: number) {
  const d = new Date(ms);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

function startOfMonth(ms: number) {
  const d = new Date(startOfDay(ms));
  d.setDate(1);
  return d.getTime();
}

export function buildPeriod(range: RangeId, now: number): Period {
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);

  let granularity: Granularity;
  let buckets: Bucket[];
  let shift: (ms: number) => number;

  switch (range) {
    case "today":
      granularity = "hour";
      buckets = Array.from({ length: 24 }, (_, h) => {
        const start = today + h * HOUR;
        return { start, end: start + HOUR };
      });
      shift = (ms) => addDays(ms, -1);
      break;
    case "7d":
    case "30d": {
      const days = range === "7d" ? 7 : 30;
      granularity = "day";
      buckets = Array.from({ length: days }, (_, i) => {
        const start = addDays(today, i - days + 1);
        return { start, end: addDays(start, 1) };
      });
      shift = (ms) => addDays(ms, -days);
      break;
    }
    case "90d": {
      granularity = "week";
      const first = addDays(today, -89);
      buckets = [];
      // Weeks counted back from today, so the latest one is whole and the
      // oldest one takes the remainder.
      for (let end = tomorrow; end > first; end = addDays(end, -7)) {
        buckets.unshift({ start: Math.max(first, addDays(end, -7)), end });
      }
      shift = (ms) => addDays(ms, -90);
      break;
    }
    case "12m": {
      granularity = "month";
      const thisMonth = startOfMonth(now);
      buckets = Array.from({ length: 12 }, (_, i) => {
        const start = addMonths(thisMonth, i - 11);
        return { start, end: addMonths(start, 1) };
      });
      shift = (ms) => addMonths(ms, -12);
      break;
    }
  }

  const start = buckets[0].start;
  const end = buckets[buckets.length - 1].end;
  const future = buckets.findIndex((b) => b.start > now);

  return {
    range,
    granularity,
    start,
    end,
    prevStart: shift(start),
    prevEnd: Math.min(shift(now), start),
    buckets,
    prevBuckets: buckets.map((b) => ({ start: shift(b.start), end: shift(b.end) })),
    firstFuture: future === -1 ? buckets.length : future,
  };
}

/** Index of the bucket holding `t`, or -1. Buckets are sorted and touching. */
export function bucketIndex(buckets: readonly Bucket[], t: number): number {
  let lo = 0;
  let hi = buckets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = buckets[mid];
    if (t < b.start) hi = mid - 1;
    else if (t >= b.end) lo = mid + 1;
    else return mid;
  }
  return -1;
}

/* --------------------------------------------------------- transactions */

/** Which records the figures are drawn from. */
export type SourceId = "all" | "orders" | "pos";

/** Where a sale came from: an order's channel, or the in-store register. */
export type SalesChannel = Channel | "pos";

export const SALES_CHANNELS: readonly SalesChannel[] = ["whatsapp", "instagram", "store", "website", "pos"];

export type TxnLine = {
  slug: string;
  name: string;
  size: number;
  /** The pair's color, for products stocked in colors. */
  color?: ProductColor;
  qty: number;
  /** qty × the unit price actually charged. */
  revenue: number;
  /** The discount (Admin → Discounts) that priced the line, if any. */
  discountId?: string;
  discountName?: string;
  /** What that discount took off the line (qty × the cut per pair). */
  savings: number;
};

/** An order or a register sale, in one shape. */
export type Txn = {
  id: string;
  kind: "order" | "sale";
  number: number;
  channel: SalesChannel;
  status: OrderStatus | SaleStatus;
  /** Counts toward revenue: an order that isn't cancelled, a sale that isn't voided. */
  live: boolean;
  at: number;
  total: number;
  /** Order discount; for a sale, its discount plus any price lowered below the catalogue's. */
  discount: number;
  /** Taken off by discounts set up under Admin → Discounts (not part of `discount`). */
  promo: number;
  pairs: number;
  customerId?: string;
  customerName?: string;
  /** Delivery city of an order. */
  city?: string;
  staffId?: string;
  staffName?: string;
  payment?: PaymentMethod;
  lines: TxnLine[];
};

export function toTransactions(
  orders: readonly Order[],
  sales: readonly Sale[],
  source: SourceId,
  customers: readonly Customer[] = [],
): Txn[] {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const out: Txn[] = [];

  if (source !== "pos") {
    for (const o of orders) {
      const at = Date.parse(o.createdAt);
      if (!Number.isFinite(at)) continue;
      const customer = byId.get(o.customerId);
      const lines: TxnLine[] = o.items.map((i) => ({
        slug: i.slug,
        name: i.name,
        size: i.size,
        color: i.color,
        qty: i.qty,
        revenue: i.qty * i.price,
        discountId: i.discountId,
        discountName: i.discountName,
        savings: i.discountId ? Math.max(0, (i.listPrice ?? i.price) - i.price) * i.qty : 0,
      }));
      out.push({
        id: o.id,
        kind: "order",
        number: o.number,
        channel: o.channel,
        status: o.status,
        live: o.status !== "cancelled",
        at,
        total: orderTotal(o),
        discount: o.discount,
        promo: lines.reduce((sum, l) => sum + l.savings, 0),
        pairs: orderPairs(o),
        customerId: o.customerId,
        customerName: customer?.name,
        city: o.location?.city || customer?.city || undefined,
        lines,
      });
    }
  }

  if (source !== "orders") {
    for (const s of sales) {
      const at = Date.parse(s.createdAt);
      if (!Number.isFinite(at)) continue;
      const markdown = s.items.reduce(
        (sum, i) => sum + Math.max(0, i.catalogPrice - i.unitPrice) * i.qty,
        0,
      );
      // A discount lowers the catalogue price itself; what it took off is kept as the list price.
      const lines: TxnLine[] = s.items.map((i) => ({
        slug: i.slug,
        name: i.name,
        size: i.size,
        color: i.color,
        qty: i.qty,
        revenue: i.qty * i.unitPrice,
        discountId: i.discountId,
        discountName: i.discountName,
        savings: i.discountId ? Math.max(0, (i.listPrice ?? i.catalogPrice) - i.catalogPrice) * i.qty : 0,
      }));
      out.push({
        id: s.id,
        kind: "sale",
        number: s.number,
        channel: "pos",
        status: s.status,
        live: s.status !== "voided",
        at,
        total: saleTotal(s),
        discount: s.discount + markdown,
        promo: lines.reduce((sum, l) => sum + l.savings, 0),
        pairs: salePairs(s),
        customerId: s.customerId || undefined,
        customerName: (s.customerId && byId.get(s.customerId)?.name) || s.customerName || undefined,
        staffId: s.staffId,
        staffName: s.staffName,
        payment: s.paymentMethod,
        lines,
      });
    }
  }

  return out.sort((x, y) => x.at - y.at);
}

export function within<T extends { at: number }>(list: readonly T[], from: number, to: number): T[] {
  return list.filter((x) => x.at >= from && x.at < to);
}

/* --------------------------------------------------------------- totals */

export type Totals = {
  revenue: number;
  /** Orders placed, cancelled ones included. */
  orders: number;
  /** Register sales rung up, voided ones included. */
  sales: number;
  /** Orders and sales that still stand: what revenue and the average are counted over. */
  live: number;
  /** Cancelled orders plus voided sales. */
  cancelled: number;
  pairs: number;
  /** Order discounts and register markdowns typed in by staff. */
  discounts: number;
  /** Taken off by discounts set up under Admin → Discounts. */
  promo: number;
  /** Pairs sold, and revenue taken, at a discount's price. */
  promoPairs: number;
  promoRevenue: number;
  /** Distinct known customers among the orders and sales that stand. */
  customers: number;
};

export function totalsOf(txns: readonly Txn[]): Totals {
  const customers = new Set<string>();
  const t: Totals = {
    revenue: 0,
    orders: 0,
    sales: 0,
    live: 0,
    cancelled: 0,
    pairs: 0,
    discounts: 0,
    promo: 0,
    promoPairs: 0,
    promoRevenue: 0,
    customers: 0,
  };
  for (const x of txns) {
    if (x.kind === "order") t.orders++;
    else t.sales++;
    if (!x.live) {
      t.cancelled++;
      continue;
    }
    t.live++;
    t.revenue += x.total;
    t.pairs += x.pairs;
    t.discounts += x.discount;
    t.promo += x.promo;
    for (const l of x.lines) {
      if (!l.discountId) continue;
      t.promoPairs += l.qty;
      t.promoRevenue += l.revenue;
    }
    if (x.customerId) customers.add(x.customerId);
  }
  t.customers = customers.size;
  return t;
}

/** Totals per bucket, oldest first. Records outside every bucket are ignored. */
export function totalsByBucket(txns: readonly Txn[], buckets: readonly Bucket[]): Totals[] {
  const groups: Txn[][] = buckets.map(() => []);
  for (const x of txns) {
    const i = bucketIndex(buckets, x.at);
    if (i !== -1) groups[i].push(x);
  }
  return groups.map(totalsOf);
}

/** Percent change, or null when there is nothing to compare with. */
export function pctChange(now: number, before: number): number | null {
  return before === 0 ? null : ((now - before) / before) * 100;
}

export const averageOrder = (t: Totals) => (t.live ? t.revenue / t.live : 0);
export const cancelRate = (t: Totals) => {
  const placed = t.orders + t.sales;
  return placed ? (t.cancelled / placed) * 100 : 0;
};

/* ----------------------------------------------------------- breakdowns */

export type Group<K extends string | number = string> = {
  key: K;
  /** Display name, where the key alone isn't one (product names, staff names). */
  name?: string;
  revenue: number;
  pairs: number;
  /** Orders and sales, not lines. */
  count: number;
  /** The color a group stands for (the color breakdown). */
  color?: ProductColor;
};

const live = (txns: readonly Txn[]) => txns.filter((x) => x.live);

function tally<K extends string | number>(
  txns: readonly Txn[],
  keyOf: (x: Txn) => K | undefined,
): Map<K, Group<K>> {
  const map = new Map<K, Group<K>>();
  for (const x of live(txns)) {
    const key = keyOf(x);
    if (key === undefined) continue;
    const g = map.get(key) ?? { key, revenue: 0, pairs: 0, count: 0 };
    g.revenue += x.total;
    g.pairs += x.pairs;
    g.count++;
    map.set(key, g);
  }
  return map;
}

/** Line-level tally: each pair is filed under its own product, size, brand… */
function tallyLines<K extends string | number>(
  txns: readonly Txn[],
  keyOf: (line: TxnLine) => K | undefined,
  nameOf?: (line: TxnLine) => string,
): Map<K, Group<K>> {
  const map = new Map<K, Group<K>>();
  for (const x of live(txns)) {
    const counted = new Set<K>();
    for (const line of x.lines) {
      const key = keyOf(line);
      if (key === undefined) continue;
      const g = map.get(key) ?? { key, name: nameOf?.(line), revenue: 0, pairs: 0, count: 0 };
      g.revenue += line.revenue;
      g.pairs += line.qty;
      if (!counted.has(key)) {
        g.count++;
        counted.add(key);
      }
      map.set(key, g);
    }
  }
  return map;
}

const byRevenue = <K extends string | number>(x: Group<K>, y: Group<K>) =>
  y.revenue - x.revenue || y.pairs - x.pairs;

/** Every channel the source can have, largest first; channels without sales stay listed at zero. */
export function byChannel(txns: readonly Txn[], source: SourceId): Group<SalesChannel>[] {
  const map = tally(txns, (x) => x.channel);
  return SALES_CHANNELS.filter((c) => (source === "orders" ? c !== "pos" : source === "pos" ? c === "pos" : true))
    .map((c) => map.get(c) ?? { key: c, revenue: 0, pairs: 0, count: 0 })
    .sort(byRevenue);
}

export const ORDER_STATUSES: readonly OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
export const SALE_STATUSES: readonly SaleStatus[] = ["completed", "voided"];

/** How many orders (or sales) sit in each status, in workflow order. Counts everything placed. */
export function byStatus<S extends OrderStatus | SaleStatus>(
  txns: readonly Txn[],
  kind: "order" | "sale",
  statuses: readonly S[],
): { key: S; count: number }[] {
  const counts = new Map<string, number>();
  for (const x of txns) if (x.kind === kind) counts.set(x.status, (counts.get(x.status) ?? 0) + 1);
  return statuses.map((s) => ({ key: s, count: counts.get(s) ?? 0 }));
}

export type DiscountGroup = Group & {
  /** What the discount took off, across its pairs. */
  savings: number;
};

/** Sales made at each discount's price, biggest revenue first. `count` is orders and sales. */
export function byDiscount(txns: readonly Txn[]): DiscountGroup[] {
  const map = new Map<string, DiscountGroup>();
  for (const x of live(txns)) {
    const counted = new Set<string>();
    for (const l of x.lines) {
      if (!l.discountId) continue;
      const g = map.get(l.discountId) ?? {
        key: l.discountId,
        name: l.discountName,
        revenue: 0,
        pairs: 0,
        count: 0,
        savings: 0,
      };
      g.revenue += l.revenue;
      g.pairs += l.qty;
      g.savings += l.savings;
      if (!counted.has(l.discountId)) {
        g.count++;
        counted.add(l.discountId);
      }
      map.set(l.discountId, g);
    }
  }
  return [...map.values()].sort(byRevenue);
}

/** Best sellers by pairs, revenue breaking ties. */
export function topProducts(txns: readonly Txn[], limit = 8): Group[] {
  return [...tallyLines(txns, (l) => l.slug, (l) => l.name).values()]
    .sort((x, y) => y.pairs - x.pairs || y.revenue - x.revenue)
    .slice(0, limit);
}

export type Dimension = "brand" | "category" | "gender" | "color";

/** Records whose product, city… is no longer known are filed under this key. */
export const UNKNOWN = "__unknown";
/** The row a long tail is folded into. */
export const OTHER = "__other";

export function byDimension(txns: readonly Txn[], products: readonly Product[], dimension: Dimension): Group[] {
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  if (dimension === "color") {
    // A pair's own color, or the one color its product comes in.
    const colorOf = (l: TxnLine): ProductColor | undefined => {
      if (l.color) return l.color;
      const own = bySlug.get(l.slug)?.colors ?? [];
      return own.length === 1 ? own[0] : undefined;
    };
    const groups = tallyLines(txns, (l) => colorOf(l)?.id ?? UNKNOWN);
    for (const x of live(txns))
      for (const l of x.lines) {
        const c = colorOf(l);
        const g = c && groups.get(c.id);
        if (g && !g.color) g.color = c;
      }
    return [...groups.values()].sort(byRevenue);
  }
  return [...tallyLines(txns, (l) => {
    const p = bySlug.get(l.slug);
    return p ? String(p[dimension]) : UNKNOWN;
  }).values()].sort(byRevenue);
}

/** Pairs per EU size, smallest size first. */
export function bySize(txns: readonly Txn[]): Group<number>[] {
  return [...tallyLines(txns, (l) => l.size).values()].sort((x, y) => x.key - y.key);
}

/** Orders and sales per weekday, indexed like Date#getDay (0 = Sunday). */
export function byWeekday(txns: readonly Txn[]): Group<number>[] {
  const map = tally(txns, (x) => new Date(x.at).getDay());
  return Array.from({ length: 7 }, (_, d) => map.get(d) ?? { key: d, revenue: 0, pairs: 0, count: 0 });
}

/** Orders and sales per hour of the day, 0–23. */
export function byHour(txns: readonly Txn[]): Group<number>[] {
  const map = tally(txns, (x) => new Date(x.at).getHours());
  return Array.from({ length: 24 }, (_, h) => map.get(h) ?? { key: h, revenue: 0, pairs: 0, count: 0 });
}

export const PAYMENT_METHODS: readonly PaymentMethod[] = ["cash", "bank", "card", "transfer"];

/** Register sales per payment method, largest first. */
export function byPayment(txns: readonly Txn[]): Group<PaymentMethod>[] {
  const map = tally(txns, (x) => x.payment);
  return PAYMENT_METHODS.map((m) => map.get(m) ?? { key: m, revenue: 0, pairs: 0, count: 0 })
    .filter((g) => g.key === "cash" || g.key === "bank" || g.count > 0)
    .sort(byRevenue);
}

/** Register sales per member of staff, largest first. */
export function byStaff(txns: readonly Txn[]): Group[] {
  const map = new Map<string, Group>();
  for (const x of live(txns)) {
    if (x.kind !== "sale" || !x.staffId) continue;
    const g = map.get(x.staffId) ?? { key: x.staffId, name: x.staffName, revenue: 0, pairs: 0, count: 0 };
    g.revenue += x.total;
    g.pairs += x.pairs;
    g.count++;
    map.set(x.staffId, g);
  }
  return [...map.values()].sort(byRevenue);
}

/** Orders per delivery city; past `limit` cities the rest fold into one "other" row. */
export function byCity(txns: readonly Txn[], limit = 6): Group[] {
  const sorted = [...tally(txns, (x) => (x.kind === "order" ? (x.city ?? UNKNOWN) : undefined)).values()].sort(
    (x, y) => y.count - x.count || y.revenue - x.revenue,
  );
  if (sorted.length <= limit) return sorted;
  const rest = sorted.slice(limit - 1).reduce<Group>(
    (sum, g) => ({ ...sum, revenue: sum.revenue + g.revenue, pairs: sum.pairs + g.pairs, count: sum.count + g.count }),
    { key: OTHER, revenue: 0, pairs: 0, count: 0 },
  );
  return [...sorted.slice(0, limit - 1), rest];
}

export type CustomerRow = {
  id: string;
  name: string;
  count: number;
  spent: number;
  last: number;
};

/** Customers who spent the most, from the orders and sales that stand. */
export function topCustomers(txns: readonly Txn[], limit = 6): CustomerRow[] {
  const map = new Map<string, CustomerRow>();
  for (const x of live(txns)) {
    if (!x.customerId) continue;
    const row = map.get(x.customerId) ?? { id: x.customerId, name: x.customerName ?? "", count: 0, spent: 0, last: 0 };
    row.count++;
    row.spent += x.total;
    row.last = Math.max(row.last, x.at);
    if (!row.name && x.customerName) row.name = x.customerName;
    map.set(x.customerId, row);
  }
  return [...map.values()].sort((x, y) => y.spent - x.spent || y.count - x.count).slice(0, limit);
}

/* -------------------------------------------------------------- returns */

export const RETURN_REASONS: readonly ReturnReason[] = ["size", "defect", "changed-mind", "wrong-item", "other"];

export type ReturnsSummary = {
  total: number;
  byType: Record<ReturnKind, number>;
  byStatus: Record<ReturnStatus, number>;
  /** Largest first. */
  byReason: { key: ReturnReason; count: number }[];
  /** Money paid back on returns that were approved or completed. */
  refunds: number;
};

export function returnsWithin(list: readonly ReturnRequest[], from: number, to: number): ReturnRequest[] {
  return list.filter((r) => {
    const at = Date.parse(r.createdAt);
    return at >= from && at < to;
  });
}

export function summarizeReturns(list: readonly ReturnRequest[]): ReturnsSummary {
  const byType: Record<ReturnKind, number> = { return: 0, exchange: 0 };
  const byStatus: Record<ReturnStatus, number> = { requested: 0, approved: 0, completed: 0, rejected: 0 };
  const reasons = new Map<ReturnReason, number>();
  let refunds = 0;
  for (const r of list) {
    byType[r.type]++;
    byStatus[r.status]++;
    reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
    if (r.status === "approved" || r.status === "completed") refunds += r.refund;
  }
  return {
    total: list.length,
    byType,
    byStatus,
    byReason: RETURN_REASONS.map((key) => ({ key, count: reasons.get(key) ?? 0 })).sort((x, y) => y.count - x.count),
    refunds,
  };
}

/* ----------------------------------------------------------- formatting */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

function shortDate(d: Date, locale: Locale) {
  return locale === "en" ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : `${d.getDate()}/${d.getMonth() + 1}`;
}

function longDate(d: Date, locale: Locale) {
  return locale === "en"
    ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
    : `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** "Dec" / "Dec 2026" in English; "12/2026" otherwise, where a bare "12" would read as a day. */
function monthName(d: Date, locale: Locale, withYear: boolean) {
  if (locale === "en") return withYear ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : MONTHS[d.getMonth()];
  return `${d.getMonth() + 1}/${d.getFullYear()}`;
}

/**
 * A bucket's name: short for axis ticks ("2 Dec", "14:00", "Dec"), full for
 * tooltips and tables ("2 Dec 2026", "2 – 8 Dec 2026").
 */
export function bucketLabel(b: Bucket, granularity: Granularity, locale: Locale, style: "tick" | "full"): string {
  const start = new Date(b.start);
  switch (granularity) {
    case "hour":
      return `${pad(start.getHours())}:00`;
    case "day":
      return style === "tick" ? shortDate(start, locale) : longDate(start, locale);
    case "week": {
      if (style === "tick") return shortDate(start, locale);
      const last = new Date(b.end - 1);
      return `${shortDate(start, locale)} – ${longDate(last, locale)}`;
    }
    case "month":
      return monthName(start, locale, style === "full");
  }
}

/** The days a stretch of time covers, end exclusive: "13 Nov – 12 Dec 2026", or one date for a single day. */
export function spanLabel(from: number, to: number, locale: Locale): string {
  const first = new Date(from);
  const last = new Date(to - 1);
  if (startOfDay(from) === startOfDay(to - 1)) return longDate(first, locale);
  const head = first.getFullYear() === last.getFullYear() ? shortDate(first, locale) : longDate(first, locale);
  return `${head} – ${longDate(last, locale)}`;
}

/** A rate with one decimal: 4.25 -> "4.3%". */
export function formatRate(value: number): string {
  return `${Math.round(value * 10) / 10}%`;
}

/** Local date and time of a timestamp: "5 Dec 2026 · 14:05". */
export function formatStamp(ms: number, locale: Locale) {
  const d = new Date(ms);
  return `${longDate(d, locale)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Axis-tick numbers: 950 -> "950", 12,500 -> "12.5K", 1,250,000 -> "1.3M". */
export function compactNumber(value: number): string {
  const abs = Math.abs(value);
  const one = (n: number) => String(Math.round(n * 10) / 10);
  if (abs >= 1_000_000) return `${one(value / 1_000_000)}M`;
  if (abs >= 10_000) return `${one(value / 1_000)}K`;
  return formatNumber(value);
}
