"use client";

import { Check, Plus, X } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { colorName, customColor, isLightColor, PRESET_COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";

/** A round swatch of a color. Purely decorative: always show the name next to it. */
export function ColorDot({ color, className }: { color: Pick<ProductColor, "hex">; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-3 shrink-0 rounded-full border border-black/20 dark:border-white/30",
        className,
      )}
      style={{ backgroundColor: color.hex }}
    />
  );
}

/** Swatch and name, in the panel's language. */
export function ColorTag({ color, className }: { color: ProductColor; className?: string }) {
  const { locale } = useAdminI18n();
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <ColorDot color={color} />
      <span className="truncate">{colorName(color, locale)}</span>
    </span>
  );
}

/**
 * The colors a product is stocked in: tap a preset swatch to add or remove
 * it, or add a custom one by name. The order they are added is the order they
 * show everywhere else.
 */
export function ProductColorsField({
  value,
  onChange,
  locked,
}: {
  value: ProductColor[];
  onChange: (next: ProductColor[]) => void;
  /** Ids of colors that stay on: they can't be tapped off or removed here. */
  locked?: string[];
}) {
  const { a, locale } = useAdminI18n();
  const nameId = useId();
  const [adding, setAdding] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customHex, setCustomHex] = useState("#6b7280");

  const selected = new Set(value.map((c) => c.id));
  const isLocked = (color: ProductColor) => locked?.includes(color.id) ?? false;
  const toggle = (color: ProductColor) =>
    !isLocked(color) &&
    onChange(selected.has(color.id) ? value.filter((c) => c.id !== color.id) : [...value, color]);

  const addCustom = () => {
    const label = customName.trim();
    if (!label) return;
    const existing = value.find((c) => colorName(c, locale).toLowerCase() === label.toLowerCase());
    if (!existing) onChange([...value, customColor(label, customHex)]);
    setCustomName("");
    setAdding(false);
  };

  return (
    <div className="space-y-2.5">
      <div>
        <div className="text-sm font-medium">{a.colors.title}</div>
        <p className="text-xs text-muted-foreground">{a.colors.hint}</p>
      </div>

      <div role="group" aria-label={a.colors.add} className="flex flex-wrap gap-1.5">
        {PRESET_COLORS.map((color) => {
          const on = selected.has(color.id);
          const label = colorName(color, locale);
          return (
            <button
              key={color.id}
              type="button"
              onClick={() => toggle(color)}
              disabled={on && isLocked(color)}
              aria-pressed={on}
              aria-label={label}
              title={label}
              className={cn(
                "flex size-7 cursor-pointer items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 disabled:cursor-default disabled:hover:scale-100 dark:border-white/30",
                on && "ring-2 ring-primary ring-offset-2 ring-offset-background",
              )}
              style={{ backgroundColor: color.hex }}
            >
              {on && (
                <Check
                  className={cn("size-3.5", isLightColor(color.hex) ? "text-black" : "text-white")}
                  strokeWidth={3}
                />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          aria-expanded={adding}
          aria-label={a.colors.custom}
          title={a.colors.custom}
          className="flex size-7 cursor-pointer items-center justify-center rounded-full border border-dashed text-muted-foreground transition-colors hover:border-foreground/50 hover:text-foreground"
        >
          <Plus className="size-3.5" />
        </button>
      </div>

      {adding && (
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={customHex}
            onChange={(e) => setCustomHex(e.target.value)}
            aria-label={a.colors.color}
            className="h-8 w-9 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
          />
          <label htmlFor={nameId} className="sr-only">
            {a.colors.namePlaceholder}
          </label>
          <Input
            id={nameId}
            autoFocus
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
            placeholder={a.colors.namePlaceholder}
            className="h-8 text-xs"
          />
          <Button type="button" size="sm" variant="outline" onClick={addCustom} disabled={!customName.trim()} className="h-8">
            {a.common.add}
          </Button>
        </div>
      )}

      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((color) => (
            <li
              key={color.id}
              className="inline-flex h-7 items-center gap-1 rounded-full border bg-muted/40 ps-2 pe-1 text-xs font-medium"
            >
              <ColorTag color={color} />
              {!isLocked(color) && (
              <button
                type="button"
                onClick={() => toggle(color)}
                aria-label={`${a.colors.remove}: ${colorName(color, locale)}`}
                title={a.colors.remove}
                className="flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="size-3" />
              </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-muted-foreground">{a.colors.none}</p>
      )}
    </div>
  );
}
