"use client";

import {
  MapPin,
  Printer,
  ReceiptText,
  RotateCcw,
  Tag,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import {
  ConfirmDialog,
  EmptyRows,
  FilterRow,
  FilterTabs,
  IconAction,
  Panel,
  RowActions,
  SearchInput,
  StatCard,
  StatusBadge,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSales, useSession, useStock } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { saleStatusTone } from "@/lib/admin/tones";
import {
  saleCatalogSubtotal,
  saleHasCustomPrice,
  salePairs,
  saleSubtotal,
  saleTotal,
  type PaymentMethod,
  type Sale,
  type SaleStatus,
} from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";

const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

export function branchLabel(branchId: string, fallback: string, locale: Locale) {
  return site.branches.find((b) => b.id === branchId)?.name[locale] ?? fallback;
}

export function SaleHistory() {
  const { a, locale, price } = useAdminI18n();
  const { can } = useSession();
  const sales = useSales();
  const { products } = useSeller();
  const { applyStock } = useStock();

  const [viewing, setViewing] = useState<Sale | null>(null);
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const canEdit = can("sale", "edit");
  const canDelete = can("sale", "delete");

  const kpis = useMemo(() => {
    const completed = sales.items.filter((s) => s.status === "completed");
    return {
      revenue: completed.reduce((sum, s) => sum + saleTotal(s), 0),
      count: completed.length,
      pairs: completed.reduce((sum, s) => sum + salePairs(s), 0),
      customCount: completed.filter((s) => saleHasCustomPrice(s) || s.discount > 0).length,
    };
  }, [sales.items]);

  const source = useMemo(
    () =>
      createLocalSource(sales.items, {
        searchText: (s) =>
          `#S-${s.number} S-${s.number} ${s.number} ${s.branchName} ${branchLabel(s.branchId, s.branchName, locale)} ${s.customerName} ${s.customerPhone ?? ""} ${s.staffName} ${s.items.map((i) => `${i.code} ${i.name}`).join(" ")}`,
        filters: {
          status: (s, value) => s.status === value,
          branch: (s, value) => s.branchId === value,
          payment: (s, value) => s.paymentMethod === value,
        },
        sorters: {
          number: (s) => s.number,
          branch: (s) => branchLabel(s.branchId, s.branchName, locale),
          customer: (s) => s.customerName || a.sale.walkIn,
          total: (s) => saleTotal(s),
          payment: (s) => s.paymentMethod,
          status: (s) => (s.status === "completed" ? 0 : 1),
        },
      }),
    [sales.items, locale, a.sale.walkIn],
  );

  const table = useServerTable({
    source,
    prefix: "h.",
    filterKeys: ["status", "branch", "payment"],
    defaults: { sort: { id: "number", desc: true } },
  });

  const statusFilter = (table.query.filters.status ?? "all") as SaleStatus | "all";
  const branchFilter = table.query.filters.branch ?? "all";
  const paymentFilter = table.query.filters.payment ?? "all";
  const filtersActive =
    branchFilter !== "all" || paymentFilter !== "all" || table.query.search.trim() !== "";

  const handleVoidSale = (sale: Sale) => {
    if (sale.status === "voided") return;
    sales.update(sale.id, { status: "voided" });
    logActivity({ module: "sale", action: "void", target: `#S-${sale.number}`, targetId: sale.id });

    // Restore sold quantities back into the branch's stock
    applyStock(
      sale.items.flatMap((item) => {
        const product = products.find((p) => p.slug === item.slug);
        return product
          ? [
              {
                product,
                size: item.size,
                branchId: sale.branchId,
                delta: item.qty,
                reason: "return" as const,
                note: `Void #S-${sale.number}`,
              },
            ]
          : [];
      }),
    );

    toast.success(a.sale.voidedDone);
    if (viewing?.id === sale.id) {
      setViewing({ ...sale, status: "voided" });
    }
  };

  const columns: Column<Sale>[] = [
    {
      key: "number",
      header: a.sale.saleNumber,
      sortable: true,
      cell: (s) => (
        <div>
          <div className="font-bold font-mono" dir="ltr">
            #S-{s.number}
          </div>
          <div className="text-[10px] text-muted-foreground whitespace-nowrap">
            {formatDate(s.createdAt, locale)}
          </div>
        </div>
      ),
    },
    {
      key: "branch",
      header: a.sale.branch,
      label: a.sale.branch,
      sortable: true,
      cell: (s) => (
        <Badge variant="outline" className="gap-1 font-medium whitespace-nowrap">
          <MapPin className="size-3 text-muted-foreground" />
          {branchLabel(s.branchId, s.branchName, locale)}
        </Badge>
      ),
    },
    {
      key: "customer",
      header: a.sale.customer,
      label: a.sale.customer,
      sortable: true,
      hideBelow: "md",
      cell: (s) => (
        <div className="min-w-[110px]">
          <div className="font-medium truncate">
            {s.customerName || a.sale.walkIn}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">
            {a.sale.cashier}: {s.staffName}
          </div>
        </div>
      ),
    },
    {
      key: "payment",
      header: a.sale.paymentMethod,
      label: a.sale.paymentMethod,
      sortable: true,
      hideBelow: "md",
      cell: (s) => (
        <span className="text-muted-foreground whitespace-nowrap">
          {a.sale.payments[s.paymentMethod]}
        </span>
      ),
    },
    {
      key: "total",
      header: a.sale.total,
      label: a.sale.total,
      sortable: true,
      cell: (s) => {
        const isCustom = saleHasCustomPrice(s) || s.discount > 0;
        const catalogSum = saleCatalogSubtotal(s);
        const finalSum = saleTotal(s);
        return (
          <div className="whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span className="font-bold tabular-nums">{price(finalSum)}</span>
              {isCustom && (
                <Badge
                  variant="outline"
                  className="h-4 border-amber-500/40 bg-amber-500/10 px-1 text-[9px] text-amber-700 dark:text-amber-400"
                >
                  <Tag className="size-2.5" />
                  {a.sale.priceModified}
                </Badge>
              )}
            </div>
            {isCustom && catalogSum !== finalSum && (
              <div className="text-[10px] text-muted-foreground line-through tabular-nums">
                {price(catalogSum)}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: a.common.status,
      label: a.common.status,
      sortable: true,
      cell: (s) => (
        <StatusBadge tone={saleStatusTone[s.status]}>
          {a.sale.statuses[s.status]}
        </StatusBadge>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (s) => (
        <RowActions
          onDelete={canDelete ? () => setDeleting(s.id) : undefined}
        >
          <IconAction label={a.sale.viewDetails} onClick={() => setViewing(s)}>
            <ReceiptText />
          </IconAction>
          {canEdit && s.status === "completed" && (
            <IconAction label={a.sale.voidSale} onClick={() => setVoiding(s)}>
              <RotateCcw />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label={a.sale.kpiRevenue} value={price(kpis.revenue)} />
        <StatCard label={a.sale.kpiSales} value={formatNumber(kpis.count)} />
        <StatCard label={a.sale.kpiPairs} value={formatNumber(kpis.pairs)} />
        <StatCard label={a.sale.kpiCustom} value={formatNumber(kpis.customCount)} />
      </div>

      {/* Row 1: status tabs. Row 2: branch, payment and search filters. */}
      <div className="space-y-3">
        <FilterTabs
          label={a.common.status}
          value={statusFilter}
          onChange={(v) => table.setFilter("status", v)}
          options={[
            { id: "all" as const, label: a.common.all, count: sales.items.length },
            {
              id: "completed" as const,
              label: a.sale.statuses.completed,
              count: sales.items.filter((s) => s.status === "completed").length,
            },
            {
              id: "voided" as const,
              label: a.sale.statuses.voided,
              count: sales.items.filter((s) => s.status === "voided").length,
            },
          ]}
        />
        <FilterRow
          onClear={
            filtersActive
              ? () => table.setQuery({ search: "", filters: { branch: "all", payment: "all" } })
              : undefined
          }
        >
          <Select
            items={[
              { value: "all", label: `${a.sale.branch}: ${a.sale.allBranches}` },
              ...site.branches.map((b) => ({ value: b.id, label: b.name[locale] })),
            ]}
            value={branchFilter}
            onValueChange={(v) => v && table.setFilter("branch", v)}
          >
            <SelectTrigger aria-label={a.sale.branch} className="h-9 w-full bg-card sm:w-auto sm:min-w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.sale.branch}: {a.sale.allBranches}
              </SelectItem>
              {site.branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name[locale]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={[
              { value: "all", label: `${a.sale.paymentMethod}: ${a.common.all}` },
              ...PAYMENT_METHODS.map((m) => ({ value: m as string, label: a.sale.payments[m] })),
            ]}
            value={paymentFilter}
            onValueChange={(v) => v && table.setFilter("payment", v)}
          >
            <SelectTrigger aria-label={a.sale.paymentMethod} className="h-9 w-full bg-card sm:w-auto sm:min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.sale.paymentMethod}: {a.common.all}
              </SelectItem>
              {PAYMENT_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {a.sale.payments[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SearchInput
            value={table.query.search}
            onChange={table.setSearch}
            placeholder={a.sale.searchPlaceholder}
          />
        </FilterRow>
      </div>

      <Panel>
        <DataTable
          table={table}
          columns={columns}
          rowKey={(s) => s.id}
          onRowClick={(s) => setViewing(s)}
          empty={
            <EmptyRows
              title={a.sale.historyEmpty}
              description={a.sale.historyEmptyHint}
            />
          }
        />
      </Panel>

      <SaleReceiptDialog
        sale={viewing}
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
        onVoid={
          viewing && viewing.status === "completed" && canEdit
            ? () => setVoiding(viewing)
            : undefined
        }
      />

      <ConfirmDialog
        open={voiding !== null}
        onOpenChange={(open) => !open && setVoiding(null)}
        title={a.sale.voidConfirmTitle}
        body={a.sale.voidConfirmBody}
        confirmLabel={a.sale.voidSale}
        onConfirm={() => {
          if (voiding) handleVoidSale(voiding);
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const gone = sales.items.find((x) => x.id === deleting);
          sales.remove(deleting);
          if (gone) logActivity({ module: "sale", action: "delete", target: `#S-${gone.number}`, targetId: gone.id });
          toast.success(a.common.deleted);
        }}
      />
    </div>
  );
}

export function SaleReceiptDialog({
  sale,
  open,
  onOpenChange,
  onVoid,
  primaryActionLabel,
}: {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVoid?: () => void;
  primaryActionLabel?: string;
}) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();

  if (!sale) return null;

  const catalogSub = saleCatalogSubtotal(sale);
  const sub = saleSubtotal(sale);
  const priceDiff = sub - catalogSub;
  const finalTotal = saleTotal(sale);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-xl p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col">
        <DialogHeader className="p-4 pe-12 border-b">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <ReceiptText className="size-4 text-muted-foreground" />
            <span>
              {a.sale.receiptTitle} <span className="font-mono" dir="ltr">#S-{sale.number}</span>
            </span>
            <StatusBadge tone={saleStatusTone[sale.status]} className="ms-1">
              {a.sale.statuses[sale.status]}
            </StatusBadge>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3 text-xs">
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.branch}</div>
              <div className="font-semibold mt-0.5">
                {branchLabel(sale.branchId, sale.branchName, locale)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.common.date}</div>
              <div className="font-semibold mt-0.5">{formatDate(sale.createdAt, locale)}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.paymentMethod}</div>
              <div className="font-semibold mt-0.5">{a.sale.payments[sale.paymentMethod]}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.customer}</div>
              <div className="font-semibold mt-0.5">
                {sale.customerName || a.sale.walkIn}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.cashier}</div>
              <div className="font-semibold mt-0.5">{sale.staffName}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.items}</div>
              <div className="font-semibold mt-0.5 tabular-nums">
                {salePairs(sale)} {salePairs(sale) === 1 ? a.common.pair : a.common.pairs}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="rounded-lg border overflow-hidden">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-3 text-xs font-semibold text-muted-foreground">
                    {a.products.product}
                  </TableHead>
                  <TableHead className="px-2 text-center text-xs font-semibold text-muted-foreground">
                    {a.sale.size}
                  </TableHead>
                  <TableHead className="px-2 text-center text-xs font-semibold text-muted-foreground">
                    {a.sale.qty}
                  </TableHead>
                  <TableHead className="px-3 text-end text-xs font-semibold text-muted-foreground">
                    {a.sale.unitPrice}
                  </TableHead>
                  <TableHead className="px-3 text-end text-xs font-semibold text-muted-foreground">
                    {a.sale.lineTotal}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sale.items.map((item, idx) => {
                  const modified = item.unitPrice !== item.catalogPrice;
                  return (
                    <TableRow key={`${item.slug}-${item.size}-${idx}`}>
                      <TableCell className="px-3">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">
                          {item.code}
                        </div>
                      </TableCell>
                      <TableCell className="px-2 text-center tabular-nums font-medium">
                        {fmtSize(item.size)}
                      </TableCell>
                      <TableCell className="px-2 text-center tabular-nums font-semibold">
                        {item.qty}
                      </TableCell>
                      <TableCell className="px-3 text-end tabular-nums whitespace-nowrap">
                        <div className="font-medium">{price(item.unitPrice)}</div>
                        {modified && (
                          <div className="text-[10px] text-muted-foreground line-through">
                            {price(item.catalogPrice)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-3 text-end tabular-nums font-bold whitespace-nowrap">
                        {price(item.unitPrice * item.qty)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Totals */}
          <div className="rounded-lg bg-muted/50 p-3.5 space-y-1.5 text-xs">
            {priceDiff !== 0 && (
              <>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{a.sale.catalogSubtotal}</span>
                  <span className="tabular-nums font-medium">{price(catalogSub)}</span>
                </div>
                <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
                  <span>{a.sale.priceAdjustment}</span>
                  <span className="tabular-nums font-semibold" dir="ltr">
                    {priceDiff > 0 ? `+${price(priceDiff)}` : `−${price(Math.abs(priceDiff))}`}
                  </span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{a.sale.subtotal}</span>
              <span className="tabular-nums font-semibold text-foreground">{price(sub)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex items-center justify-between text-destructive">
                <span>{a.sale.discount}</span>
                <span className="tabular-nums font-semibold">− {price(sale.discount)}</span>
              </div>
            )}
            <Separator className="my-1.5" />
            <div className="flex items-center justify-between text-sm font-extrabold">
              <span>{a.sale.total}</span>
              <span className="tabular-nums">{price(finalTotal)}</span>
            </div>
          </div>

          {sale.note && (
            <div className="rounded-lg border p-3 text-xs">
              <div className="text-[10px] text-muted-foreground mb-0.5">{a.common.notes}</div>
              <div>{sale.note}</div>
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-none">
          {onVoid && (
            <Button
              type="button"
              variant="destructive"
              onClick={onVoid}
              className="sm:me-auto"
            >
              <RotateCcw data-icon="inline-start" />
              {a.sale.voidSale}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
          >
            <Printer data-icon="inline-start" />
            {a.sale.printReceipt}
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {primaryActionLabel ?? a.common.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
