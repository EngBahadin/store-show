import { toLatinDigits } from "@/lib/format";

/**
 * The contract between an admin table and whatever serves its rows.
 *
 * A table never filters, sorts or slices data itself (TanStack Table runs in
 * manual mode). It describes what it wants as a `TableQuery`, and a
 * `DataSource` answers with one page of rows plus the total match count —
 * exactly what a paginated REST endpoint returns.
 *
 * Today the site is a static export with no backend, so every page uses
 * `createLocalSource`, which answers from the localStorage-backed stores.
 * When a real API exists, swap it for `createHttpSource("/api/orders")` and
 * nothing in the table or the page has to change.
 */

export type SortState = { id: string; desc: boolean } | null;

export type TableQuery = {
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  sort: SortState;
  /** Free-text search. */
  search: string;
  /** Named filters, e.g. { status: "pending", brand: "nike" }. "all" or "" means unset. */
  filters: Record<string, string>;
};

export type PageResult<T> = {
  rows: T[];
  /** Rows matching the search and filters, across all pages. */
  total: number;
};

export type DataSource<T> = (query: TableQuery, signal: AbortSignal) => Promise<PageResult<T>>;

export const PAGE_SIZES = [10, 20, 50, 100] as const;

export const DEFAULT_QUERY: TableQuery = {
  page: 0,
  pageSize: 10,
  sort: null,
  search: "",
  filters: {},
};

const isSet = (value: string | undefined) => Boolean(value) && value !== "all";

/* -------------------------------------------------------- wire format */

/**
 * Serialises a query as URL search params. The same format is used for the
 * browser URL (so a view can be bookmarked) and for the request a real API
 * would receive: `?page=2&size=20&sort=total.desc&q=nike&status=pending`.
 */
export function queryToParams(query: TableQuery, prefix = "", defaults = DEFAULT_QUERY) {
  const params = new URLSearchParams();
  if (query.page !== defaults.page) params.set(`${prefix}page`, String(query.page + 1));
  if (query.pageSize !== defaults.pageSize) params.set(`${prefix}size`, String(query.pageSize));
  const sort = query.sort ? `${query.sort.id}.${query.sort.desc ? "desc" : "asc"}` : "";
  const defaultSort = defaults.sort ? `${defaults.sort.id}.${defaults.sort.desc ? "desc" : "asc"}` : "";
  if (sort !== defaultSort) params.set(`${prefix}sort`, sort || "none");
  if (query.search.trim()) params.set(`${prefix}q`, query.search);
  for (const [key, value] of Object.entries(query.filters)) {
    if (isSet(value) && value !== defaults.filters[key]) params.set(`${prefix}${key}`, value);
  }
  return params;
}

/** Inverse of `queryToParams`; anything missing or malformed falls back to `defaults`. */
export function paramsToQuery(
  params: URLSearchParams,
  prefix = "",
  defaults = DEFAULT_QUERY,
  filterKeys: readonly string[] = [],
): TableQuery {
  const int = (key: string) => {
    const n = parseInt(params.get(`${prefix}${key}`) ?? "", 10);
    return Number.isFinite(n) ? n : null;
  };

  const page = int("page");
  const size = int("size");
  const rawSort = params.get(`${prefix}sort`);
  let sort = defaults.sort;
  if (rawSort === "none") sort = null;
  else if (rawSort) {
    const dot = rawSort.lastIndexOf(".");
    const id = dot > 0 ? rawSort.slice(0, dot) : rawSort;
    sort = { id, desc: rawSort.slice(dot + 1) === "desc" };
  }

  const filters: Record<string, string> = { ...defaults.filters };
  for (const key of filterKeys) {
    const value = params.get(`${prefix}${key}`);
    if (value) filters[key] = value;
  }

  return {
    page: page && page > 0 ? page - 1 : defaults.page,
    pageSize: size && (PAGE_SIZES as readonly number[]).includes(size) ? size : defaults.pageSize,
    sort,
    search: params.get(`${prefix}q`) ?? defaults.search,
    filters,
  };
}

/* ------------------------------------------------------------ sources */

export type Comparable = string | number | null | undefined;

const normalise = (text: string) => toLatinDigits(text).toLowerCase();

export function compare(a: Comparable, b: Comparable) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/** Stable sort of in-memory rows by one key; equal keys keep their order. */
export function sortRows<T>(rows: readonly T[], sort: SortState, sorters: Record<string, (row: T) => Comparable>): T[] {
  const sortBy = sort && sorters[sort.id];
  if (!sort || !sortBy) return [...rows];
  const dir = sort.desc ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index, key: sortBy(row) }))
    .sort((x, y) => compare(x.key, y.key) * dir || x.index - y.index)
    .map((entry) => entry.row);
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

/**
 * A stand-in server: answers queries from an in-memory list with the same
 * semantics an API would apply (filter → search → sort → slice). The short
 * delay keeps the loading states honest while there is no network.
 */
export function createLocalSource<T>(
  items: readonly T[],
  options: {
    /** Text matched by the search box. */
    searchText?: (row: T) => string;
    /** One predicate per filter key; only called when that filter is set. */
    filters?: Record<string, (row: T, value: string) => boolean>;
    /** Sort key per column id. */
    sorters?: Record<string, (row: T) => Comparable>;
    latencyMs?: number;
  } = {},
): DataSource<T> {
  const { searchText, filters = {}, sorters = {}, latencyMs = 120 } = options;

  return async (query, signal) => {
    await wait(latencyMs, signal);

    let rows = items.filter((row) =>
      Object.entries(query.filters).every(
        ([key, value]) => !isSet(value) || !filters[key] || filters[key](row, value),
      ),
    );

    const needle = normalise(query.search.trim());
    if (needle && searchText) rows = rows.filter((row) => normalise(searchText(row)).includes(needle));

    rows = sortRows(rows, query.sort, sorters);

    const start = query.page * query.pageSize;
    return { rows: rows.slice(start, start + query.pageSize), total: rows.length };
  };
}

/**
 * The real-backend version: GET `${endpoint}?page=…&size=…&sort=…&q=…&<filter>=…`
 * expecting `{ rows, total }` back. Pages ask for 1-based `page` on the wire.
 */
export function createHttpSource<T>(endpoint: string, init?: RequestInit): DataSource<T> {
  return async (query, signal) => {
    const params = queryToParams(query, "", { ...DEFAULT_QUERY, pageSize: -1, page: -1, sort: null });
    const res = await fetch(`${endpoint}?${params}`, { ...init, signal });
    if (!res.ok) throw new Error(`${endpoint} responded ${res.status}`);
    return (await res.json()) as PageResult<T>;
  };
}
