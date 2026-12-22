"use client";

import {
  createPersistedStore,
  usePersistedStore,
} from "@/lib/store/persisted";

/**
 * A localStorage-backed list of records with create / update / delete. Every
 * admin entity (orders, customers, staff…) is one of these. The store lives at
 * module scope and is read through useSyncExternalStore, so no provider is
 * needed and every page sees the same data.
 *
 * The returned hook also carries the mutators and a `getItems()` snapshot
 * reader as static members, for code that runs outside React (event
 * handlers in shared helpers, the activity logger).
 */
export function createCollection<T extends { id: string }>(
  key: string,
  seed: T[],
  options: {
    /** Keep at most this many records (newest first); older ones are dropped. */
    limit?: number;
    /** Brings a record saved by an older version of the site up to date. */
    migrate?: (item: T) => T;
  } = {},
) {
  const store = createPersistedStore<{ items: T[] }>({
    key,
    version: 1,
    initial: { items: seed },
    parse: (payload) =>
      Array.isArray(payload.items)
        ? {
            items: options.migrate
              ? (payload.items as T[]).map(options.migrate)
              : (payload.items as T[]),
          }
        : null,
  });

  const cap = (items: T[]) =>
    options.limit && items.length > options.limit
      ? items.slice(0, options.limit)
      : items;

  const create = (item: T) =>
    store.update((prev) => ({ items: cap([item, ...prev.items]) }));

  const update = (id: string, changes: Partial<T>) =>
    store.update((prev) => ({
      items: prev.items.map((item) =>
        item.id === id ? { ...item, ...changes } : item,
      ),
    }));

  const remove = (id: string) =>
    store.update((prev) => ({
      items: prev.items.filter((item) => item.id !== id),
    }));

  const removeMany = (ids: string[]) =>
    store.update((prev) => ({
      items: prev.items.filter((item) => !ids.includes(item.id)),
    }));

  /** Empties the collection. */
  const clear = () => store.update(() => ({ items: [] }));

  /** Puts the demo data back. */
  const reset = () => store.update(() => ({ items: seed }));

  /** The current records, read outside React. */
  const getItems = () => store.getSnapshot().value.items;

  function useCollection() {
    const { value, hydrated } = usePersistedStore(store);
    return {
      items: value.items,
      hydrated,
      create,
      update,
      remove,
      removeMany,
      clear,
      reset,
    };
  }

  return Object.assign(useCollection, {
    getItems,
    create,
    update,
    remove,
    removeMany,
    clear,
    reset,
  });
}
