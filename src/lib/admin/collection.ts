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
 */
export function createCollection<T extends { id: string }>(
  key: string,
  seed: T[],
) {
  const store = createPersistedStore<{ items: T[] }>({
    key,
    version: 1,
    initial: { items: seed },
    parse: (payload) =>
      Array.isArray(payload.items) ? { items: payload.items as T[] } : null,
  });

  const create = (item: T) =>
    store.update((prev) => ({ items: [item, ...prev.items] }));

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

  /** Puts the demo data back. */
  const reset = () => store.update(() => ({ items: seed }));

  function useCollection() {
    const { value, hydrated } = usePersistedStore(store);
    return {
      items: value.items,
      hydrated,
      create,
      update,
      remove,
      removeMany,
      reset,
    };
  }

  return useCollection;
}
