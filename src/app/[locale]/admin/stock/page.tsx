"use client";

import { Info, MapPin, PackagePlus } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import { branchLabel } from "@/components/admin/sale-history";
import {
  ConfirmDialog,
  EmptyRows,
  FilterChips,
  FormDialog,
  LoadingRows,
  NoAccess,
  NumberInput,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  SelectInput,
  StatCard,
  TextInput,
  Toolbar,
} from "@/components/admin/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { productImage, type Product } from "@/data/products";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_BRANCH_ID,
  LOW_STOCK,
  logActivity,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import type { StockMovement, StockReason } from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

type Filter = "all" | "low" | "out";
type Draft = {
  mode: "receive" | "adjust";
  slug: string;
  size: number | null;
  branchId: string;
};

const ALL_SIZES = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];
const reasons: StockReason[] = [
  "restock",
  "sale",
  "return",
  "damage",
  "correction",
];

export default function StockPage() {
  const { a, locale, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { products } = useSeller();
  const stock = useStock();
  const { qtyOf, qtyOfBranch, totalOf, totalOfBranch } = stock;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<{
    slug: string;
    size: number;
  } | null>(null);
  const [clearing, setClearing] = useState(false);

  const [branchFilter, setBranchFilter] = useState<string>("all");

  const getSizeQty = (p: Product, s: number) =>
    branchFilter === "all" ? qtyOf(p, s) : qtyOfBranch(p, s, branchFilter);

  const getProductTotal = (p: Product) =>
    branchFilter === "all" ? totalOf(p) : totalOfBranch(p, branchFilter);

  const summary = useMemo(() => {
    let pairs = 0;
    let low = 0;
    let out = 0;
    for (const p of products) {
      for (const s of p.sizes) {
        const q =
          branchFilter === "all"
            ? qtyOf(p, s)
            : qtyOfBranch(p, s, branchFilter);
        pairs += q;
        if (q === 0) out++;
        else if (q <= LOW_STOCK) low++;
      }
    }
    return { pairs, low, out };
  }, [products, branchFilter, qtyOf, qtyOfBranch]);

  const source = useMemo(
    () =>
      createLocalSource(products, {
        searchText: (p) => `${p.name} ${p.code}`,
        filters: {
          level: (p, value) => {
            const read = (s: number) =>
              branchFilter === "all"
                ? qtyOf(p, s)
                : qtyOfBranch(p, s, branchFilter);
            return value === "low"
              ? p.sizes.some((s) => read(s) > 0 && read(s) <= LOW_STOCK)
              : value === "out"
                ? p.sizes.some((s) => read(s) === 0)
                : true;
          },
        },
        sorters: {
          product: (p) => p.name,
          total: (p) =>
            branchFilter === "all"
              ? totalOf(p)
              : totalOfBranch(p, branchFilter),
        },
      }),
    [products, branchFilter, qtyOf, qtyOfBranch, totalOf, totalOfBranch],
  );
  const table = useServerTable({ source, filterKeys: ["level"] });
  const filter = (table.query.filters.level ?? "all") as Filter;

  const productBySlug = useMemo(
    () => new Map(products.map((p) => [p.slug, p])),
    [products],
  );
  const visibleMovements = useMemo(
    () =>
      branchFilter === "all"
        ? stock.movements
        : stock.movements.filter(
            (m) => (m.branchId ?? DEFAULT_BRANCH_ID) === branchFilter,
          ),
    [stock.movements, branchFilter],
  );
  const logSource = useMemo(
    () =>
      createLocalSource(visibleMovements, {
        sorters: {
          date: (m) => m.createdAt,
          product: (m) => productBySlug.get(m.slug)?.name ?? m.slug,
          branch: (m) =>
            branchLabel(
              m.branchId ?? DEFAULT_BRANCH_ID,
              m.branchId ?? "",
              locale,
            ),
          size: (m) => m.size,
          delta: (m) => m.delta,
          reason: (m) => a.stock.reasons[m.reason],
        },
      }),
    [visibleMovements, productBySlug, locale, a],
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
  const activeBranchForDraft =
    branchFilter === "all" ? DEFAULT_BRANCH_ID : branchFilter;

  const columns: Column<Product>[] = [
    {
      key: "product",
      header: a.stock.product,
      sortable: true,
      cell: (p) => (
        <div className="flex items-center gap-3 min-w-[160px]">
          <div className="relative size-10 rounded-lg overflow-hidden border bg-muted shrink-0">
            <Image
              src={productImage(p)}
              alt=""
              fill
              sizes="40px"
              className="object-contain p-1"
            />
          </div>
          <div className="min-w-0">
            <div className="font-bold truncate">{p.name}</div>
            <div className="text-[10px] text-muted-foreground font-mono">
              {p.code}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "sizes",
      header: `${a.stock.size} · ${a.stock.onHand}`,
      label: a.stock.size,
      cell: (p) => (
        <div className="flex flex-wrap gap-1.5 min-w-[220px]">
          {p.sizes.map((s) => {
            const q = getSizeQty(p, s);
            const state = q === 0 ? "out" : q <= LOW_STOCK ? "low" : "ok";
            return (
              <Button
                key={s}
                variant="outline"
                size="xs"
                disabled={!canAdjust}
                onClick={() =>
                  setDraft({
                    mode: "adjust",
                    slug: p.slug,
                    size: s,
                    branchId: activeBranchForDraft,
                  })
                }
                title={
                  state === "out"
                    ? a.stock.out
                    : state === "low"
                      ? a.stock.low
                      : undefined
                }
                className={cn(
                  "tabular-nums disabled:opacity-100",
                  state === "out" &&
                    "slash-soldout text-muted-foreground/60 bg-muted/40",
                  state === "low" &&
                    "border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20",
                )}
              >
                <span className="font-semibold">{fmtSize(s)}</span>
                <span className="text-muted-foreground">·</span>
                <span
                  className={
                    state === "low"
                      ? "font-bold text-amber-700 dark:text-amber-400"
                      : "font-bold"
                  }
                >
                  {q}
                </span>
              </Button>
            );
          })}
        </div>
      ),
    },
    {
      key: "total",
      header: a.stock.totalPairs,
      label: a.stock.totalPairs,
      sortable: true,
      cell: (p) => (
        <span className="font-extrabold tabular-nums">
          {getProductTotal(p)}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (p) =>
        can("stock", "create") && (
          <RowActions>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setDraft({
                  mode: "receive",
                  slug: p.slug,
                  size: null,
                  branchId: activeBranchForDraft,
                })
              }
            >
              <PackagePlus data-icon="inline-start" />
              <span className="hidden xl:inline whitespace-nowrap">
                {a.stock.addStock}
              </span>
            </Button>
          </RowActions>
        ),
    },
  ];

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
      key: "branch",
      header: a.stock.branch,
      label: a.stock.branch,
      sortable: true,
      hideBelow: "sm",
      cell: (m) => (
        <Badge
          variant="outline"
          className="gap-1 font-normal whitespace-nowrap"
        >
          <MapPin className="size-3 text-muted-foreground" />
          {branchLabel(
            m.branchId ?? DEFAULT_BRANCH_ID,
            m.branchId ?? "",
            locale,
          )}
        </Badge>
      ),
    },
    {
      key: "size",
      label: a.stock.size,
      sortable: true,
      header: a.stock.size,
      cell: (m) => fmtSize(m.size),
    },
    {
      key: "delta",
      header: a.stock.change,
      label: a.stock.change,
      sortable: true,
      cell: (m) => (
        <span
          className={`font-bold tabular-nums ${m.delta > 0 ? "text-success" : "text-destructive"}`}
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
                setDraft({
                  mode: "receive",
                  slug: products[0].slug,
                  size: null,
                  branchId: activeBranchForDraft,
                })
              }
            >
              <PackagePlus data-icon="inline-start" />
              {a.stock.addStock}
            </Button>
          )
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label={a.stock.totalPairs}
          value={summary.pairs}
          hint={
            branchFilter === "all"
              ? a.stock.allBranches
              : branchLabel(branchFilter, branchFilter, locale)
          }
        />
        <StatCard
          label={a.stock.lowSizes}
          value={summary.low}
          hint={`≤ ${LOW_STOCK} ${a.common.pairs}`}
        />
        <StatCard label={a.stock.outSizes} value={summary.out} />
      </div>

      <div className="flex-col flex gap-5">
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("level", value)}
          options={[
            { id: "all", label: a.common.all },
            { id: "low", label: a.stock.low },
            { id: "out", label: a.stock.out },
          ]}
        />
        <div className="flex flex-wrap flex-row-reverse justify-between gap-2 w-full  ">
          <Select
            items={[
              {
                value: "all",
                label: `${a.stock.branch}: ${a.stock.allBranches}`,
              },
              ...site.branches.map((b) => ({
                value: b.id,
                label: b.name[locale],
              })),
            ]}
            value={branchFilter}
            onValueChange={(v) => v && setBranchFilter(v)}
          >
            <SelectTrigger
              aria-label={a.stock.branch}
              className="min-w-44 bg-card"
            >
              <MapPin className="size-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.stock.branch}: {a.stock.allBranches}
              </SelectItem>
              {site.branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name[locale]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SearchInput value={table.query.search} onChange={table.setSearch} />
        </div>
      </div>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(p) => p.slug} />
      </Panel>

      <Panel
        title={a.stock.movements}
        action={
          can("stock", "delete") &&
          stock.movements.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setClearing(true)}>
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

      {draft && (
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
  const { qtyOfBranch, setQty } = useStock();

  const [slug, setSlug] = useState(draft.slug);
  const [branchId, setBranchId] = useState(draft.branchId);
  const product = products.find((p) => p.slug === slug) ?? products[0];
  const [size, setSize] = useState<number>(
    draft.size ?? product.sizes[0] ?? 42,
  );
  const current = product.sizes.includes(size)
    ? qtyOfBranch(product, size, branchId)
    : 0;
  const [qty, setQtyValue] = useState(draft.mode === "receive" ? 1 : current);
  const [reason, setReason] = useState<StockReason>(
    draft.mode === "receive" ? "restock" : "correction",
  );
  const [note, setNote] = useState("");

  const sizeOptions = draft.mode === "receive" ? ALL_SIZES : product.sizes;
  const next = draft.mode === "receive" ? current + qty : qty;

  const submit = () => {
    setQty(product, size, next, reason, note.trim(), branchId);
    if (next !== current) {
      logActivity({
        module: "stock",
        action: "stock",
        target: product.name,
        targetId: product.slug,
        branchId,
        from: String(current),
        to: String(next),
        note: `EU ${fmtSize(size)}`,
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
      onDelete={
        draft.mode === "adjust" && onRemoveSize
          ? () => onRemoveSize(product.slug, size)
          : undefined
      }
    >
      <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
        <div className="relative size-12 rounded-md overflow-hidden bg-muted shrink-0">
          <Image
            src={productImage(product)}
            alt=""
            fill
            sizes="48px"
            className="object-contain p-1"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate">{product.name}</div>
          <div className="text-[11px] text-muted-foreground">
            {branchLabel(branchId, branchId, locale)} · {a.stock.onHand}:{" "}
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

      <SelectInput
        label={a.stock.branch}
        value={branchId}
        onChange={(nextBranch) => {
          setBranchId(nextBranch);
          if (draft.mode === "adjust") {
            setQtyValue(qtyOfBranch(product, size, nextBranch));
          }
        }}
        options={site.branches.map((b) => ({
          value: b.id,
          label: b.name[locale],
        }))}
      />

      {draft.mode === "receive" && (
        <SelectInput
          label={a.stock.product}
          value={slug}
          onChange={(v) => setSlug(v)}
          options={products.map((p) => ({
            value: p.slug,
            label: `${p.name} · ${p.code}`,
          }))}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        <SelectInput
          label={a.stock.size}
          value={size}
          onChange={(v) => {
            setSize(v);
            if (draft.mode === "adjust")
              setQtyValue(qtyOfBranch(product, v, branchId));
          }}
          options={sizeOptions.map((s) => ({
            value: s,
            label: product.sizes.includes(s) ? fmtSize(s) : `${fmtSize(s)} +`,
          }))}
        />
        <NumberInput
          label={draft.mode === "receive" ? a.stock.qty : a.stock.newQty}
          value={qty}
          onChange={setQtyValue}
          min={draft.mode === "receive" ? 1 : 0}
          suffix={a.common.pairs}
          required
        />
      </div>

      <SelectInput
        label={a.stock.reason}
        value={reason}
        onChange={setReason}
        options={reasons.map((r) => ({ value: r, label: a.stock.reasons[r] }))}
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
