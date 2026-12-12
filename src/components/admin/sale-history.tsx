"use client";

import {
  Pencil,
  Printer,
  ReceiptText,
  RotateCcw,
  Tag,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import Image from "next/image";

import { ColorDot, ColorTag } from "@/components/admin/color-picker";
import { DataTable, type Column } from "@/components/admin/data-table";
import { SaleEditDialog } from "@/components/admin/sale-edit-dialog";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { productImage } from "@/data/products";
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
import { colorName } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";

const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

export function SaleHistory() {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const sales = useSales();
  const { products } = useSeller();
  const { applyStock } = useStock();

  const [viewing, setViewing] = useState<Sale | null>(null);
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const [editing, setEditing] = useState<Sale | null>(null);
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
          `#S-${s.number} S-${s.number} ${s.number} ${s.customerName} ${s.customerPhone ?? ""} ${s.staffName} ${s.items.map((i) => `${i.code} ${i.name}`).join(" ")}`,
        filters: {
          status: (s, value) => s.status === value,
          payment: (s, value) => s.paymentMethod === value,
        },
        sorters: {
          number: (s) => s.number,
          customer: (s) => s.customerName || a.sale.walkIn,
          total: (s) => saleTotal(s),
          payment: (s) => s.paymentMethod,
          status: (s) => (s.status === "completed" ? 0 : 1),
        },
      }),
    [sales.items, a.sale.walkIn],
  );

  const table = useServerTable({
    source,
    prefix: "h.",
    filterKeys: ["status", "payment"],
    defaults: { sort: { id: "number", desc: true } },
  });

  const statusFilter = (table.query.filters.status ?? "all") as SaleStatus | "all";
  const paymentFilter = table.query.filters.payment ?? "all";
  const filtersActive =
    paymentFilter !== "all" || table.query.search.trim() !== "";

  const handleVoidSale = (sale: Sale) => {
    if (sale.status === "voided") return;
    sales.update(sale.id, { status: "voided" });
    logActivity({ module: "sale", action: "void", target: `#S-${sale.number}`, targetId: sale.id });

    // Restore sold quantities back into stock
    applyStock(
      sale.items.flatMap((item) => {
        const product = products.find((p) => p.slug === item.slug);
        return product
          ? [
              {
                product,
                size: item.size,
                color: item.color?.id,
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
      key: "items",
      header: a.sale.items,
      label: a.sale.items,
      cell: (s) => (
        <ul className="min-w-[160px] max-w-[260px] space-y-0.5">
          {s.items.slice(0, 3).map((item, idx) => (
            <li
              key={`${item.slug}-${item.size}-${item.color?.id ?? ""}-${idx}`}
              className="flex items-center gap-1.5 text-[11px]"
            >
              <span className="min-w-0 truncate font-medium">{item.name}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
                {item.color && (
                  <>
                    <ColorDot color={item.color} className="size-2.5" />
                    <span>{colorName(item.color, locale)}</span>
                    <span>·</span>
                  </>
                )}
                EU {fmtSize(item.size)}
                {item.qty > 1 && <span>×{item.qty}</span>}
              </span>
            </li>
          ))}
          {s.items.length > 3 && (
            <li className="text-[10px] text-muted-foreground">
              +{s.items.length - 3} {a.common.items}
            </li>
          )}
        </ul>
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
          onEdit={canEdit ? () => setEditing(s) : undefined}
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

      {/* Row 1: status tabs. Row 2: payment and search filters. */}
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
              ? () => table.setQuery({ search: "", filters: { payment: "all" } })
              : undefined
          }
        >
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

      <SaleReceiptSheet
        sale={viewing}
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
        onVoid={
          viewing && viewing.status === "completed" && canEdit
            ? () => setVoiding(viewing)
            : undefined
        }
        onEdit={viewing && canEdit ? () => setEditing(viewing) : undefined}
      />

      {editing && (
        <SaleEditDialog
          sale={editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            if (viewing?.id === next.id) setViewing(next);
          }}
        />
      )}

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

/** A sale's details and receipt, in a side sheet. */
export function SaleReceiptSheet({
  sale,
  open,
  onOpenChange,
  onVoid,
  onEdit,
  primaryActionLabel,
}: {
  sale: Sale | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVoid?: () => void;
  onEdit?: () => void;
  primaryActionLabel?: string;
}) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();

  if (!sale) return null;
  const side = locale === "en" ? "right" : "left";

  const catalogSub = saleCatalogSubtotal(sale);
  const sub = saleSubtotal(sale);
  const priceDiff = sub - catalogSub;
  const finalTotal = saleTotal(sale);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={side} className="w-full gap-0 p-0 sm:w-1/2 sm:max-w-none">
        <SheetHeader className="border-b pe-12">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold">
            <ReceiptText className="size-4 text-muted-foreground" />
            <span>
              {a.sale.receiptTitle} <span className="font-mono" dir="ltr">#S-{sale.number}</span>
            </span>
            <StatusBadge tone={saleStatusTone[sale.status]} className="ms-1">
              {a.sale.statuses[sale.status]}
            </StatusBadge>
          </SheetTitle>
          <SheetDescription className="text-xs">
            {formatDate(sale.createdAt, locale)} · {sale.customerName || a.sale.walkIn}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3 text-xs">
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.paymentMethod}</div>
              <div className="font-semibold mt-0.5">{a.sale.payments[sale.paymentMethod]}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.cashier}</div>
              <div className="font-semibold mt-0.5">{sale.staffName}</div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.customer}</div>
              <div className="font-semibold mt-0.5">
                {sale.customerName || a.sale.walkIn}
              </div>
              {sale.customerPhone && (
                <div className="text-[10px] text-muted-foreground" dir="ltr">
                  {sale.customerPhone}
                </div>
              )}
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">{a.sale.items}</div>
              <div className="font-semibold mt-0.5 tabular-nums">
                {salePairs(sale)} {salePairs(sale) === 1 ? a.common.pair : a.common.pairs}
              </div>
            </div>
          </div>

          {/* Items: product, color, EU size, quantity and price */}
          <ul className="divide-y rounded-lg border">
            {sale.items.map((item, idx) => {
              const modified = item.unitPrice !== item.catalogPrice;
              return (
                <li
                  key={`${item.slug}-${item.size}-${item.color?.id ?? ""}-${idx}`}
                  className="flex items-start gap-3 p-3"
                >
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
                    <Image
                      src={productImage({ slug: item.slug, image: item.image })}
                      alt=""
                      fill
                      sizes="48px"
                      className="object-contain p-1"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate text-sm font-semibold">{item.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                      {item.code}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <Badge variant="outline" className="h-5 gap-1.5 px-1.5 font-medium" title={a.colors.color}>
                        {item.color ? (
                          <ColorTag color={item.color} />
                        ) : (
                          <span className="text-muted-foreground">{a.colors.color}: —</span>
                        )}
                      </Badge>
                      <Badge variant="secondary" className="h-5 px-1.5 tabular-nums">
                        EU {fmtSize(item.size)}
                      </Badge>
                      <span className="text-muted-foreground tabular-nums">
                        {item.qty} × {price(item.unitPrice)}
                      </span>
                    </div>
                  </div>
                  <div className="text-end tabular-nums whitespace-nowrap">
                    <div className="text-sm font-bold">{price(item.unitPrice * item.qty)}</div>
                    {modified && (
                      <div className="text-[10px] text-muted-foreground line-through">
                        {price(item.catalogPrice * item.qty)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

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

        <SheetFooter className="mt-0 flex-row flex-wrap justify-end border-t">
          {onVoid && (
            <Button
              type="button"
              variant="destructive"
              onClick={onVoid}
              className="me-auto"
            >
              <RotateCcw data-icon="inline-start" />
              {a.sale.voidSale}
            </Button>
          )}
          {onEdit && (
            <Button type="button" variant="outline" onClick={onEdit}>
              <Pencil data-icon="inline-start" />
              {a.common.edit}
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
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
