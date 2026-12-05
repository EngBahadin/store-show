"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown, Plus, SearchX } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { useAdminI18n } from "@/lib/admin/i18n";
import { toLatinDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ComboOption = {
  /** Stored value (an id or slug). */
  value: string;
  /** Shown in the list and in the input once picked. */
  label: string;
  /** Second line in the list: a phone number, a product code… */
  description?: ReactNode;
  /** Extra text the search matches on (codes, phone numbers, cities). */
  keywords?: string;
  /** Leading visual: a thumbnail or an avatar. Also shown in the input. */
  icon?: ReactNode;
  disabled?: boolean;
};

const normalise = (text: string) =>
  toLatinDigits(text).toLocaleLowerCase().replace(/\s+/g, " ").trim();

function matches(option: ComboOption, query: string) {
  const needle = normalise(query);
  if (!needle) return true;
  const description = typeof option.description === "string" ? option.description : "";
  const haystack = normalise(`${option.label} ${description} ${option.keywords ?? ""}`);
  if (haystack.includes(needle)) return true;
  // "07501123344" should still find "0750 112 3344".
  return haystack.replace(/\s/g, "").includes(needle.replace(/\s/g, ""));
}

/**
 * A searchable single-choice input. Typing filters the options; when nothing
 * matches and `onCreate` is given, an "Add …" action offers to create the
 * missing record from what was typed.
 */
export function ComboboxField({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  emptyText,
  onCreate,
  createLabel,
  disabled,
  invalid,
  className,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string | null;
  onValueChange: (value: string | null) => void;
  options: ComboOption[];
  placeholder?: string;
  emptyText?: string;
  /** Called with the typed text when the user asks to create a new record. */
  onCreate?: (query: string) => void;
  /** Label of the create action, e.g. "Add customer". */
  createLabel?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const { a } = useAdminI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const trimmed = query.trim();
  const isSelectedLabel = selected !== null && normalise(selected.label) === normalise(trimmed);
  const exactMatch = options.some((o) => normalise(o.label) === normalise(trimmed));
  const showCreate = Boolean(onCreate) && (trimmed === "" || (!exactMatch && !isSelectedLabel));

  const create = () => {
    setOpen(false);
    onCreate?.(isSelectedLabel ? "" : trimmed);
  };

  return (
    <Combobox.Root
      items={options}
      value={selected}
      onValueChange={(next) => onValueChange(next?.value ?? null)}
      isItemEqualToValue={(item, current) => item.value === current.value}
      itemToStringLabel={(item) => item.label}
      itemToStringValue={(item) => item.value}
      filter={(item, q) => matches(item, q)}
      onInputValueChange={setQuery}
      open={open}
      onOpenChange={setOpen}
      autoHighlight
      disabled={disabled}
    >
      <Combobox.InputGroup
        className={cn(
          "group/combobox relative flex h-9 w-full min-w-0 items-center gap-1 rounded-lg border border-input bg-transparent ps-2.5 pe-1 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30 has-disabled:opacity-50",
          invalid && "border-destructive ring-3 ring-destructive/20",
          className,
        )}
      >
        {selected?.icon && <span className="flex shrink-0 items-center">{selected.icon}</span>}
        <Combobox.Input
          id={id}
          placeholder={placeholder ?? a.common.search}
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <Combobox.Trigger
          aria-label={a.combobox.open}
          className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronsUpDown className="size-4" />
        </Combobox.Trigger>
      </Combobox.InputGroup>

      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="isolate z-50 outline-none">
          <Combobox.Popup className="flex max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-56 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[transform,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {/* Stays mounted so screen readers hear "no matches"; it has no box of its own. */}
            <Combobox.Empty>
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                <SearchX className="size-4 shrink-0" />
                <span>{emptyText ?? a.combobox.noMatch}</span>
              </div>
            </Combobox.Empty>
            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 scroll-py-1 outline-none data-empty:p-0">
              {(item: ComboOption) => (
                <Combobox.Item
                  key={item.value}
                  value={item}
                  disabled={item.disabled}
                  className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {item.icon && <span className="flex shrink-0 items-center">{item.icon}</span>}
                  <span className="min-w-0 flex-1 text-start">
                    <span className="block truncate font-medium">{item.label}</span>
                    {item.description && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                  </span>
                  <Combobox.ItemIndicator className="flex shrink-0 items-center">
                    <Check className="size-4" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
            {showCreate && (
              <div className="border-t p-1">
                <button
                  type="button"
                  onClick={create}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm font-semibold text-primary transition-colors hover:bg-accent"
                >
                  <Plus className="size-4 shrink-0" />
                  <span className="truncate">
                    {createLabel ?? a.common.add}
                    {trimmed && !isSelectedLabel && (
                      <span className="font-normal text-muted-foreground"> “{trimmed}”</span>
                    )}
                  </span>
                </button>
              </div>
            )}
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
