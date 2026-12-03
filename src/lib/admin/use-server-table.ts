"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  DEFAULT_QUERY,
  paramsToQuery,
  queryToParams,
  type DataSource,
  type PageResult,
  type TableQuery,
} from "./table-query";

export type ServerTable<T> = {
  query: TableQuery;
  /** Merge a change into the query. Anything but a page change goes back to page 1. */
  setQuery: (patch: Partial<TableQuery>) => void;
  setSearch: (search: string) => void;
  setFilter: (key: string, value: string) => void;
  /** The latest page the source returned (the previous one stays while the next loads). */
  rows: T[];
  total: number;
  pageCount: number;
  /** True until the first response arrives. */
  initialLoading: boolean;
  /** True while a newer request is in flight. */
  loading: boolean;
  error: Error | null;
  /** Fetch the current page again (e.g. after an error). */
  refresh: () => void;
};

/**
 * Drives one server-side table: the query lives in the URL (so the view
 * survives reloads, back/forward and shared links), and every change sends
 * the query to `source`. Out-of-order responses are discarded.
 *
 * `source` should be memoised on the data it reads; when it changes (e.g. a
 * row was edited) the current page is fetched again.
 */
export function useServerTable<T>({
  source,
  prefix = "",
  defaults: defaultsPatch,
  filterKeys = [],
}: {
  source: DataSource<T>;
  /** Distinguishes two tables on one page in the URL, e.g. "log." */
  prefix?: string;
  defaults?: Partial<TableQuery>;
  filterKeys?: readonly string[];
}): ServerTable<T> {
  const searchParams = useSearchParams();

  const defaultsKey = JSON.stringify(defaultsPatch ?? {});
  const defaults = useMemo<TableQuery>(
    () => ({ ...DEFAULT_QUERY, ...(JSON.parse(defaultsKey) as Partial<TableQuery>) }),
    [defaultsKey],
  );
  const filterKeysKey = filterKeys.join(",");

  const query = useMemo(
    () => paramsToQuery(new URLSearchParams(searchParams.toString()), prefix, defaults, filterKeysKey ? filterKeysKey.split(",") : []),
    [searchParams, prefix, defaults, filterKeysKey],
  );
  const queryKey = JSON.stringify(query);

  const setQuery = useCallback(
    (patch: Partial<TableQuery>) => {
      const next: TableQuery = {
        ...query,
        ...patch,
        page: "page" in patch ? patch.page! : 0,
        filters: { ...query.filters, ...patch.filters },
      };
      // Keep other params (e.g. a second table on the page), replace ours.
      const params = new URLSearchParams(window.location.search);
      for (const key of [...params.keys()]) {
        if (prefix ? key.startsWith(prefix) : !key.includes(".")) params.delete(key);
      }
      queryToParams(next, prefix, defaults).forEach((value, key) => params.set(key, value));
      const search = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
    },
    [query, prefix, defaults],
  );

  const [state, setState] = useState<{
    key: string | null;
    source: DataSource<T> | null;
    result: PageResult<T> | null;
    error: Error | null;
  }>({ key: null, source: null, result: null, error: null });

  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const request = JSON.parse(queryKey) as TableQuery;
    source(request, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setState({ key: queryKey, source, result, error: null });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          key: queryKey,
          source,
          error: error instanceof Error ? error : new Error(String(error)),
        }));
      },
    );
    return () => controller.abort();
  }, [source, queryKey, nonce]);

  const result = state.result;
  const total = result?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize));

  // A delete or a narrower filter can leave us past the last page: step back.
  const settled = state.key === queryKey && state.source === source;
  useEffect(() => {
    if (settled && result && result.rows.length === 0 && query.page > 0 && total > 0) {
      setQuery({ page: pageCount - 1 });
    }
  }, [settled, result, query.page, total, pageCount, setQuery]);

  return {
    query,
    setQuery,
    setSearch: useCallback((search: string) => setQuery({ search }), [setQuery]),
    setFilter: useCallback((key: string, value: string) => setQuery({ filters: { [key]: value } }), [setQuery]),
    rows: result?.rows ?? emptyRows,
    total,
    pageCount,
    initialLoading: result === null && state.error === null,
    loading: !settled,
    error: settled ? state.error : null,
    refresh: useCallback(() => setNonce((n) => n + 1), []),
  };
}

const emptyRows: never[] = [];
