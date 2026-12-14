"use client";

import { CalendarDays, X } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { ar, ckb, enUS } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import type { Locale } from "@/lib/i18n/config";

const dayLocales = { en: enUS, ar, ku: ckb } satisfies Record<Locale, unknown>;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day as "YYYY-MM-DD", the wire format of the from/to filters. */
export function toDayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "YYYY-MM-DD" → local midnight, or undefined when empty/malformed. */
export function fromDayKey(key: string | undefined): Date | undefined {
  const m = key?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** First and last millisecond of the chosen local days, for comparing against timestamps. */
export function dayBounds(from: string | undefined, to: string | undefined) {
  const start = fromDayKey(from);
  const end = fromDayKey(to);
  return {
    start: start ? start.getTime() : null,
    end: end ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1).getTime() - 1 : null,
  };
}

/**
 * A "from → to" date picker for admin tables. Values are "YYYY-MM-DD" strings
 * ("" when unset), so they drop straight into table filters and the URL.
 */
export function DateRangeFilter({
  from,
  to,
  onChange,
  className,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  className?: string;
}) {
  const { a, locale, dir } = useAdminI18n();
  const [open, setOpen] = useState(false);
  const selected: DateRange | undefined = from || to ? { from: fromDayKey(from), to: fromDayKey(to) } : undefined;
  const hasValue = Boolean(from || to);

  const show = (key: string) => (key ? formatDate(`${key}T00:00:00Z`, locale) : "…");
  const label = hasValue ? `${show(from)} → ${show(to || from)}` : a.common.anyDate;

  return (
    <div className={className}>
      <Popover open={open} onOpenChange={setOpen}>
        <div className="flex items-center gap-1">
          <PopoverTrigger
            render={
              <Button variant="outline" className="justify-start font-normal" aria-label={a.common.dateRange}>
                <CalendarDays data-icon="inline-start" />
                <span className={hasValue ? "tabular-nums" : "text-muted-foreground"}>{label}</span>
              </Button>
            }
          />
          {hasValue && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={a.common.clearDates}
              onClick={() => onChange({ from: "", to: "" })}
            >
              <X />
            </Button>
          )}
        </div>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="range"
            numberOfMonths={2}
            dir={dir}
            locale={dayLocales[locale]}
            defaultMonth={selected?.from}
            selected={selected}
            onSelect={(range) =>
              onChange({
                from: range?.from ? toDayKey(range.from) : "",
                to: range?.to ? toDayKey(range.to) : "",
              })
            }
          />
          <div className="flex items-center justify-between gap-2 border-t p-2 text-xs text-muted-foreground">
            <span>
              {a.common.dateFrom}: <b className="text-foreground tabular-nums">{show(from)}</b> · {a.common.dateTo}:{" "}
              <b className="text-foreground tabular-nums">{show(to)}</b>
            </span>
            <Button size="sm" variant="ghost" disabled={!hasValue} onClick={() => onChange({ from: "", to: "" })}>
              {a.common.clearDates}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
