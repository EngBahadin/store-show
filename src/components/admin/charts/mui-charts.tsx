"use client";

/*
 * The admin's MUI X charts, drawn in the panel's own look: the brand red as the
 * one accent, grays for context, hairline grid and axes, and text in the page's
 * own text colours. Only ./index.tsx imports this file, through next/dynamic
 * with `ssr: false`, so MUI and Emotion load in the browser only, and only on
 * pages that draw a chart.
 */

import { createTheme, ThemeProvider, type Theme } from "@mui/material/styles";
import { BarChart, barClasses } from "@mui/x-charts/BarChart";
import { axisClasses } from "@mui/x-charts/ChartsAxis";
import { chartsTooltipClasses } from "@mui/x-charts/ChartsTooltip";
import { Gauge, gaugeClasses } from "@mui/x-charts/Gauge";
import { useXScale, useYScale } from "@mui/x-charts/hooks";
import { LineChart, lineClasses } from "@mui/x-charts/LineChart";
import type { AxisValueFormatterContext } from "@mui/x-charts/models";
import { SparkLineChart } from "@mui/x-charts/SparkLineChart";
import type {} from "@mui/x-charts/themeAugmentation";
import { useTheme } from "next-themes";
import { useEffect, useState, type ReactNode } from "react";

import { compactNumber } from "@/lib/admin/analytics";
import { useAdminI18n } from "@/lib/admin/i18n";

import { barListHeight } from "./sizes";

type Mode = "light" | "dark";

/**
 * Chart colours per theme, contrast-checked against the card surface
 * (#FFFFFF light, #171717 dark): `ink` for single-series bars, `accent` for
 * the one thing a chart points at, `muted` for context, `grid` and `baseline`
 * for the recessive frame. Series colours have to be real colours (they end up
 * in SVG attributes); the chart chrome reads the page's CSS variables instead.
 */
const COLORS = {
  light: { ink: "#3F3F46", accent: "#0A0A0A", muted: "#8A8A8A", grid: "#E7E7E7", baseline: "#C2C2C2" },
  dark: { ink: "#A1A1AA", accent: "#FAFAFA", muted: "#737373", grid: "#2E2E2E", baseline: "#474747" },
} as const;

/** Status colours of the store-health gauge; never reused for a series. */
const STATUS = { good: "var(--success)", fair: "#F59E0B", poor: "#71717A" } as const;
export type HealthTone = keyof typeof STATUS;

const themes = new Map<string, Theme>();

function chartTheme(mode: Mode, dir: "ltr" | "rtl"): Theme {
  const key = `${mode}:${dir}`;
  const cached = themes.get(key);
  if (cached) return cached;

  const c = COLORS[mode];
  const theme = createTheme({
    direction: dir,
    palette: {
      mode,
      // The charts only paint with these, never compute with them, so the
      // page's own variables can go straight in and follow the theme.
      text: { primary: "var(--foreground)", secondary: "var(--muted-foreground)" },
      divider: c.grid,
      background: { paper: "var(--popover)", default: "var(--card)" },
    },
    typography: { fontFamily: "inherit" },
    // The admin's corners stop at 6px (--radius there).
    shape: { borderRadius: 6 },
    components: {
      MuiChartsAxis: {
        styleOverrides: {
          root: {
            [`& .${axisClasses.tickLabel}`]: { fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "inherit" },
            [`& .${axisClasses.line}`]: { stroke: c.baseline },
            [`& .${axisClasses.tick}`]: { stroke: c.baseline },
          },
        },
      },
      MuiChartsAxisHighlight: {
        styleOverrides: {
          root: {
            // A solid hairline crosshair, and a faint band behind a hovered bar.
            variants: [
              { props: { axisHighlight: "line" }, style: { stroke: "var(--muted-foreground)", strokeDasharray: "none" } },
              { props: { axisHighlight: "band" }, style: { fill: "var(--foreground)", fillOpacity: 0.05 } },
            ],
          },
        },
      },
      MuiChartsTooltip: {
        styleOverrides: {
          paper: {
            fontFamily: "inherit",
            // The admin is flat: a border instead of a shadow.
            boxShadow: "none",
            border: "1px solid var(--border)",
            // The heading (the day, the product): a caption, not body text.
            "& caption": { fontSize: 12, fontWeight: 600, fontFamily: "inherit" },
            [`& .${chartsTooltipClasses.cell}`]: { fontSize: 12 },
            [`& .${chartsTooltipClasses.valueCell}`]: { fontWeight: 600, fontVariantNumeric: "tabular-nums" },
          },
        },
      },
    },
  });
  themes.set(key, theme);
  return theme;
}

/** The colours, direction and MUI theme for the panel's current theme and language. */
function useChartLook() {
  const { resolvedTheme } = useTheme();
  const { dir } = useAdminI18n();
  const mode: Mode = resolvedTheme === "dark" ? "dark" : "light";
  return { colors: COLORS[mode], rtl: dir === "rtl", theme: chartTheme(mode, dir) };
}

function ChartTheme({ theme, children }: { theme: Theme; children: ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

/** Width of an element, kept current as it resizes. Pass the setter as a callback ref. */
function useWidth<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!node) return;
    const observer = new ResizeObserver((entries) => setWidth(entries[0]?.contentRect.width ?? 0));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [setNode, width] as const;
}

/** Axis ticks for counts: whole numbers only, so 2 orders never gets a 1.5 gridline. */
const wholeTicks = (value: number) => Number.isInteger(value);

const VALUE_AXIS_WIDTH = 44;
/** Side margins of the cartesian charts: room for the first and last label on the far side, a little on the near. */
const SIDE_MARGIN = { far: 16, near: 4 };

/** Rough width of one character of an 11px axis label, and the gap kept between two labels. */
const LABEL_CHAR_PX = 6.6;
const LABEL_GAP_PX = 12;

/**
 * Which category labels to draw along the bottom axis: every k-th one,
 * counted back from the last so the latest bucket is always named, with k just
 * large enough that no two labels touch. MUI's own thinning misjudges an axis
 * reversed for right-to-left, so the charts decide it here, the same way in
 * every direction. Nothing is drawn until the width is known.
 */
function labelEvery(labels: readonly string[], plotWidth: number, band: boolean) {
  const n = labels.length;
  if (plotWidth <= 0) return () => false;
  if (n <= 1) return () => true;
  const step = plotWidth / (band ? n : n - 1);
  const widest = Math.max(...labels.map((l) => l.length)) * LABEL_CHAR_PX + LABEL_GAP_PX;
  const k = Math.max(1, Math.ceil(widest / step));
  return (_value: unknown, index: number) => (n - 1 - index) % k === 0;
}

/* ------------------------------------------------------------ trend line */

export type TrendChartProps = {
  /** The least height; the chart grows to fill the card when its row is taller. */
  height: number;
  /** Accessible name of the chart. */
  title: string;
  /** One short label per bucket, for the axis. */
  ticks: string[];
  /** One full label per bucket, for the tooltip. */
  labels: string[];
  /** The period being looked at; null where a bucket hasn't happened yet. */
  current: (number | null)[];
  /** The period before it, lined up bucket for bucket. */
  previous?: number[];
  currentLabel: string;
  previousLabel?: string;
  format: (value: number) => string;
  /** Counts rather than amounts: whole-number ticks. */
  integer?: boolean;
  formatTick?: (value: number) => string;
};

/**
 * The period as a red line with a light wash under it, the period before as a
 * gray dashed line; one value axis, a crosshair tooltip with both values.
 */
export function TrendChart({
  title,
  ticks,
  labels,
  current,
  previous,
  currentLabel,
  previousLabel,
  format,
  integer,
  formatTick,
}: TrendChartProps) {
  const { colors: c, rtl, theme } = useChartLook();
  const [ref, width] = useWidth<HTMLDivElement>();
  const valueFormatter = (value: number | null) => (value == null ? null : format(value));
  // The latest label sits right on the far edge: leave room for its outer half.
  const lastTick = ticks[ticks.length - 1] ?? "";
  const far = Math.max(SIDE_MARGIN.far, Math.ceil((lastTick.length * LABEL_CHAR_PX) / 2) + 2);
  const plotWidth = width - VALUE_AXIS_WIDTH - far - SIDE_MARGIN.near;

  return (
    // No height on the chart: it fills this box, which ./index.tsx sizes.
    <div ref={ref} className="size-full">
      <ChartTheme theme={theme}>
        <LineChart
          title={title}
          hideLegend
          grid={{ horizontal: true }}
          margin={{
            top: 12,
            bottom: 4,
            left: rtl ? far : SIDE_MARGIN.near,
            right: rtl ? SIDE_MARGIN.near : far,
          }}
          xAxis={[
            {
              id: "bucket",
              scaleType: "point",
              data: ticks.map((_, i) => i),
              reverse: rtl,
              disableTicks: true,
              tickLabelInterval: labelEvery(ticks, plotWidth, false),
              valueFormatter: (i: number, context: AxisValueFormatterContext) =>
                (context.location === "tick" ? ticks[i] : labels[i]) ?? "",
            },
          ]}
          yAxis={[
            {
              id: "value",
              min: 0,
              position: rtl ? "right" : "left",
              width: VALUE_AXIS_WIDTH,
              disableLine: true,
              disableTicks: true,
              tickNumber: 4,
              tickInterval: integer ? wholeTicks : "auto",
              valueFormatter: (value: number, context: AxisValueFormatterContext) =>
                context.location === "tick" ? formatTick?.(value) ?? compactNumber(value) : format(value),
            },
          ]}
          series={[
            ...(previous
              ? [
                  {
                    id: "previous",
                    data: previous,
                    label: previousLabel,
                    color: c.muted,
                    curve: "monotoneX" as const,
                    showMark: false,
                    valueFormatter,
                  },
                ]
              : []),
            {
              id: "current",
              data: current,
              label: currentLabel,
              color: c.accent,
              curve: "monotoneX" as const,
              area: true,
              showMark: false,
              valueFormatter,
            },
          ]}
          slotProps={{ tooltip: { trigger: "axis" } }}
          sx={{
            [`& .${lineClasses.area}`]: { fillOpacity: 0.1, filter: "none" },
            [`& .${lineClasses.line}[data-series="previous"]`]: { strokeDasharray: "4 4" },
          }}
        />
      </ChartTheme>
    </div>
  );
}

/* ---------------------------------------------------------- ranked bars */

export type BarRow = {
  /** Unique key; labels may repeat (two products can share a name). */
  id: string;
  label: string;
  value: number;
};

export type BarListChartProps = {
  title: string;
  rows: BarRow[];
  /** Name of the measure, shown in the tooltip ("Revenue", "Pairs"). */
  seriesLabel: string;
  format: (value: number) => string;
  /** Text at the end of each bar; compact numbers by default. */
  short?: (value: number) => string;
  /** Room for the category names; longer ones are cut with an ellipsis (the tooltip has them whole). */
  labelWidth?: number;
};

/** Horizontal bars in one hue, in the order given (rank them first), value at the end of each bar. */
export function BarListChart({
  title,
  rows,
  seriesLabel,
  format,
  short = compactNumber,
  labelWidth = 116,
}: BarListChartProps) {
  const { colors: c, rtl, theme } = useChartLook();
  const names = new Map(rows.map((r) => [r.id, r.label]));
  const max = Math.max(0, ...rows.map((r) => r.value));

  return (
    <ChartTheme theme={theme}>
      <BarChart
        layout="horizontal"
        height={barListHeight(rows.length)}
        title={title}
        hideLegend
        borderRadius={4}
        margin={{ top: 4, bottom: 4, left: rtl ? 4 : 0, right: rtl ? 0 : 4 }}
        yAxis={[
          {
            id: "category",
            scaleType: "band",
            data: rows.map((r) => r.id),
            position: rtl ? "right" : "left",
            width: labelWidth,
            disableLine: true,
            disableTicks: true,
            categoryGapRatio: 0.42,
            tickLabelStyle: { fill: "var(--foreground)", fontSize: 12 },
            valueFormatter: (id: string) => names.get(id) ?? id,
          },
        ]}
        // Headroom past the longest bar for its value label.
        xAxis={[{ id: "value", position: "none", min: 0, max: max > 0 ? max * 1.25 : 1, reverse: rtl }]}
        series={[
          {
            id: "value",
            data: rows.map((r) => r.value),
            label: seriesLabel,
            color: c.ink,
            valueFormatter: (value) => (value == null ? null : format(value)),
            barLabel: (item) => (item.value ? short(item.value) : null),
            barLabelPlacement: "outside",
          },
        ]}
        slotProps={{ tooltip: { trigger: "axis" } }}
        sx={{
          // Numbers read left to right in every language; this also keeps the
          // label's text-anchor pointing away from the bar in RTL.
          [`& .${barClasses.label}`]: {
            fill: "var(--foreground)",
            fontSize: 11,
            fontWeight: 600,
            direction: "ltr",
          },
        }}
      />
    </ChartTheme>
  );
}

/* -------------------------------------------------------------- columns */

export type ColumnChartProps = {
  title: string;
  height: number;
  /** In axis order (sizes ascending, days of the week, hours). */
  rows: BarRow[];
  /** Axis text per row, when it should be shorter than the label. */
  tick?: (row: BarRow) => string;
  seriesLabel: string;
  format: (value: number) => string;
  /** Row drawn in the accent, the others in gray (the busiest day, the size most asked for). */
  highlight?: number;
  integer?: boolean;
};

/** Vertical bars along a fixed order. Bars stay ≤ 24px wide however wide the card is. */
export function ColumnChart({ title, height, rows, tick, seriesLabel, format, highlight, integer }: ColumnChartProps) {
  const { colors: c, rtl, theme } = useChartLook();
  const [ref, width] = useWidth<HTMLDivElement>();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const tickTexts = rows.map((r) => (tick ? tick(r) : r.label));

  // The gap ratio that makes each bar min(24px, 70% of its slot).
  const plotWidth = width - VALUE_AXIS_WIDTH - SIDE_MARGIN.far - SIDE_MARGIN.near;
  const step = Math.max(0, plotWidth) / Math.max(1, rows.length);
  const bar = Math.min(24, step * 0.7);
  const gap = step > 0 ? Math.min(0.9, Math.max(0.1, 1 - bar / step)) : 0.3;
  const emphasis = highlight != null && highlight >= 0;

  return (
    <div ref={ref}>
      <ChartTheme theme={theme}>
        <BarChart
          height={height}
          title={title}
          hideLegend
          borderRadius={4}
          grid={{ horizontal: true }}
          margin={{
            top: 12,
            bottom: 4,
            left: rtl ? SIDE_MARGIN.far : SIDE_MARGIN.near,
            right: rtl ? SIDE_MARGIN.near : SIDE_MARGIN.far,
          }}
          xAxis={[
            {
              id: "category",
              scaleType: "band",
              data: rows.map((r) => r.id),
              reverse: rtl,
              categoryGapRatio: gap,
              disableTicks: true,
              tickLabelInterval: labelEvery(tickTexts, plotWidth, true),
              valueFormatter: (id: string, context: AxisValueFormatterContext) => {
                const row = byId.get(id);
                if (!row) return id;
                return context.location === "tick" && tick ? tick(row) : row.label;
              },
            },
          ]}
          yAxis={[
            {
              id: "value",
              min: 0,
              position: rtl ? "right" : "left",
              width: VALUE_AXIS_WIDTH,
              disableLine: true,
              disableTicks: true,
              tickNumber: 4,
              tickInterval: integer ? wholeTicks : "auto",
              valueFormatter: (value: number, context: AxisValueFormatterContext) =>
                context.location === "tick" ? compactNumber(value) : format(value),
            },
          ]}
          series={[
            {
              id: "value",
              data: rows.map((r) => r.value),
              label: seriesLabel,
              color: emphasis ? c.muted : c.ink,
              ...(emphasis ? { colorGetter: ({ dataIndex }) => (dataIndex === highlight ? c.accent : c.muted) } : {}),
              valueFormatter: (value) => (value == null ? null : format(value)),
            },
          ]}
          slotProps={{ tooltip: { trigger: "axis" } }}
        />
      </ChartTheme>
    </div>
  );
}

/* ------------------------------------------------------------ sparkline */

/** The latest point of a sparkline, in the accent with a ring of the card colour. */
function EndDot({ index, value, color }: { index: number; value: number; color: string }) {
  const xScale = useXScale<"point">();
  const yScale = useYScale<"linear">();
  const x = xScale(index);
  const y = yScale(value);
  if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  return <circle cx={x} cy={y} r={4} style={{ fill: color, stroke: "var(--card)", strokeWidth: 2 }} />;
}

/** A small trend line in gray with today's point in the accent. Decorative: the tile states the numbers. */
export function Sparkline({ data, height }: { data: number[]; height: number }) {
  const { colors: c, rtl, theme } = useChartLook();
  const last = data.length - 1;

  return (
    <ChartTheme theme={theme}>
      <SparkLineChart
        data={data}
        height={height}
        color={c.muted}
        curve="monotoneX"
        margin={6}
        xAxis={{ scaleType: "point", data: data.map((_, i) => i), reverse: rtl }}
        disableClipping
        sx={{ [`& .${lineClasses.line}`]: { strokeWidth: 1.5 } }}
      >
        {last >= 0 && <EndDot index={last} value={data[last]} color={c.accent} />}
      </SparkLineChart>
    </ChartTheme>
  );
}

/* ---------------------------------------------------------------- gauge */

/** A 0–100 score on an arc, coloured by its status, filling in the reading direction. */
export function HealthGauge({
  value,
  tone,
  height,
  title,
}: {
  value: number;
  tone: HealthTone;
  height: number;
  title: string;
}) {
  const { rtl, theme } = useChartLook();
  const color = STATUS[tone];

  return (
    <ChartTheme theme={theme}>
      <Gauge
        height={height}
        title={title}
        value={value}
        valueMin={0}
        valueMax={100}
        startAngle={rtl ? 110 : -110}
        endAngle={rtl ? -110 : 110}
        innerRadius="80%"
        outerRadius="100%"
        cornerRadius="50%"
        text={({ value: v }) => (v == null ? "" : `${Math.round(v)}%`)}
        sx={{
          [`& .${gaugeClasses.valueArc}`]: { fill: color },
          // The track: a light step of the same hue.
          [`& .${gaugeClasses.referenceArc}`]: { fill: `color-mix(in oklab, ${color} 16%, transparent)` },
          [`& .${gaugeClasses.valueText}`]: { fontSize: 24, fontWeight: 700 },
          [`& .${gaugeClasses.valueText} text`]: { fill: "var(--foreground)" },
        }}
      />
    </ChartTheme>
  );
}
