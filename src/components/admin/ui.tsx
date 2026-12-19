"use client";

import {
  Ellipsis,
  FilterX,
  Lock,
  Minus,
  Pencil,
  Plus,
  Search,
  SearchX,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useState,
  type ReactNode,
} from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Field as FieldRoot,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch as SwitchControl } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAdminI18n } from "@/lib/admin/i18n";
import type { Tone } from "@/lib/admin/tones";
import { toLatinDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

/* Shared building blocks for every admin page, composed from shadcn/ui
   primitives (src/components/ui). Pages should reach for these first and
   fall back to the primitives directly for one-off layouts. */

/* ---------------------------------------------------------------- layout */

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && (
        /* One size for every header button, on list pages and child pages alike. */
        <div className="flex flex-wrap items-center gap-2 [&_[data-slot=button]]:h-9 [&_[data-slot=button]]:gap-1.5 [&_[data-slot=button]]:px-3 [&_[data-slot=button]]:text-sm [&_[data-slot=button]_svg]:size-4">
          {actions}
        </div>
      )}
    </div>
  );
}

/** A card whose body runs edge to edge — for tables and lists. */
export function Panel({
  title,
  description,
  action,
  children,
  footer,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      {title && (
        <CardHeader className="border-b py-3">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent className="px-0">{children}</CardContent>
      {footer && <CardFooter>{footer}</CardFooter>}
    </Card>
  );
}

export function StatCard({
  label,
  value,
  hint,
  trend,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  /** Percent change; sign decides the arrow. */
  trend?: number | null;
  /** Makes the whole card a link. */
  href?: string;
}) {
  const hasTrend = trend != null && Number.isFinite(trend);
  const card = (
    <Card
      size="sm"
      className={cn("h-full", href && "transition-colors hover:bg-muted/50")}
    >
      <CardHeader>
        <CardDescription className="text-xs">{label}</CardDescription>
        <CardTitle className="text-2xl font-bold tabular-nums">
          {value}
        </CardTitle>
        {hasTrend && (
          <CardAction>
            <Badge
              variant="outline"
              className={cn(
                "tabular-nums",
                trend > 0 && "border-success/40 text-success",
                trend < 0 && "border-foreground/25 text-muted-foreground",
              )}
            >
              {trend > 0 ? <TrendingUp /> : trend < 0 ? <TrendingDown /> : null}
              {trend > 0 ? "+" : trend < 0 ? "−" : ""}
              {Math.abs(Math.round(trend))}%
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      {hint && (
        <CardContent className="text-xs text-muted-foreground -mt-1">
          {hint}
        </CardContent>
      )}
    </Card>
  );
  if (!href) return card;
  return (
    <Link href={href} className="group/stat block rounded-lg outline-none">
      {card}
    </Link>
  );
}

/* --------------------------------------------------------------- actions */

type IconActionProps = {
  label: string;
  onClick: () => void;
  children: ReactNode;
  destructive?: boolean;
};

/** Icon button with a tooltip; the label doubles as the accessible name. */
export function IconAction({
  label,
  onClick,
  children,
  destructive,
}: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            onClick={onClick}
            className={cn(
              destructive
                ? "text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
                : "text-muted-foreground",
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const MAX_INLINE_ROW_ACTIONS = 3;

type RowActionEntry =
  | ({ kind: "action"; key: string } & IconActionProps)
  | { kind: "node"; key: string; node: ReactNode };

function collectRowActions(
  children: ReactNode,
  out: RowActionEntry[] = [],
  prefix = "c",
): RowActionEntry[] {
  Children.forEach(children, (child, index) => {
    if (child == null || typeof child === "boolean") return;
    const key = `${prefix}-${isValidElement(child) && child.key != null ? String(child.key) : index}`;
    if (isValidElement(child)) {
      if (child.type === Fragment) {
        const { children: fragChildren } = child.props as {
          children?: ReactNode;
        };
        collectRowActions(fragChildren, out, key);
        return;
      }
      if (child.type === IconAction) {
        out.push({
          kind: "action",
          key,
          ...(child.props as IconActionProps),
        });
        return;
      }
    }
    out.push({ kind: "node", key, node: child });
  });
  return out;
}

export function RowActions({
  onEdit,
  onDelete,
  children,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  children?: ReactNode;
}) {
  const { a } = useAdminI18n();
  const [open, setOpen] = useState(false);

  const entries = collectRowActions(children);
  if (onEdit) {
    entries.push({
      kind: "action",
      key: "__edit",
      label: a.common.edit,
      onClick: onEdit,
      children: <Pencil />,
    });
  }
  if (onDelete) {
    entries.push({
      kind: "action",
      key: "__delete",
      label: a.common.delete,
      onClick: onDelete,
      children: <Trash2 />,
      destructive: true,
    });
  }

  if (entries.length === 0) return null;

  if (entries.length > MAX_INLINE_ROW_ACTIONS) {
    return (
      // Rows are clickable (open the editor); keep the trigger and popup from also doing that.
      <div
        className="flex items-center justify-end"
        onClick={(e) => e.stopPropagation()}
      >
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={a.common.actions}
                className="text-muted-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
              />
            }
          >
            <Ellipsis />
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-auto min-w-40 gap-0.5 p-1"
            onClick={(e) => e.stopPropagation()}
          >
            {entries.map((entry, idx) => {
              if (entry.kind === "node") {
                return <Fragment key={entry.key}>{entry.node}</Fragment>;
              }
              const prev = idx > 0 ? entries[idx - 1] : undefined;
              const showSeparator =
                Boolean(entry.destructive) &&
                prev?.kind === "action" &&
                !prev.destructive;
              return (
                <Fragment key={entry.key}>
                  {showSeparator && <Separator className="my-0.5" />}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpen(false);
                      entry.onClick();
                    }}
                    className={cn(
                      "w-full justify-start gap-2 px-2 font-normal",
                      entry.destructive
                        ? "text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20 [&_svg]:text-destructive"
                        : "[&_svg]:text-muted-foreground hover:[&_svg]:text-foreground",
                    )}
                  >
                    {entry.children}
                    <span>{entry.label}</span>
                  </Button>
                </Fragment>
              );
            })}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    // Rows are clickable (open the editor); keep these buttons from also doing that.
    <div
      className="flex items-center justify-end gap-0.5"
      onClick={(e) => e.stopPropagation()}
    >
      {entries.map((entry) =>
        entry.kind === "node" ? (
          <Fragment key={entry.key}>{entry.node}</Fragment>
        ) : (
          <IconAction
            key={entry.key}
            label={entry.label}
            onClick={entry.onClick}
            destructive={entry.destructive}
          >
            {entry.children}
          </IconAction>
        ),
      )}
    </div>
  );
}

/* --------------------------------------------------------------- filters */

/**
 * Background of the admin search boxes: white on the page, and the page's
 * off-white once inside a white box (card, dialog, sheet) so it still stands out.
 */
export const FIELD_SURFACE = "bg-card";

/**
 * The one search box of the admin: a search icon, the field, and a clear
 * button once something is typed. Typing updates the field at once and
 * reports the value after `delay` ms (0 = on every keystroke), so a
 * server-driven table isn't queried on each key.
 */
export function SearchInput({
  value,
  onChange,
  placeholder,
  delay = 300,
  onKeyDown,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  delay?: number;
  /** Runs before the built-in Enter handling; call preventDefault to skip it. */
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /** Sizing overrides; by default the box is full width on phones and capped from `sm` up. */
  className?: string;
}) {
  const { a } = useAdminI18n();
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  // Follow outside changes (back/forward, a cleared filter).
  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }

  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onChange(draft), delay);
    return () => clearTimeout(timer);
  }, [draft, value, delay, onChange]);

  const label = placeholder ?? a.common.search;

  const update = (next: string) => {
    setDraft(next);
    if (delay <= 0) onChange(next);
  };

  const clear = () => {
    setDraft("");
    onChange("");
  };

  return (
    <InputGroup
      className={cn("h-9 w-full min-w-0 sm:max-w-xs", FIELD_SURFACE, className)}
    >
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput
        type="text"
        enterKeyHint="search"
        value={draft}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.defaultPrevented) return;
          if (e.key === "Enter") onChange(draft);
          else if (e.key === "Escape" && draft) {
            e.preventDefault();
            clear();
          }
        }}
        placeholder={label}
        aria-label={label}
      />
      {draft && (
        <InputGroupAddon align="inline-end">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={clear}
            aria-label={a.common.close}
          >
            <X className="size-3.5" />
          </Button>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}

/** Single-choice segmented filter; one option is always selected. */
export function FilterChips<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { id: T; label: string; count?: number }[];
}) {
  return (
    <div className="overflow-x-auto scrollbar-none -mb-1 pb-1">
      <ToggleGroup
        variant="outline"
        size="sm"
        value={[value]}
        onValueChange={(next) => {
          // Clicking the active option would clear the group; keep it selected.
          if (next.length > 0) onChange(next[next.length - 1] as T);
        }}
        className="bg-card"
      >
        {options.map((opt) => (
          <ToggleGroupItem
            key={opt.id}
            value={opt.id}
            className="aria-pressed:border-foreground/25 aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:hover:bg-muted aria-pressed:hover:text-foreground"
          >
            {opt.label}
            {opt.count != null && (
              <span className="tabular-nums opacity-60">{opt.count}</span>
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/**
 * The one tab style of the admin: a segmented control. A bordered track holds
 * the tabs and the active one is filled in the primary colour, so it reads as
 * "one of these is selected" at a glance. Use these on every admin TabsList.
 */
export const adminTabsListClass =
  "h-auto! gap-1 rounded-xl border bg-muted/60 p-1 shadow-xs";
export const adminTabsTriggerClass =
  "group/tab h-8 flex-none cursor-pointer gap-1.5 rounded-lg px-3 text-xs text-muted-foreground hover:bg-background hover:text-foreground sm:text-sm data-active:bg-primary! data-active:font-semibold data-active:text-primary-foreground! data-active:shadow-sm dark:data-active:border-transparent";
/** Count badge inside an admin tab trigger. */
export const adminTabsBadgeClass =
  "h-5 min-w-5 justify-center rounded-full px-1.5 text-[10px] tabular-nums group-data-active/tab:bg-primary-foreground/20 group-data-active/tab:text-primary-foreground";
/** Wrapper that lets a long tab bar scroll sideways without clipping its border. */
export const adminTabsScrollClass = "-mx-1 overflow-x-auto scrollbar-none px-1 py-0.5";

/**
 * The first filter row of a list page: one tab per status, with counts.
 * Switching tabs only changes this one filter, never the ones in FilterRow.
 */
export function FilterTabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { id: T; label: string; count?: number }[];
  /** Accessible name of the tab list. */
  label?: string;
}) {
  return (
    <div className={adminTabsScrollClass}>
      <Tabs
        value={value}
        onValueChange={(next) =>
          typeof next === "string" && onChange(next as T)
        }
      >
        <TabsList
          aria-label={label}
          className={adminTabsListClass}
        >
          {options.map((opt) => (
            <TabsTrigger
              key={opt.id}
              value={opt.id}
              className={adminTabsTriggerClass}
            >
              {opt.label}
              {opt.count != null && (
                <Badge
                  variant="secondary"
                  className={adminTabsBadgeClass}
                >
                  {opt.count}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}

/**
 * The second filter row of a list page: selects, search, and a reset button
 * that clears these filters while keeping the active tab.
 */
export function FilterRow({
  children,
  onClear,
}: {
  children: ReactNode;
  /** Shown as "Clear filters" when given (pass it only while a filter is set). */
  onClear?: () => void;
}) {
  const { a } = useAdminI18n();
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      {children}
      {onClear && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          className="text-muted-foreground sm:ms-auto"
        >
          <FilterX data-icon="inline-start" />
          {a.common.clearFilters}
        </Button>
      )}
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {children}
    </div>
  );
}

/* ----------------------------------------------------------------- empty */

export function EmptyRows({
  title,
  description,
}: {
  title?: ReactNode;
  description?: ReactNode;
}) {
  const { a } = useAdminI18n();
  return (
    <Empty className="py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{title ?? a.common.noResults}</EmptyTitle>
        <EmptyDescription>
          {description ?? a.common.noResultsHint}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function BulkBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  const { a } = useAdminI18n();
  if (count === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2 border-b bg-card">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <Badge variant="secondary" className="tabular-nums">
          {count}
        </Badge>
        {a.common.selected}
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onClear}
          aria-label={a.common.close}
        >
          <X />
        </Button>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- badges */

const toneStyles: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  success: "border-success/40 bg-success/10 text-success",
  warning:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  danger: "border-foreground/25 bg-card text-foreground",
  info: "border-foreground/20 bg-card text-foreground",
};

/** Status chip: a tinted word, never colour alone. */
export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("font-semibold", toneStyles[tone], className)}
    >
      {children}
    </Badge>
  );
}

/* ----------------------------------------------------------------- forms */

function RequiredMark() {
  return (
    <span className="text-muted-foreground" aria-hidden>
      *
    </span>
  );
}

/**
 * The small "+ Add …" button that sits at the end of a field's label row,
 * for inputs that can create the thing they pick (color, category, brand,
 * customer…). Keeps the input itself full width.
 */
export function LabelAddButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      onClick={onClick}
      className="-my-1 shrink-0 text-primary hover:text-primary"
    >
      <Plus data-icon="inline-start" />
      {label}
    </Button>
  );
}

export function Field({
  label,
  required,
  hint,
  children,
  htmlFor,
  action,
}: {
  label: string;
  required?: boolean;
  hint?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
  /** Shown at the end of the label row, e.g. a {@link LabelAddButton}. */
  action?: ReactNode;
}) {
  const labelEl = (
    <FieldLabel htmlFor={htmlFor} className="gap-0.5">
      {label}
      {required && <RequiredMark />}
    </FieldLabel>
  );
  return (
    <FieldRoot className="gap-1.5">
      {action ? (
        <div className="flex items-center justify-between gap-2">
          {labelEl}
          {action}
        </div>
      ) : (
        labelEl
      )}
      {children}
      {hint && <FieldDescription className="text-xs">{hint}</FieldDescription>}
    </FieldRoot>
  );
}

export function TextInput({
  label,
  value,
  onChange,
  required,
  hint,
  type = "text",
  dir,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: ReactNode;
  type?: "text" | "email" | "tel" | "url";
  dir?: "ltr" | "rtl";
  placeholder?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} required={required} hint={hint} htmlFor={id}>
      <Input
        id={id}
        type={type}
        dir={dir}
        value={value}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn("h-9", dir === "ltr" && "text-start")}
      />
    </Field>
  );
}

/** Whole-number input that accepts Latin, Arabic-Indic and Persian digits. */
export function NumberInput({
  label,
  value,
  onChange,
  required,
  hint,
  suffix,
  min = 0,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  required?: boolean;
  hint?: ReactNode;
  suffix?: string;
  min?: number;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} required={required} hint={hint} htmlFor={id}>
      <InputGroup className="h-9">
        <InputGroupInput
          id={id}
          type="text"
          inputMode="numeric"
          dir="ltr"
          value={Number.isFinite(value) ? String(value) : ""}
          disabled={disabled}
          onChange={(e) => {
            const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
            onChange(digits === "" ? min : Math.max(min, parseInt(digits, 10)));
          }}
          className="text-start tabular-nums"
        />
        {suffix && (
          <InputGroupAddon align="inline-end">
            <InputGroupText>{suffix}</InputGroupText>
          </InputGroupAddon>
        )}
      </InputGroup>
    </Field>
  );
}

/**
 * − [n] + quantity box. Clamps to min..max; typing is allowed too.
 */
export function QuantityStepper({
  label,
  value,
  onChange,
  min = 1,
  max,
  hint,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  const clamp = (n: number) =>
    Math.max(min, max === undefined ? n : Math.min(max, n));
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="flex items-center gap-3 rounded-lg  bg-card ">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={disabled || value <= min}
            onClick={() => onChange(clamp(value - 1))}
            aria-label="−"
            className="size-8 bg-background"
          >
            <Minus className="size-3.5" />
          </Button>
          <Input
            id={id}
            type="text"
            inputMode="numeric"
            dir="ltr"
            disabled={disabled || (max !== undefined && max <= min)}
            value={String(value)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
              onChange(clamp(digits ? parseInt(digits, 10) : min));
            }}
            className="h-8 w-14 bg-background px-1 text-center text-sm font-bold tabular-nums"
          />
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={disabled || (max !== undefined && value >= max)}
            onClick={() => onChange(clamp(value + 1))}
            aria-label="+"
            className="size-8 bg-background"
          >
            <Plus className="size-3.5" />
          </Button>
        </div>
      </div>
    </Field>
  );
}

export function SelectInput<T extends string | number>({
  label,
  value,
  onChange,
  options,
  required,
  hint,
  placeholder,
}: {
  label: string;
  value: T | "";
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  required?: boolean;
  hint?: ReactNode;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <Field label={label} required={required} hint={hint} htmlFor={id}>
      <Select
        items={options}
        value={value === "" ? null : value}
        onValueChange={(next) => {
          if (next != null) onChange(next as T);
        }}
      >
        <SelectTrigger id={id} className="h-9 w-full">
          <SelectValue placeholder={placeholder ?? "—"} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={String(o.value)} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id}>
      <Textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="resize-none"
      />
    </Field>
  );
}

/** Segmented choice for small enums (status, channel, type). */
export function ChoicePills<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <FieldSet className="gap-1.5">
      <FieldLegend variant="label" className="mb-3">
        {label}
      </FieldLegend>
      <ToggleGroup
        variant="outline"
        value={[value]}
        onValueChange={(next) => {
          if (next.length > 0) onChange(next[next.length - 1] as T);
        }}
        className="flex-wrap"
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            className="h-9 px-3 aria-pressed:border-foreground/25 aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:hover:bg-muted aria-pressed:hover:text-foreground"
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldSet>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <FieldRoot orientation="horizontal" className="rounded-lg border p-3">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && (
          <FieldDescription className="text-xs">{hint}</FieldDescription>
        )}
      </FieldContent>
      <SwitchControl id={id} checked={checked} onCheckedChange={onChange} />
    </FieldRoot>
  );
}

/* --------------------------------------------------------------- dialogs */

export function FormDialog({
  open,
  onOpenChange,
  title,
  children,
  onSubmit,
  onDelete,
  submitLabel,
  submitDisabled,
  wide,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Rendered only while open, so forms can initialise from props in useState. */
  children: ReactNode;
  onSubmit: () => void;
  onDelete?: () => void;
  submitLabel?: string;
  /** Keeps Save off, e.g. while editing and nothing has changed yet. */
  submitDisabled?: boolean;
  wide?: boolean;
  /** Extra classes for the dialog box, e.g. a custom width. */
  className?: string;
}) {
  const { a } = useAdminI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "w-full max-w-[calc(100%-1.5rem)] p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
          className,
        )}
      >
        <DialogHeader className="p-4 pe-12 border-b">
          <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {open && children}
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-none">
            {onDelete && (
              <Button
                variant="destructive"
                onClick={onDelete}
                className="sm:me-auto"
              >
                <Trash2 data-icon="inline-start" />
                {a.common.delete}
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {a.common.cancel}
            </Button>
            <Button type="submit" disabled={submitDisabled}>
              {submitLabel ?? a.common.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  body,
  confirmLabel,
  icon,
  destructive = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  title?: string;
  body?: ReactNode;
  confirmLabel?: string;
  /** Replaces the trash icon. */
  icon?: ReactNode;
  /** false: a plain primary action, for dialogs that explain rather than delete. */
  destructive?: boolean;
}) {
  const { a } = useAdminI18n();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia
            className={
              destructive
                ? "bg-destructive/10 text-destructive dark:bg-destructive/20"
                : "border border-amber-500/40 bg-card text-amber-600 dark:text-amber-400"
            }
          >
            {icon ?? <Trash2 />}
          </AlertDialogMedia>
          <AlertDialogTitle>{title ?? a.common.confirmTitle}</AlertDialogTitle>
          <AlertDialogDescription>
            {body ?? a.common.confirmBody}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{a.common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            className={
              destructive
                ? "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90"
                : undefined
            }
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel ?? a.common.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ------------------------------------------------------------- guarding */

export function NoAccess() {
  const { a } = useAdminI18n();
  return (
    <Empty className="border py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Lock />
        </EmptyMedia>
        <EmptyTitle>{a.common.noAccess}</EmptyTitle>
        <EmptyDescription>{a.common.noAccessHint}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** Pages render this until localStorage has been read, so the first paint never shows demo data that's about to be replaced. */
export function LoadingRows() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-10 w-full max-w-md" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}
