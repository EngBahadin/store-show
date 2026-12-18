"use client";

import {
  BadgePercent,
  Banknote,
  Landmark,
  Pencil,
  Printer,
  ReceiptText,
  RotateCcw,
  Tag,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { ColorDot, ColorTag } from "@/components/admin/color-picker";
import { DataTable, type Column } from "@/components/admin/data-table";
import { AdjustmentList, useVoidSale } from "@/components/admin/sale-edit-form";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { productImage } from "@/data/products";
import { formatDate, formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSales, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { saleStatusTone } from "@/lib/admin/tones";
import {
  BANK_PROVIDERS,
  BANK_PROVIDER_LABELS,
  formatSalePayment,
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
import { colorName, colorSwatch } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import { useStoreSettings } from "@/lib/store/store-settings";

const LEGACY_PAYMENTS: PaymentMethod[] = ["card", "transfer"];

export function SaleHistory() {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const sales = useSales();
  const voidSale = useVoidSale();
  const { printingSale, printSale } = useSalePrinter();

  const [viewing, setViewing] = useState<Sale | null>(null);
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const canEdit = can("sale", "edit");
  const canDelete = can("sale", "delete");
  const openEditor = (s: Sale) =>
    router.push(`${href("/admin/sale/edit/")}?id=${encodeURIComponent(s.id)}`);

  const kpis = useMemo(() => {
    const completed = sales.items.filter((s) => s.status === "completed");
    return {
      revenue: completed.reduce((sum, s) => sum + saleTotal(s), 0),
      count: completed.length,
      pairs: completed.reduce((sum, s) => sum + salePairs(s), 0),
      customCount: completed.filter(
        (s) => saleHasCustomPrice(s) || s.discount > 0,
      ).length,
    };
  }, [sales.items]);

  const paymentFilterOptions = useMemo(() => {
    const legacyUsed = LEGACY_PAYMENTS.filter((m) =>
      sales.items.some((s) => s.paymentMethod === m),
    );
    return [
      { value: "all", label: `${a.sale.paymentMethod}: ${a.common.all}` },
      { value: "cash", label: a.sale.payments.cash },
      { value: "bank", label: a.sale.payments.bank },
      ...BANK_PROVIDERS.map((b) => ({
        value: `bank:${b}`,
        label: `${a.sale.payments.bank} · ${BANK_PROVIDER_LABELS[b]}`,
      })),
      ...legacyUsed.map((m) => ({ value: m, label: a.sale.payments[m] })),
    ];
  }, [a.common.all, a.sale.paymentMethod, a.sale.payments, sales.items]);

  const source = useMemo(
    () =>
      createLocalSource(sales.items, {
        searchText: (s) =>
          `#S-${s.number} S-${s.number} ${s.number} ${s.customerName} ${s.customerPhone ?? ""} ${s.staffName} ${formatSalePayment(s, a.sale.payments)} ${s.items.map((i) => `${i.code} ${i.name}`).join(" ")}`,
        filters: {
          status: (s, value) => s.status === value,
          payment: (s, value) =>
            value.startsWith("bank:")
              ? s.paymentMethod === "bank" && s.bankProvider === value.slice(5)
              : s.paymentMethod === value,
        },
        sorters: {
          number: (s) => s.number,
          customer: (s) => s.customerName || a.sale.walkIn,
          total: (s) => saleTotal(s),
          payment: (s) => formatSalePayment(s, a.sale.payments),
        },
      }),
    [sales.items, a.sale.walkIn, a.sale.payments],
  );

  const table = useServerTable({
    source,
    prefix: "h.",
    filterKeys: ["status", "payment"],
    defaults: { sort: { id: "number", desc: true } },
  });

  const statusFilter = (table.query.filters.status ?? "all") as
    | SaleStatus
    | "all";
  const paymentFilter = table.query.filters.payment ?? "all";
  const filtersActive =
    paymentFilter !== "all" || table.query.search.trim() !== "";

  const handleVoidSale = (sale: Sale) => {
    voidSale(sale);
    if (viewing?.id === sale.id) setViewing({ ...sale, status: "voided" });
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
        <span className="inline-flex items-center gap-1.5 text-muted-foreground whitespace-nowrap">
          {s.paymentMethod === "bank" ? (
            <Landmark className="size-3.5 shrink-0" />
          ) : (
            <Banknote className="size-3.5 shrink-0" />
          )}
          <span>{a.sale.payments[s.paymentMethod]}</span>
          {s.paymentMethod === "bank" && s.bankProvider && (
            <Badge
              variant="secondary"
              className="h-4.5 px-1.5 text-[10px] font-semibold"
            >
              {BANK_PROVIDER_LABELS[s.bankProvider]}
            </Badge>
          )}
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
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (s) => (
        <RowActions
          onEdit={canEdit ? () => openEditor(s) : undefined}
          onDelete={canDelete ? () => setDeleting(s.id) : undefined}
        >
          <IconAction label={a.sale.printReceipt} onClick={() => printSale(s)}>
            <Printer />
          </IconAction>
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
        <StatCard
          label={a.sale.kpiCustom}
          value={formatNumber(kpis.customCount)}
        />
      </div>

      {/* Row 1: status tabs. Row 2: payment and search filters. */}
      <div className="space-y-3">
        <FilterTabs
          label={a.common.status}
          value={statusFilter}
          onChange={(v) => table.setFilter("status", v)}
          options={[
            {
              id: "all" as const,
              label: a.common.all,
              count: sales.items.length,
            },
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
              ? () =>
                  table.setQuery({ search: "", filters: { payment: "all" } })
              : undefined
          }
        >
          <SearchInput
            value={table.query.search}
            onChange={table.setSearch}
            placeholder={a.sale.searchPlaceholder}
          />
          <Select
            items={paymentFilterOptions}
            value={paymentFilter}
            onValueChange={(v) => v && table.setFilter("payment", v)}
          >
            <SelectTrigger
              aria-label={a.sale.paymentMethod}
              className="h-9 w-full bg-card sm:w-auto sm:min-w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {paymentFilterOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
        onEdit={viewing && canEdit ? () => openEditor(viewing) : undefined}
      />

      {printingSale && <SalePrintPortal sale={printingSale} />}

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
          if (gone)
            logActivity({
              module: "sale",
              action: "delete",
              target: `#S-${gone.number}`,
              targetId: gone.id,
            });
          toast.success(a.common.deleted);
        }}
      />
    </div>
  );
}

/** Triggers isolated receipt printing for any sale without printing the admin UI. */
function useSalePrinter() {
  const [printingSale, setPrintingSale] = useState<Sale | null>(null);

  useEffect(() => {
    if (!printingSale) return;
    const html = document.documentElement;
    html.setAttribute("data-sale-print-active", "true");

    let cancelled = false;
    const cleanup = () => {
      html.removeAttribute("data-sale-print-active");
      setPrintingSale(null);
    };

    window.addEventListener("afterprint", cleanup, { once: true });

    // Wait two animation frames so the portal DOM and images settle before window.print().
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled) window.print();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      window.removeEventListener("afterprint", cleanup);
      html.removeAttribute("data-sale-print-active");
    };
  }, [printingSale]);

  const printSale = useCallback((sale: Sale) => {
    setPrintingSale({ ...sale });
  }, []);

  return { printingSale, printSale };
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
  const { settings } = useStoreSettings();
  const { printingSale, printSale } = useSalePrinter();

  if (!sale) return null;
  const side = locale === "en" ? "right" : "left";

  const catalogSub = saleCatalogSubtotal(sale);
  const sub = saleSubtotal(sale);
  const priceDiff = sub - catalogSub;
  const finalTotal = saleTotal(sale);
  const pairs = salePairs(sale);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side={side}
          className="w-full gap-0 p-0 sm:w-[500px] sm:max-w-none"
        >
          <SheetHeader className="border-b pe-12">
            <SheetTitle className="flex items-center gap-2 text-base font-semibold">
              <ReceiptText className="size-4 text-muted-foreground" />
              <span>
                {a.sale.receiptTitle}{" "}
                <span className="font-mono" dir="ltr">
                  #S-{sale.number}
                </span>
              </span>
              <StatusBadge tone={saleStatusTone[sale.status]} className="ms-1">
                {a.sale.statuses[sale.status]}
              </StatusBadge>
            </SheetTitle>
            <SheetDescription className="text-xs">
              {formatDateTime(sale.createdAt, locale)} ·{" "}
              {sale.customerName || a.sale.walkIn}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto bg-muted/30 p-4 sm:p-5">
            {/* Receipt Paper Card */}
            <div className="mx-auto max-w-md overflow-hidden rounded-xl border bg-card shadow-xs">
              {/* Store Brand Header */}
              <div className="flex flex-col items-center border-b border-dashed px-5 pt-5 pb-4 text-center">
                {settings.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL from settings
                  <img
                    src={settings.logo}
                    alt={settings.name}
                    className="h-7 w-auto max-w-40 object-contain"
                  />
                ) : (
                  <>
                    <Image
                      src="/brand/raven-wordmark-black.png"
                      alt={settings.name}
                      width={870}
                      height={331}
                      className="block h-6 w-auto object-contain dark:hidden"
                    />
                    <Image
                      src="/brand/raven-wordmark-white.png"
                      alt={settings.name}
                      width={870}
                      height={331}
                      className="hidden h-6 w-auto object-contain dark:block"
                    />
                  </>
                )}
                {settings.address[locale] && (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {settings.address[locale]}
                  </p>
                )}
                {settings.phone && (
                  <p
                    className="font-mono text-[11px] text-muted-foreground"
                    dir="ltr"
                  >
                    {settings.phone}
                  </p>
                )}

                <div className="mt-3 inline-flex items-center gap-2 rounded-full border bg-muted/50 px-3 py-1 text-xs">
                  <span className="font-mono font-bold" dir="ltr">
                    #S-{sale.number}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-[11px] text-muted-foreground">
                    {formatDateTime(sale.createdAt, locale)}
                  </span>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-3 border-b border-dashed px-5 py-3.5 text-xs">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {a.sale.customer}
                  </div>
                  <div className="mt-0.5 font-semibold">
                    {sale.customerName || a.sale.walkIn}
                  </div>
                  {sale.customerPhone && (
                    <div
                      className="font-mono text-[10px] text-muted-foreground"
                      dir="ltr"
                    >
                      {sale.customerPhone}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {a.sale.paymentMethod}
                  </div>
                  <div className="mt-0.5 inline-flex items-center gap-1.5 font-semibold">
                    {sale.paymentMethod === "bank" ? (
                      <Landmark className="size-3.5 text-muted-foreground" />
                    ) : (
                      <Banknote className="size-3.5 text-muted-foreground" />
                    )}
                    <span>{formatSalePayment(sale, a.sale.payments)}</span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {a.sale.cashier}
                  </div>
                  <div className="mt-0.5 font-semibold">{sale.staffName}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {a.sale.items}
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {pairs} {pairs === 1 ? a.common.pair : a.common.pairs}
                  </div>
                </div>
              </div>

              {/* Itemized Lines */}
              <ul className="divide-y divide-dashed px-5">
                {sale.items.map((item, idx) => {
                  const modified = item.unitPrice !== item.catalogPrice;
                  return (
                    <li
                      key={`${item.slug}-${item.size}-${item.color?.id ?? ""}-${idx}`}
                      className="flex items-start gap-3 py-3.5"
                    >
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border bg-background">
                        <Image
                          src={productImage({
                            slug: item.slug,
                            image: item.image,
                          })}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-contain p-1"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="truncate text-xs font-bold">
                          {item.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className="font-mono text-[10px] text-muted-foreground"
                            dir="ltr"
                          >
                            {item.code}
                          </span>
                          {item.color && (
                            <Badge
                              variant="outline"
                              className="h-5 gap-1 px-1.5 text-[10px] font-medium"
                              title={a.colors.color}
                            >
                              <ColorTag color={item.color} />
                            </Badge>
                          )}
                          <Badge
                            variant="secondary"
                            className="h-5 px-1.5 text-[10px] tabular-nums"
                          >
                            EU {fmtSize(item.size)}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                          <span>
                            {item.qty} × {price(item.unitPrice)}
                          </span>
                          {item.discountName && (
                            <Badge
                              variant="outline"
                              className="h-4 gap-0.5 px-1 text-[9px] text-foreground"
                            >
                              <BadgePercent className="size-2.5" />
                              {item.discountName}
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="text-end tabular-nums whitespace-nowrap">
                        <div className="text-xs font-extrabold">
                          {price(item.unitPrice * item.qty)}
                        </div>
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

              {/* Receipt Totals */}
              <div className="space-y-1.5 border-t border-dashed bg-muted/25 px-5 py-4 text-xs">
                {priceDiff !== 0 && (
                  <>
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>{a.sale.catalogSubtotal}</span>
                      <span className="font-medium tabular-nums">
                        {price(catalogSub)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
                      <span>{a.sale.priceAdjustment}</span>
                      <span className="font-semibold tabular-nums" dir="ltr">
                        {priceDiff > 0
                          ? `+${price(priceDiff)}`
                          : `−${price(Math.abs(priceDiff))}`}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{a.sale.subtotal}</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {price(sub)}
                  </span>
                </div>
                {sale.discount > 0 && (
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{a.sale.discount}</span>
                    <span className="font-semibold text-foreground tabular-nums">
                      − {price(sale.discount)}
                    </span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between rounded-lg bg-primary px-3.5 py-2.5 text-sm font-extrabold text-primary-foreground">
                  <span>{a.sale.total}</span>
                  <span className="tabular-nums">{price(finalTotal)}</span>
                </div>
              </div>

              {sale.note && (
                <div className="border-t border-dashed px-5 py-3 text-xs">
                  <div className="mb-0.5 text-[10px] text-muted-foreground">
                    {a.common.notes}
                  </div>
                  <div>{sale.note}</div>
                </div>
              )}

              {/* Thank You Footer */}
              <div className="border-t border-dashed px-5 py-3 text-center text-[11px] text-muted-foreground">
                <p className="font-medium text-foreground">
                  {a.sale.receiptThankYou}
                </p>
                {settings.hours[locale] && (
                  <p className="mt-0.5 text-[10px]">{settings.hours[locale]}</p>
                )}
              </div>
            </div>

            {sale.adjustments && sale.adjustments.length > 0 && (
              <div className="mx-auto mt-4 max-w-md overflow-hidden rounded-xl border bg-card">
                <div className="border-b px-4 py-2.5 text-xs font-semibold">
                  {a.sale.adjustments}
                </div>
                <AdjustmentList entries={sale.adjustments} />
              </div>
            )}
          </div>

          <SheetFooter className="mt-0 flex-row flex-wrap justify-end border-t bg-card">
            {onVoid && (
              <Button
                type="button"
                variant="outline"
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
              onClick={() => printSale(sale)}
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

      {printingSale && <SalePrintPortal sale={printingSale} />}
    </>
  );
}

/**
 * Dedicated print-only receipt portalled directly to `document.body`.
 * Styled explicitly for crisp monochrome paper output (both 80mm thermal and A4).
 */
function SalePrintPortal({ sale }: { sale: Sale }) {
  const { a, dir, locale, price, size: fmtSize } = useAdminI18n();
  const { settings } = useStoreSettings();

  if (typeof document === "undefined") return null;

  const catalogSub = saleCatalogSubtotal(sale);
  const sub = saleSubtotal(sale);
  const priceDiff = sub - catalogSub;
  const finalTotal = saleTotal(sale);
  const pairs = salePairs(sale);

  return createPortal(
    <div data-sale-print-portal="" dir={dir}>
      <div className="mx-auto w-full max-w-[380px] bg-white px-4 py-6 text-[#0a0a0a]">
        {/* Header: Logo & Store Contact */}
        <div className="flex flex-col items-center border-b-2 border-[#0a0a0a] pb-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- native img ensures immediate render in print dialog */}
          <img
            src={settings.logo || "/brand/raven-wordmark-black.png"}
            alt={settings.name}
            className="h-8 w-auto max-w-[180px] object-contain"
          />
          {settings.address[locale] && (
            <p className="mt-1.5 text-[11px] text-[#52525b]">
              {settings.address[locale]}
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-[#52525b]">
            {settings.phone && (
              <span className="font-mono" dir="ltr">
                {settings.phone}
              </span>
            )}
            {settings.phone && settings.instagram && <span>·</span>}
            {settings.instagram && (
              <span className="font-mono" dir="ltr">
                @{settings.instagram.replace(/^@/, "")}
              </span>
            )}
          </div>
        </div>

        {/* Sale Number & Timestamp */}
        <div className="flex items-center justify-between border-b border-dashed border-[#a1a1aa] py-3 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[#52525b]">
              {a.sale.receiptTitle}
            </div>
            <div className="font-mono text-base font-extrabold" dir="ltr">
              #S-{sale.number}
            </div>
          </div>
          <div className="text-end">
            <div className="text-[11px] font-medium">
              {formatDateTime(sale.createdAt, locale)}
            </div>
            {sale.status === "voided" && (
              <span className="mt-0.5 inline-block rounded border border-[#0a0a0a] px-1.5 py-0.5 text-[10px] font-bold uppercase">
                {a.sale.statuses.voided}
              </span>
            )}
          </div>
        </div>

        {/* Customer, Cashier & Payment Details */}
        <div className="grid grid-cols-2 gap-y-2 gap-x-4 border-b border-dashed border-[#a1a1aa] py-3 text-[11px]">
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.sale.customer}
            </span>
            <span className="font-semibold">
              {sale.customerName || a.sale.walkIn}
            </span>
            {sale.customerPhone && (
              <span
                className="block font-mono text-[10px] text-[#52525b]"
                dir="ltr"
              >
                {sale.customerPhone}
              </span>
            )}
          </div>
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.sale.paymentMethod}
            </span>
            <span className="font-semibold">
              {formatSalePayment(sale, a.sale.payments)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.sale.cashier}
            </span>
            <span className="font-semibold">{sale.staffName}</span>
          </div>
          <div>
            <span className="block text-[10px] text-[#52525b]">
              {a.sale.items}
            </span>
            <span className="font-semibold tabular-nums">
              {pairs} {pairs === 1 ? a.common.pair : a.common.pairs}
            </span>
          </div>
        </div>

        {/* Itemized Table */}
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#0a0a0a] text-[10px] uppercase tracking-wider text-[#52525b]">
              <th className="py-2 text-start font-semibold">{a.sale.items}</th>
              <th className="px-2 py-2 text-center font-semibold">
                {a.sale.qty}
              </th>
              <th className="py-2 text-end font-semibold">
                {a.sale.lineTotal}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-[#d4d4d8]">
            {sale.items.map((item, idx) => {
              const modified = item.unitPrice !== item.catalogPrice;
              return (
                <tr
                  key={`${item.slug}-${item.size}-${item.color?.id ?? ""}-${idx}`}
                >
                  <td className="py-2.5 pe-2 align-top">
                    <div className="font-bold leading-snug">{item.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#52525b]">
                      <span className="font-mono" dir="ltr">
                        {item.code}
                      </span>
                      <span>·</span>
                      <span>EU {fmtSize(item.size)}</span>
                      {item.color && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="inline-block size-2 rounded-full border border-black/30"
                              style={{ background: colorSwatch(item.color) }}
                            />
                            {colorName(item.color, locale)}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#52525b] tabular-nums">
                      {price(item.unitPrice)}
                      {item.discountName ? ` (${item.discountName})` : ""}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center align-top font-semibold tabular-nums">
                    ×{item.qty}
                  </td>
                  <td className="py-2.5 text-end align-top tabular-nums whitespace-nowrap">
                    <div className="font-bold">
                      {price(item.unitPrice * item.qty)}
                    </div>
                    {modified && (
                      <div className="text-[10px] text-[#71717a] line-through">
                        {price(item.catalogPrice * item.qty)}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Totals Summary */}
        <div className="mt-1 space-y-1.5 border-t-2 border-[#0a0a0a] pt-3 text-xs">
          {priceDiff !== 0 && (
            <>
              <div className="flex items-center justify-between text-[#52525b]">
                <span>{a.sale.catalogSubtotal}</span>
                <span className="tabular-nums">{price(catalogSub)}</span>
              </div>
              <div className="flex items-center justify-between text-[#52525b]">
                <span>{a.sale.priceAdjustment}</span>
                <span className="font-semibold tabular-nums" dir="ltr">
                  {priceDiff > 0
                    ? `+${price(priceDiff)}`
                    : `−${price(Math.abs(priceDiff))}`}
                </span>
              </div>
            </>
          )}
          <div className="flex items-center justify-between text-[#52525b]">
            <span>{a.sale.subtotal}</span>
            <span className="font-semibold text-[#0a0a0a] tabular-nums">
              {price(sub)}
            </span>
          </div>
          {sale.discount > 0 && (
            <div className="flex items-center justify-between text-[#52525b]">
              <span>{a.sale.discount}</span>
              <span className="font-semibold text-[#0a0a0a] tabular-nums">
                − {price(sale.discount)}
              </span>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between rounded-md bg-[#0a0a0a] px-3 py-2 text-sm font-extrabold text-white">
            <span>{a.sale.total}</span>
            <span className="tabular-nums">{price(finalTotal)}</span>
          </div>
        </div>

        {sale.note && (
          <div className="mt-3 border-t border-dashed border-[#a1a1aa] pt-2.5 text-[11px]">
            <span className="font-semibold">{a.common.notes}: </span>
            <span className="text-[#52525b]">{sale.note}</span>
          </div>
        )}

        {/* Footer */}
        <div className="mt-5 border-t border-dashed border-[#a1a1aa] pt-3 text-center text-[11px] text-[#52525b]">
          <p className="font-semibold text-[#0a0a0a]">
            {a.sale.receiptThankYou}
          </p>
          {settings.hours[locale] && (
            <p className="mt-0.5 text-[10px]">{settings.hours[locale]}</p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
