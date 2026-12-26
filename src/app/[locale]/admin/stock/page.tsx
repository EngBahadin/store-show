"use client";

import {
  ChevronDown,
  Info,
  PackagePlus,
  Plus,
} from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ColorDot,
  ColorTag,
  ProductColorsField,
} from "@/components/admin/color-picker";
import { ComboboxField } from "@/components/admin/combobox";
import {
  DataTable,
  DataTablePagination,
  SortMenu,
  type Column,
} from "@/components/admin/data-table";
import { SizeColorStock } from "@/components/admin/size-color-stock";
import { AddSizeControl } from "@/components/admin/size-stock-editor";
import {
  ConfirmDialog,
  EmptyRows,
  Field,
  FilterChips,
  FilterTabs,
  FormDialog,
  LoadingRows,
  NoAccess,
  NumberInput,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  SelectInput,
  TextInput,
} from "@/components/admin/ui";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  GENDERS,
  productImage,
  type Product,
  type ProductColor,
} from "@/data/products";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { useDirty } from "@/lib/admin/use-dirty";
import {
  LOW_STOCK,
  logActivity,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { toLatinDigits } from "@/lib/format";
import { colorName, colorsOf } from "@/lib/colors";
import type { StockMovement, StockReason } from "@/lib/admin/types";
import {
  useServerTable,
  type ServerTable,
} from "@/lib/admin/use-server-table";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

type Filter = "all" | "low" | "out";
/** The page's two main tabs: current stock per product, and the change log. */
type View = "stock" | "history";
type Draft = {
  mode: "receive" | "adjust";
  slug: string;
  size: number | null;
  /** Color id, for products stocked in colors. */
  color?: string;
};

/**
 * Columns of the stock list, shared by its header and every row so they line
 * up: product, sizes (hidden on small screens) and a fixed-width total.
 */
const ROW_GRID =
  "grid items-center gap-4 grid-cols-[minmax(0,1fr)_6rem] md:grid-cols-[14rem_minmax(0,1fr)_6rem]";
/** The fixed-width Actions column at the end: Receive stock, then the chevron. */
const ACTIONS_CELL =
  "flex w-20 shrink-0 items-center justify-start gap-2 xl:w-48";

const ALL_SIZES = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];
const reasons: StockReason[] = [
  "restock",
  "sale",
  "return",
  "damage",
  "correction",
];
/** Adding pairs is a delivery or a customer return, never a sale or damage. */
const RECEIVE_REASONS: StockReason[] = ["restock", "return"];

export default function StockPage() {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { products } = useSeller();
  const stock = useStock();
  const { qtyOf, totalOf } = stock;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<{
    slug: string;
    size: number;
  } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [view, setView] = useState<View>("stock");

  // Products per stock level, for the All / Low / Out chips.
  const levelCounts = useMemo(() => {
    let low = 0;
    let out = 0;
    for (const p of products) {
      const qtys = p.sizes.map((s) => qtyOf(p, s));
      if (qtys.some((q) => q > 0 && q <= LOW_STOCK)) low++;
      if (qtys.some((q) => q === 0)) out++;
    }
    return { all: products.length, low, out };
  }, [products, qtyOf]);

  const source = useMemo(
    () =>
      createLocalSource(products, {
        searchText: (p) => `${p.name} ${p.code}`,
        filters: {
          level: (p, value) => {
            const read = (s: number) => qtyOf(p, s);
            return value === "low"
              ? p.sizes.some((s) => read(s) > 0 && read(s) <= LOW_STOCK)
              : value === "out"
                ? p.sizes.some((s) => read(s) === 0)
                : true;
          },
        },
        sorters: {
          product: (p) => p.name,
          total: (p) => totalOf(p),
        },
      }),
    [products, qtyOf, totalOf],
  );
  const table = useServerTable({ source, filterKeys: ["level"] });
  const filter = (table.query.filters.level ?? "all") as Filter;

  const productBySlug = useMemo(
    () => new Map(products.map((p) => [p.slug, p])),
    [products],
  );
  const logSource = useMemo(
    () =>
      createLocalSource(stock.movements, {
        searchText: (m) => {
          const p = productBySlug.get(m.slug);
          return `${p?.name ?? m.slug} ${p?.code ?? ""} ${m.note ?? ""}`;
        },
        sorters: {
          date: (m) => m.createdAt,
          product: (m) => productBySlug.get(m.slug)?.name ?? m.slug,
          size: (m) => m.size,
          delta: (m) => m.delta,
          reason: (m) => a.stock.reasons[m.reason],
        },
      }),
    [stock.movements, productBySlug, a],
  );
  const log = useServerTable({
    source: logSource,
    prefix: "log.",
    defaults: { sort: { id: "date", desc: true } },
  });

  if (!can("stock")) return <NoAccess />;
  if (!stock.hydrated) return <LoadingRows />;

  const canAdjust = can("stock", "edit");
  const bySlug = new Map(products.map((p) => [p.slug, p]));

  const movementColumns: Column<StockMovement>[] = [
    {
      key: "date",
      header: a.common.date,
      sortable: true,
      cell: (m) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatDate(m.createdAt, locale)}
        </span>
      ),
    },
    {
      key: "product",
      header: a.stock.product,
      label: a.stock.product,
      sortable: true,
      cell: (m) => (
        <span className="font-semibold">
          {bySlug.get(m.slug)?.name ?? m.slug}
        </span>
      ),
    },
    {
      key: "size",
      label: a.stock.size,
      sortable: true,
      header: a.stock.size,
      cell: (m) =>
        m.color ? (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            {fmtSize(m.size)}
            <ColorTag color={m.color} className="text-muted-foreground" />
          </span>
        ) : (
          fmtSize(m.size)
        ),
    },
    {
      key: "delta",
      header: a.stock.change,
      label: a.stock.change,
      sortable: true,
      cell: (m) => (
        <span
          className={`font-bold tabular-nums ${m.delta > 0 ? "text-success" : "text-muted-foreground"}`}
          dir="ltr"
        >
          {m.delta > 0 ? `+${m.delta}` : m.delta}
        </span>
      ),
    },
    {
      key: "reason",
      label: a.stock.reason,
      sortable: true,
      header: a.stock.reason,
      cell: (m) => a.stock.reasons[m.reason],
    },
    {
      key: "note",
      header: a.common.notes,
      label: a.common.notes,
      hideBelow: "md",
      cell: (m) => (
        <span className="text-muted-foreground">{m.note || "—"}</span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (m) => (
        <RowActions
          onDelete={
            can("stock", "delete")
              ? () => stock.deleteMovement(m.id)
              : undefined
          }
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.stock}
        subtitle={a.stock.subtitle}
        actions={
          can("stock", "create") &&
          products.length > 0 && (
            <Button
              onClick={() =>
                setDraft({ mode: "receive", slug: "", size: null })
              }
            >
              <PackagePlus data-icon="inline-start" />
              {a.stock.addStock}
            </Button>
          )
        }
      />

      <FilterTabs
        label={a.nav.stock}
        value={view}
        onChange={setView}
        options={[
          { id: "stock", label: a.nav.stock, count: products.length },
          { id: "history", label: a.stock.movements, count: stock.movements.length },
        ]}
      />

      {view === "stock" ? (
        <>
          {/* Search first, then the stock-level chips. */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput value={table.query.search} onChange={table.setSearch} />
            <FilterChips
              value={filter}
              onChange={(value) => table.setFilter("level", value)}
              options={[
                { id: "all", label: a.common.all, count: levelCounts.all },
                { id: "low", label: a.stock.low, count: levelCounts.low },
                { id: "out", label: a.stock.out, count: levelCounts.out },
              ]}
            />
          </div>

          <Panel>
            <StockAccordion
              table={table}
              onAdjust={
                canAdjust
                  ? (p, size, color) =>
                      setDraft({ mode: "adjust", slug: p.slug, size, color })
                  : undefined
              }
              onReceive={
                can("stock", "create")
                  ? (p) =>
                      setDraft({ mode: "receive", slug: p.slug, size: null })
                  : undefined
              }
            />
          </Panel>
        </>
      ) : (
        <>
          <SearchInput
            value={log.query.search}
            onChange={log.setSearch}
            placeholder={a.orders.searchProduct}
          />
          <Panel
            title={a.stock.movements}
            action={
              can("stock", "delete") &&
              stock.movements.length > 0 && (
                <Button size="sm" variant="destructive" onClick={() => setClearing(true)}>
                  {a.stock.clearLog}
                </Button>
              )
            }
          >
            <DataTable
              table={log}
              columns={movementColumns}
              rowKey={(m) => m.id}
              empty={
                <EmptyRows
                  title={a.stock.movements}
                  description={a.stock.movementsEmpty}
                />
              }
            />
          </Panel>
        </>
      )}

      {draft?.mode === "receive" && (
        <ReceiveForm
          initialSlug={draft.slug}
          products={products}
          onClose={() => setDraft(null)}
        />
      )}

      {draft?.mode === "adjust" && (
        <StockForm
          draft={draft}
          onClose={() => setDraft(null)}
          products={products}
          onRemoveSize={
            can("stock", "delete")
              ? (slug, s) => {
                  setDraft(null);
                  setRemoving({ slug, size: s });
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={a.stock.removeSize}
        body={a.stock.removeSizeBody}
        confirmLabel={a.stock.removeSize}
        onConfirm={() => {
          const product = removing && bySlug.get(removing.slug);
          if (product && removing) {
            stock.removeSize(product, removing.size);
            logActivity({
              module: "stock",
              action: "delete",
              target: product.name,
              targetId: product.slug,
              note: `${a.stock.removeSize} · EU ${fmtSize(removing.size)}`,
            });
            toast.success(a.common.deleted);
          }
        }}
      />

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title={a.stock.clearLog}
        confirmLabel={a.stock.clearLog}
        onConfirm={stock.clearMovements}
      />
    </>
  );
}

/**
 * The stock list as an accordion: one item per product. Closed, a row shows
 * the product, every EU size with its pairs on hand, and the total; opened,
 * it shows each size's pairs per color (or the sizes alone for a product
 * without colors), each one a button that adjusts exactly that count.
 */
function StockAccordion({
  table,
  onAdjust,
  onReceive,
}: {
  table: ServerTable<Product>;
  onAdjust?: (product: Product, size: number, color?: string) => void;
  onReceive?: (product: Product) => void;
}) {
  const { a, size: fmtSize } = useAdminI18n();
  const { qtyOf, totalOf } = useStock();
  const { query, rows, pageCount } = table;

  const setSort = (sort: { id: string; desc: boolean } | null) =>
    table.setQuery({ sort });
  const sortedOf = (id: string) =>
    query.sort?.id === id ? (query.sort.desc ? ("desc" as const) : ("asc" as const)) : false;

  const levelOf = (q: number) => (q === 0 ? "out" : q <= LOW_STOCK ? "low" : "ok");
  /** Slugs of the products whose rows are open. */
  const [open, setOpen] = useState<string[]>([]);

  let body: React.ReactNode;
  if (table.initialLoading) {
    body = <LoadingRows />;
  } else if (rows.length === 0) {
    body = <EmptyRows />;
  } else {
    body = (
      <Accordion multiple value={open} onValueChange={(v) => setOpen(v as string[])}>
        {rows.map((p) => {
          const colors = colorsOf(p);
          const isOpen = open.includes(p.slug);
          return (
            <AccordionItem key={p.slug} value={p.slug} className="border-b last:border-b-0">
              {/* The trigger's header is stretched so every row shares the same columns. */}
              <div className="flex items-center gap-4 pe-4 hover:bg-muted/40 *:first:min-w-0 *:first:flex-1">
                <AccordionTrigger className={cn(ROW_GRID, "rounded-none py-3 ps-4 hover:no-underline **:data-[slot=accordion-trigger-icon]:hidden!")}>
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg border bg-card">
                      <Image
                        src={productImage(p)}
                        alt=""
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold">{p.name}</span>
                      <span className="block font-mono text-[10px] text-muted-foreground">
                        {p.code}
                      </span>
                      {colors.length > 0 && (
                        <span className="mt-1 flex items-center gap-0.5">
                          {colors.map((c) => (
                            <ColorDot key={c.id} color={c} className="size-2" />
                          ))}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="hidden min-w-0 flex-wrap gap-1 md:flex">
                    {p.sizes.map((s) => {
                      const q = qtyOf(p, s);
                      const level = levelOf(q);
                      return (
                        <span
                          key={s}
                          className={cn(
                            "inline-flex h-6 w-[4.5rem] shrink-0 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] tabular-nums",
                            level === "out" && "slash-soldout bg-card text-muted-foreground/60",
                            level === "low" && "border-amber-500/50 bg-amber-500/10",
                          )}
                        >
                          <span className="font-semibold">{fmtSize(s)}</span>
                          <span className="text-muted-foreground">·</span>
                          <span
                            className={cn(
                              "font-bold",
                              level === "low" && "text-amber-700 dark:text-amber-400",
                            )}
                          >
                            {q}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                  <span className="text-center text-sm font-extrabold tabular-nums">
                    {totalOf(p)}
                  </span>
                </AccordionTrigger>
                <span className={ACTIONS_CELL}>
                  {onReceive && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onReceive(p)}
                      aria-label={a.stock.addStock}
                    >
                      <PackagePlus data-icon="inline-start" />
                      <span className="hidden whitespace-nowrap xl:inline">
                        {a.stock.addStock}
                      </span>
                    </Button>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={p.name}
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpen((prev) =>
                        isOpen ? prev.filter((s) => s !== p.slug) : [...prev, p.slug],
                      )
                    }
                  >
                    <ChevronDown
                      className={cn("transition-transform", isOpen && "rotate-180")}
                    />
                  </Button>
                </span>
              </div>
              <AccordionContent className="bg-card px-4 pt-3 pb-4">
                {colors.length > 0 ? (
                  <SizeColorStock
                    product={p}
                    columns={2}
                    align="end"
                    className="bg-background"
                    onAdjust={onAdjust && ((size, color) => onAdjust(p, size, color))}
                  />
                ) : (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {p.sizes.map((s) => {
                      const q = qtyOf(p, s);
                      const level = levelOf(q);
                      return (
                        <Button
                          key={s}
                          variant="outline"
                          size="xs"
                          disabled={!onAdjust}
                          onClick={() => onAdjust?.(p, s)}
                          title={
                            level === "out" ? a.stock.out : level === "low" ? a.stock.low : undefined
                          }
                          className={cn(
                            "tabular-nums disabled:opacity-100",
                            level === "out" && "slash-soldout bg-card text-muted-foreground/60",
                            level === "low" &&
                              "border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20",
                          )}
                        >
                          <span className="font-semibold">EU {fmtSize(s)}</span>
                          <span className="text-muted-foreground">·</span>
                          <span
                            className={cn(
                              "font-bold",
                              level === "low" && "text-amber-700 dark:text-amber-400",
                            )}
                          >
                            {q}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    );
  }

  return (
    <div aria-busy={table.loading} className="overflow-hidden rounded-lg border text-xs">
      <div className="flex items-center gap-4 border-b bg-card py-2 pe-4 font-semibold text-muted-foreground">
        <div className={cn(ROW_GRID, "min-w-0 flex-1 ps-4")}>
          <span className="min-w-0">
            <SortMenu title={a.stock.product} sorted={sortedOf("product")} onSort={(desc) => setSort(desc === null ? null : { id: "product", desc })} />
          </span>
          <span className="hidden md:block">
            {a.stock.size} · {a.stock.onHand}
          </span>
          <span className="flex justify-center">
            <SortMenu title={a.stock.totalPairs} sorted={sortedOf("total")} onSort={(desc) => setSort(desc === null ? null : { id: "total", desc })} />
          </span>
        </div>
        <span className={cn(ACTIONS_CELL, "whitespace-nowrap")}>{a.common.actions}</span>
      </div>
      <div className={cn("transition-opacity", table.loading && !table.initialLoading && "opacity-60")}>
        {body}
      </div>
      <DataTablePagination
        server={table}
        canPrevious={query.page > 0}
        canNext={query.page < pageCount - 1}
        onPage={(page) => table.setQuery({ page })}
        onPageSize={(pageSize) => table.setQuery({ pageSize })}
        selectedCount={0}
      />
    </div>
  );
}

/**
 * Receiving stock, one step after the other: pick the product, then the
 * color the pairs came in (one of the product's colors), then type the pairs
 * to add for each EU size. A product without colors skips the color step.
 * Every field starts empty.
 */
function ReceiveForm({
  initialSlug,
  products,
  onClose,
}: {
  initialSlug: string;
  products: Product[];
  onClose: () => void;
}) {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const { qtyOf, applyStock } = useStock();
  const { brands, nameOf: brandName } = useBrands();
  const { categories, labelOf: categoryLabel } = useCategories();

  // Dropdowns that narrow the product search.
  const [brandFilter, setBrandFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");

  const [slug, setSlug] = useState(initialSlug);
  const product = products.find((p) => p.slug === slug);
  /** Colors the product is stocked in; one must be picked when there are any. */
  const colors = product ? colorsOf(product) : [];
  const [colorId, setColorId] = useState<string | null>(null);
  const color = colors.find((c) => c.id === colorId) ?? null;
  /** Pairs to add per EU size, as typed; empty means none. */
  const [counts, setCounts] = useState<Record<number, string>>({});
  /** Extra EU sizes added here (half sizes, or outside 35–48). */
  const [extraSizes, setExtraSizes] = useState<number[]>([]);
  const [reason, setReason] = useState<StockReason>("restock");
  const [note, setNote] = useState("");

  /** Sizes can be filled in once the color is known (or the product has none). */
  const ready = product !== undefined && (colors.length === 0 || color !== null);
  /** Pairs on hand of one size, in the chosen color when there is one. */
  const onHandOf = (s: number) =>
    product && product.sizes.includes(s) ? qtyOf(product, s, color?.id) : 0;
  const addOf = (s: number) => {
    const n = parseInt(counts[s] ?? "", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  // Every standard size, plus any odd size the product carries or that was added here.
  const sizes = product
    ? [...new Set([...ALL_SIZES, ...product.sizes, ...extraSizes])].sort((x, y) => x - y)
    : [];
  const totalAdd = sizes.reduce((sum, s) => sum + addOf(s), 0);

  const pickProduct = (v: string | null) => {
    const picked = v ? products.find((p) => p.slug === v) : undefined;
    if (!picked || picked.slug === slug) return;
    setSlug(picked.slug);
    setColorId(null);
    setCounts({});
    setExtraSizes([]);
  };

  const submit = () => {
    if (!product) {
      toast.error(a.stock.pickProduct);
      return;
    }
    if (colors.length > 0 && !color) {
      toast.error(a.colors.pickColor);
      return;
    }
    if (totalAdd === 0) {
      toast.error(a.stock.enterQty);
      return;
    }
    const filled = sizes.filter((s) => addOf(s) > 0);
    applyStock(
      filled.map((s) => ({
        product,
        size: s,
        color: color?.id,
        qty: onHandOf(s) + addOf(s),
        reason,
        note: note.trim(),
      })),
    );
    logActivity({
      module: "stock",
      action: "stock",
      target: product.name,
      targetId: product.slug,
      to: `+${totalAdd}`,
      note: [
        ...(color ? [colorName(color, locale)] : []),
        ...filled.map((s) => `EU ${fmtSize(s)} +${addOf(s)}`),
      ].join(" · "),
    });
    toast.success(a.common.saved);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={a.stock.addStock}
      onSubmit={submit}
      className="sm:w-[70vw] sm:max-w-[70vw]"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectInput
          label={a.products.brand}
          value={brandFilter}
          onChange={setBrandFilter}
          options={[
            { value: "all", label: a.common.all },
            ...brands.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
        <SelectInput
          label={a.products.category}
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "all", label: a.common.all },
            ...categories.map((c) => ({ value: c.id, label: c.label[locale] })),
          ]}
        />
        <SelectInput
          label={a.products.gender}
          value={genderFilter}
          onChange={setGenderFilter}
          options={[
            { value: "all", label: a.common.all },
            ...GENDERS.map((g) => ({ value: g, label: a.products.genders[g] })),
          ]}
        />
      </div>

      <Field label={a.stock.product}>
        <ComboboxField
          value={slug || null}
          onValueChange={pickProduct}
          placeholder={a.stock.pickProduct}
          options={products
            .filter(
              (p) =>
                // The picked product stays listed so the field can still show it.
                p.slug === slug ||
                ((brandFilter === "all" || p.brand === brandFilter) &&
                  (categoryFilter === "all" || p.category === categoryFilter) &&
                  (genderFilter === "all" || p.gender === genderFilter)),
            )
            .map((p) => ({
              value: p.slug,
              label: p.name,
              description: `${p.code} · ${brandName(p.brand)} · ${categoryLabel(p.category, locale)} · ${a.products.genders[p.gender]}`,
              keywords: `${p.code} ${brandName(p.brand)} ${categoryLabel(p.category, locale)}`,
              icon: (
                <span className="relative block size-7 shrink-0 overflow-hidden rounded-md border bg-card">
                  <Image
                    src={productImage(p)}
                    alt=""
                    fill
                    sizes="28px"
                    className="object-cover"
                  />
                </span>
              ),
            }))}
          aria-label={a.stock.product}
        />
      </Field>

      {product && (
        <>
          <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-md border bg-card">
              <Image
                src={productImage(product)}
                alt=""
                fill
                sizes="48px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold">{product.name}</div>
              <div className="font-mono text-[11px] text-muted-foreground">
                {product.code}
              </div>
            </div>
            {ready && totalAdd > 0 && (
              <span className="text-sm font-extrabold text-success tabular-nums" dir="ltr">
                +{totalAdd}
              </span>
            )}
          </div>

          {colors.length > 0 && (
            <Field label={a.colors.pickColor}>
              <div className="flex flex-wrap gap-1.5">
                {colors.map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    size="sm"
                    variant={colorId === c.id ? "default" : "outline"}
                    aria-pressed={colorId === c.id}
                    onClick={() => setColorId(c.id)}
                  >
                    <ColorDot color={c} />
                    {colorName(c, locale)}
                  </Button>
                ))}
              </div>
            </Field>
          )}
        </>
      )}

      {product && ready && (
        <Field label={color ? a.stock.sizeCountsReceive : a.stock.qty}>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
            {sizes.map((s) => {
              const onHand = onHandOf(s);
              const add = addOf(s);
              return (
                <label
                  key={s}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5",
                    add > 0 && "border-success/50 bg-success/5",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-bold">
                      EU {fmtSize(s)}
                      {!product.sizes.includes(s) && (
                        <span className="text-muted-foreground"> +</span>
                      )}
                    </span>
                    <span className="block text-[10px] text-muted-foreground tabular-nums whitespace-nowrap">
                      {a.stock.onHand} {onHand}
                      {add > 0 && (
                        <>
                          {" → "}
                          <span className="font-bold text-foreground">{onHand + add}</span>
                        </>
                      )}
                    </span>
                  </span>
                  <Input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    placeholder="0"
                    aria-label={
                      color ? `EU ${fmtSize(s)} · ${colorName(color, locale)}` : `EU ${fmtSize(s)}`
                    }
                    value={counts[s] ?? ""}
                    onChange={(e) => {
                      const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
                      setCounts((prev) => ({ ...prev, [s]: digits }));
                    }}
                    className="h-8 w-14 text-center tabular-nums"
                  />
                </label>
              );
            })}
            <AddSizeControl
              variant="row"
              taken={sizes}
              onAdd={(s) => setExtraSizes((prev) => [...prev, s])}
            />
          </div>
        </Field>
      )}

      <SelectInput
        label={a.stock.reason}
        value={reason}
        onChange={setReason}
        options={RECEIVE_REASONS.map((r) => ({ value: r, label: a.stock.reasons[r] }))}
      />
      <TextInput
        label={`${a.common.notes} (${a.common.optional})`}
        value={note}
        onChange={setNote}
      />
      <Alert>
        <Info />
        <AlertDescription className="text-xs">{a.stock.receiveHint}</AlertDescription>
      </Alert>
    </FormDialog>
  );
}

/** Mounted only while open, so its fields initialise straight from `draft`. */
function StockForm({
  draft,
  products,
  onClose,
  onRemoveSize,
}: {
  draft: Draft;
  products: Product[];
  onClose: () => void;
  onRemoveSize?: (slug: string, size: number) => void;
}) {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const { qtyOf, setQty, applyStock, addColors } = useStock();
  const receiving = draft.mode === "receive";

  const [slug, setSlug] = useState(draft.slug);
  const product = products.find((p) => p.slug === slug) ?? products[0];
  const [size, setSize] = useState<number>(
    draft.size ?? product.sizes[0] ?? 42,
  );
  /** Colors the product is already stocked in; they can't be removed here. */
  const saved = colorsOf(product);
  /** Colors added in this dialog, saved on the product together with the stock. */
  const [added, setAdded] = useState<ProductColor[]>([]);
  const colors = [...saved, ...added];
  // A product without colors opens with the color picker, so its pairs can be split by color.
  const [pickingColors, setPickingColors] = useState(saved.length === 0);

  /** Pairs on hand of one color (or of the whole size without one); 0 for a size the product doesn't have yet. */
  const onHandOf = (p: Product, s: number, colorId?: string) =>
    p.sizes.includes(s) ? qtyOf(p, s, colorId) : 0;
  /**
   * Pairs on hand of one color, counting colors still being added: the first
   * color given to a product without colors takes over the pairs it has.
   */
  const colorOnHand = (
    p: Product,
    s: number,
    all: ProductColor[],
    colorId: string,
  ) => {
    const own = colorsOf(p);
    if (own.some((c) => c.id === colorId)) return onHandOf(p, s, colorId);
    return own.length === 0 && all[0]?.id === colorId ? onHandOf(p, s) : 0;
  };
  /**
   * Products stocked in colors are counted every color of the size at once:
   * the new count of each color when adjusting, the pairs to add when receiving.
   */
  const countsFor = (p: Product, s: number, all: ProductColor[]) =>
    Object.fromEntries(
      all.map((c) => [c.id, receiving ? 0 : colorOnHand(p, s, all, c.id)]),
    );
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    countsFor(product, size, saved),
  );
  const currentOf = (colorId: string) =>
    colorOnHand(product, size, colors, colorId);
  const nextOf = (colorId: string) =>
    receiving
      ? currentOf(colorId) + (counts[colorId] ?? 0)
      : (counts[colorId] ?? 0);

  const current = onHandOf(product, size);
  const [qty, setQtyValue] = useState(receiving ? 1 : current);

  const changeColors = (next: ProductColor[]) => {
    const savedIds = new Set(saved.map((c) => c.id));
    const nextAdded = next.filter((c) => !savedIds.has(c.id));
    const all = [...saved, ...nextAdded];
    setAdded(nextAdded);
    setCounts((prev) => {
      const out = { ...prev };
      for (const c of nextAdded) {
        if (c.id in out) continue;
        out[c.id] =
          receiving && saved.length === 0 && all[0].id === c.id
            ? qty
            : receiving
              ? 0
              : colorOnHand(product, size, all, c.id);
      }
      return out;
    });
  };
  const [reason, setReason] = useState<StockReason>(
    receiving ? "restock" : "correction",
  );
  const [note, setNote] = useState("");
  // Adjusting: Save stays off until something is changed.
  const { dirty } = useDirty({ slug, size, added, counts, qty, reason, note });

  const sizeOptions = receiving ? ALL_SIZES : product.sizes;
  const next =
    colors.length > 0
      ? colors.reduce((sum, c) => sum + nextOf(c.id), 0)
      : receiving
        ? current + qty
        : qty;

  const submit = () => {
    if (colors.length > 0) {
      if (receiving && next === current) {
        toast.error(a.stock.enterQty);
        return;
      }
      // New colors go on the product first, so the counts below land on them.
      const target = added.length > 0 ? addColors(product, added) : product;
      if (added.length > 0) {
        logActivity({
          module: "products",
          action: "update",
          target: product.name,
          targetId: product.slug,
          note: `${a.colors.add}: ${added.map((c) => colorName(c, locale)).join(", ")}`,
        });
      }
      applyStock(
        colors.map((c) => ({
          product: target,
          size,
          color: c.id,
          qty: nextOf(c.id),
          reason,
          note: note.trim(),
        })),
      );
    } else {
      setQty(product, size, next, reason, note.trim());
    }
    if (next !== current) {
      const changed = colors
        .filter((c) => nextOf(c.id) !== currentOf(c.id))
        .map((c) => `${colorName(c, locale)} ${currentOf(c.id)}→${nextOf(c.id)}`);
      logActivity({
        module: "stock",
        action: "stock",
        target: product.name,
        targetId: product.slug,
        from: String(current),
        to: String(next),
        note: [`EU ${fmtSize(size)}`, ...changed].join(" · "),
      });
    }
    toast.success(a.common.saved);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={draft.mode === "receive" ? a.stock.addStock : a.stock.adjust}
      onSubmit={submit}
      submitDisabled={!receiving && !dirty}
      onDelete={
        draft.mode === "adjust" && onRemoveSize
          ? () => onRemoveSize(product.slug, size)
          : undefined
      }
    >
      <div className="flex items-center gap-3 rounded-lg border bg-card p-3">
        <div className="relative size-12 rounded-md overflow-hidden border bg-card shrink-0">
          <Image
            src={productImage(product)}
            alt=""
            fill
            sizes="48px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate">{product.name}</div>
          <div className="text-[11px] text-muted-foreground">
            EU {fmtSize(size)}
            {" · "}
            {a.stock.onHand}:{" "}
            <span className="font-bold text-foreground tabular-nums">
              {current}
            </span>
            {" → "}
            <span className="font-bold text-foreground tabular-nums">
              {next}
            </span>
          </div>
        </div>
      </div>

      {receiving && (
        <Field label={a.stock.product}>
          <ComboboxField
            value={slug || null}
            onValueChange={(v) => {
              const picked = v ? products.find((p) => p.slug === v) : undefined;
              if (!picked) return;
              setSlug(picked.slug);
              setAdded([]);
              setPickingColors(colorsOf(picked).length === 0);
              setCounts(countsFor(picked, size, colorsOf(picked)));
            }}
            options={products.map((p) => ({
              value: p.slug,
              label: `${p.name} · ${p.code}`,
              keywords: p.code,
              group: p.gender,
            }))}
            facet={{
              label: a.products.gender,
              options: GENDERS.map((g) => ({ value: g, label: a.products.genders[g] })),
            }}
            aria-label={a.stock.product}
          />
        </Field>
      )}

      <div className={cn("grid gap-3", colors.length === 0 && "grid-cols-2")}>
        <SelectInput
          label={a.stock.size}
          value={size}
          onChange={(v) => {
            setSize(v);
            if (!receiving) {
              setQtyValue(onHandOf(product, v));
              setCounts(countsFor(product, v, colors));
            }
          }}
          options={sizeOptions.map((s) => ({
            value: s,
            label: product.sizes.includes(s) ? fmtSize(s) : `${fmtSize(s)} +`,
          }))}
        />
        {colors.length === 0 && (
          <NumberInput
            label={receiving ? a.stock.qty : a.stock.newQty}
            value={qty}
            onChange={setQtyValue}
            min={receiving ? 1 : 0}
            suffix={a.common.pairs}
            required
          />
        )}
      </div>

      {colors.length > 0 && (
        <Field
          label={receiving ? a.stock.colorCountsReceive : a.stock.colorCountsAdjust}
        >
          <div className="divide-y rounded-lg border">
            {colors.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-3 py-2">
                <ColorDot color={c} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {colorName(c, locale)}
                </span>
                <span className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
                  {a.stock.onHand} {currentOf(c.id)}
                  {nextOf(c.id) !== currentOf(c.id) && (
                    <>
                      {" → "}
                      <span className="font-bold text-foreground">{nextOf(c.id)}</span>
                    </>
                  )}
                </span>
                <Input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  autoFocus={draft.color === c.id}
                  aria-label={`EU ${fmtSize(size)} · ${colorName(c, locale)}`}
                  value={String(counts[c.id] ?? 0)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
                    const n = digits === "" ? 0 : parseInt(digits, 10);
                    setCounts((prev) => ({ ...prev, [c.id]: n }));
                  }}
                  className="h-8 w-20 text-center tabular-nums"
                />
              </div>
            ))}
          </div>
        </Field>
      )}

      {pickingColors ? (
        <div className="rounded-lg border p-3">
          <ProductColorsField
            value={colors}
            onChange={changeColors}
            locked={saved.map((c) => c.id)}
          />
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setPickingColors(true)}
        >
          <Plus data-icon="inline-start" />
          {a.colors.add}
        </Button>
      )}

      <SelectInput
        label={a.stock.reason}
        value={reason}
        onChange={setReason}
        options={(receiving ? RECEIVE_REASONS : reasons).map((r) => ({ value: r, label: a.stock.reasons[r] }))}
      />
      <TextInput
        label={`${a.common.notes} (${a.common.optional})`}
        value={note}
        onChange={setNote}
      />
      {draft.mode === "receive" && (
        <Alert>
          <Info />
          <AlertDescription className="text-xs">
            {a.stock.receiveHint}
          </AlertDescription>
        </Alert>
      )}
    </FormDialog>
  );
}
