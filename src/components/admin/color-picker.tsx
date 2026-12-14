"use client";

import { Check, Plus, X } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { colorName, colorSwatch, customColor, isLightSwatch, PRESET_COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";

/** A round swatch of a color. Purely decorative: always show the name next to it. */
export function ColorDot({
  color,
  className,
}: {
  color: Pick<ProductColor, "hex" | "hex2">;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-3 shrink-0 rounded-full border border-black/20 dark:border-white/30",
        className,
      )}
      style={{ background: colorSwatch(color) }}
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

const NO_COLOR = "__none";

/**
 * The one color a product comes in, picked from a dropdown of the preset
 * colors and any custom ones. The + button next to it names a new custom
 * color. Each color of a shoe is added as its own product.
 */
export function ProductColorSelect({
  id,
  value,
  onChange,
  taken = [],
  allowNone = true,
}: {
  id?: string;
  value: ProductColor | null;
  onChange: (next: ProductColor | null) => void;
  /** Ids of colors other products with this name already come in. */
  taken?: string[];
  /** Offer "No color" (off when the color is one of several on the product). */
  allowNone?: boolean;
}) {
  const { a, locale } = useAdminI18n();
  const [adding, setAdding] = useState(false);
  // Custom colors made here stay in the list even after picking another one.
  const [customs, setCustoms] = useState<ProductColor[]>(() =>
    value && !PRESET_COLORS.some((c) => c.id === value.id) ? [value] : [],
  );

  const options = [...PRESET_COLORS, ...customs];
  const items = [
    ...(allowNone ? [{ value: NO_COLOR, label: a.colors.noColor }] : []),
    ...options.map((c) => ({ value: c.id, label: colorName(c, locale) })),
  ];

  const pick = (next: string | null) =>
    onChange(next === NO_COLOR || !next ? null : (options.find((c) => c.id === next) ?? null));

  const addCustom = (color: ProductColor) => {
    if (!options.some((c) => c.id === color.id)) setCustoms((prev) => [...prev, color]);
    onChange(color);
  };

  return (
    <div className="space-y-2">
      <div>
        <label htmlFor={id} className="text-sm font-medium">
          {a.colors.color}
        </label>
        <p className="text-xs text-muted-foreground">{a.colors.singleHint}</p>
      </div>

      <div className="flex items-center gap-2">
        <Select items={items} value={value?.id ?? NO_COLOR} onValueChange={pick}>
          <SelectTrigger id={id} className="h-9 min-w-0 flex-1">
            <SelectValue>
              {() =>
                value ? (
                  <ColorTag color={value} />
                ) : (
                  <span className="text-muted-foreground">{a.colors.noColor}</span>
                )
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {allowNone && (
              <>
                <SelectItem value={NO_COLOR}>
                  <span className="text-muted-foreground">{a.colors.noColor}</span>
                </SelectItem>
                <SelectSeparator />
              </>
            )}
            {options.map((color) => (
              <SelectItem key={color.id} value={color.id}>
                <ColorTag color={color} />
                {taken.includes(color.id) && (
                  <span className="text-[10px] text-muted-foreground">· {a.colors.alreadyAdded}</span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="icon-lg"
          onClick={() => setAdding(true)}
          aria-label={a.colors.custom}
          title={a.colors.custom}
          className="shrink-0"
        >
          <Plus />
        </Button>
      </div>

      {adding && (
        <CustomColorDialog existing={options} onClose={() => setAdding(false)} onAdd={addCustom} />
      )}
    </div>
  );
}

/** Names a new color and picks its swatch. A name that matches an existing color reuses it. */
function CustomColorDialog({
  existing,
  onClose,
  onAdd,
}: {
  existing: ProductColor[];
  onClose: () => void;
  onAdd: (color: ProductColor) => void;
}) {
  const { a } = useAdminI18n();
  const nameId = useId();
  const hexId = useId();
  const gradientId = useId();
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#6b7280");
  const [gradient, setGradient] = useState(false);
  const [hex2, setHex2] = useState("#f97316");

  const add = () => {
    const label = name.trim().toLowerCase();
    if (!label) return;
    const match = existing.find((c) =>
      [c.name.en, c.name.ku, c.name.ar].some((n) => n.trim().toLowerCase() === label),
    );
    onAdd(match ?? customColor(name, hex, gradient ? hex2 : undefined));
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] gap-0 overflow-hidden p-0 sm:max-w-sm">
        <DialogHeader className="border-b p-4 pe-12">
          <DialogTitle className="text-base font-semibold">{a.colors.customTitle}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label htmlFor={nameId} className="text-sm font-medium">
              {a.colors.namePlaceholder}
              <span className="text-destructive">*</span>
            </label>
            <Input
              id={nameId}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // The dialog sits inside the product form: Enter adds the color, it doesn't submit.
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  add();
                }
              }}
              placeholder="e.g. Sand, Mint, Burgundy…"
              className="h-9"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={hexId} className="text-sm font-medium">
              {a.colors.color}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={hexId}
                type="color"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
              />
              {gradient && (
                <input
                  type="color"
                  value={hex2}
                  onChange={(e) => setHex2(e.target.value)}
                  aria-label={a.colors.secondColor}
                  title={a.colors.secondColor}
                  className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
                />
              )}
              <span className="inline-flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border bg-muted/30 px-3 text-sm">
                <ColorDot color={{ hex, hex2: gradient ? hex2 : undefined }} className="size-4" />
                <span className="truncate">{name.trim() || a.colors.namePlaceholder}</span>
                <span className="ms-auto font-mono text-xs uppercase text-muted-foreground" dir="ltr">
                  {gradient ? `${hex} → ${hex2}` : hex}
                </span>
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={gradientId} className="text-sm font-medium">
              {a.colors.gradient}
            </label>
            <Switch id={gradientId} checked={gradient} onCheckedChange={setGradient} />
          </div>
        </div>
        <DialogFooter className="mx-0 mb-0 rounded-none">
          <Button type="button" variant="outline" onClick={onClose}>
            {a.common.cancel}
          </Button>
          <Button type="button" onClick={add} disabled={!name.trim()}>
            <Plus data-icon="inline-start" />
            {a.common.add}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const [customGradient, setCustomGradient] = useState(false);
  const [customHex2, setCustomHex2] = useState("#f97316");

  const selected = new Set(value.map((c) => c.id));
  const isLocked = (color: ProductColor) => locked?.includes(color.id) ?? false;
  const toggle = (color: ProductColor) =>
    !isLocked(color) &&
    onChange(selected.has(color.id) ? value.filter((c) => c.id !== color.id) : [...value, color]);

  const addCustom = () => {
    const label = customName.trim();
    if (!label) return;
    const existing = value.find((c) => colorName(c, locale).toLowerCase() === label.toLowerCase());
    if (!existing) {
      onChange([...value, customColor(label, customHex, customGradient ? customHex2 : undefined)]);
    }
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
              style={{ background: colorSwatch(color) }}
            >
              {on && (
                <Check
                  className={cn("size-3.5", isLightSwatch(color) ? "text-black" : "text-white")}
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
        <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={customHex}
            onChange={(e) => setCustomHex(e.target.value)}
            aria-label={a.colors.color}
            className="h-8 w-9 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
          />
          {customGradient && (
            <input
              type="color"
              value={customHex2}
              onChange={(e) => setCustomHex2(e.target.value)}
              aria-label={a.colors.secondColor}
              title={a.colors.secondColor}
              className="h-8 w-9 shrink-0 cursor-pointer rounded-md border bg-background p-0.5"
            />
          )}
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
        <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <Switch size="sm" checked={customGradient} onCheckedChange={setCustomGradient} />
          <ColorDot color={{ hex: customHex, hex2: customGradient ? customHex2 : undefined }} className="size-4" />
          {a.colors.gradient}
        </label>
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
