"use client";

import { useMemo } from "react";

import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";

/**
 * A catalogue list (brands, categories…) made of built-in entries that ship
 * with the site plus entries the admin creates, all editable from the panel.
 *
 * Built-ins stay in code; what is stored is only the difference: renamed
 * fields (`edits`), hidden built-ins (`removed`) and new entries (`custom`).
 * So a deploy that adds a built-in still reaches visitors who customised the
 * list, and older payloads that only had `custom` keep working.
 */
type State<T extends { id: string }> = {
  custom: T[];
  edits: Record<string, Partial<Omit<T, "id">>>;
  removed: string[];
};

export function slugify(input: string, fallbackPrefix: string): string {
  const ascii = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii || `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function createEditableList<T extends { id: string }>({
  key,
  defaults,
  isItem,
}: {
  key: string;
  defaults: T[];
  /** Validates one stored custom entry. */
  isItem: (value: unknown) => value is T;
}) {
  const builtinIds = new Set(defaults.map((d) => d.id));
  const initial: State<T> = { custom: [], edits: {}, removed: [] };

  const store = createPersistedStore<State<T>>({
    key,
    version: 1,
    initial,
    parse: (payload) => {
      if (!Array.isArray(payload.custom)) return null;
      const edits =
        payload.edits && typeof payload.edits === "object" && !Array.isArray(payload.edits)
          ? (payload.edits as State<T>["edits"])
          : {};
      const removed = Array.isArray(payload.removed)
        ? payload.removed.filter((id): id is string => typeof id === "string")
        : [];
      return { custom: payload.custom.filter(isItem), edits, removed };
    },
  });

  const merge = (state: State<T>): T[] => [
    ...defaults
      .filter((d) => !state.removed.includes(d.id))
      .map((d) => ({ ...d, ...state.edits[d.id] })),
    ...state.custom.filter((c) => !builtinIds.has(c.id)),
  ];

  const getItems = () => merge(store.getSnapshot().value);

  /** `base`, or `base-2`, `base-3`… whichever is free. A hidden built-in's id
   *  counts as free, so re-adding "Nike" restores it and its products reconnect. */
  const uniqueId = (base: string) => {
    const taken = new Set(getItems().map((item) => item.id));
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    return id;
  };

  const add = (item: T) =>
    store.update((prev) => {
      if (!builtinIds.has(item.id)) return { ...prev, custom: [...prev.custom, item] };
      // Restoring a hidden built-in, with whatever fields were just entered.
      const { id, ...fields } = item;
      return {
        ...prev,
        removed: prev.removed.filter((r) => r !== id),
        edits: { ...prev.edits, [id]: fields as Partial<Omit<T, "id">> },
      };
    });

  const update = (id: string, changes: Partial<Omit<T, "id">>) =>
    store.update((prev) =>
      builtinIds.has(id)
        ? { ...prev, edits: { ...prev.edits, [id]: { ...prev.edits[id], ...changes } } }
        : { ...prev, custom: prev.custom.map((c) => (c.id === id ? { ...c, ...changes } : c)) },
    );

  const remove = (id: string) =>
    store.update((prev) => {
      if (!builtinIds.has(id)) return { ...prev, custom: prev.custom.filter((c) => c.id !== id) };
      const edits = { ...prev.edits };
      delete edits[id];
      return { ...prev, edits, removed: [...new Set([...prev.removed, id])] };
    });

  const reset = () => store.update(() => initial);

  function useList() {
    const { value, hydrated } = usePersistedStore(store);
    const items = useMemo(() => merge(value), [value]);
    return { items, hydrated };
  }

  return {
    useList,
    getItems,
    uniqueId,
    add,
    update,
    remove,
    reset,
    isBuiltin: (id: string) => builtinIds.has(id),
  };
}
