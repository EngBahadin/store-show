"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { RETURN_REASONS as reasons, useUndoReturnStock } from "@/components/admin/return-form";
import {
  ConfirmDialog,
  FilterRow,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
} from "@/components/admin/ui";
import { ExchangeLines } from "@/components/admin/exchange-pair";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import {
  logActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
} from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import type { ReturnRequest } from "@/lib/admin/types";
import { useSeller } from "@/lib/store/seller-store";

export default function ReturnsPage() {
  const router = useRouter();
  const { a, locale, href, price } = useAdminI18n();
  const { can } = useSession();
  const returns = useReturns();
  const undoReturnStock = useUndoReturnStock();
  const { items: orders } = useOrders();
  const { items: customers } = useCustomers();
  const { items: sales } = useSales();
  const { products } = useSeller();

  const [confirm, setConfirm] = useState<string | null>(null);

  const orderById = useMemo(
    () => new Map(orders.map((o) => [o.id, o])),
    [orders],
  );
  const saleById = useMemo(
    () => new Map(sales.map((x) => [x.id, x])),
    [sales],
  );
  const customerById = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );
  /** Number, customer and source of the order or sale a return came from. */
  const originOf = useCallback(
    (r: ReturnRequest) => {
    const sale = r.saleId ? saleById.get(r.saleId) : undefined;
    // No order: an in-store return, from a sale or picked by product.
    if (!r.orderId) {
      return {
        kind: "sale" as const,
        label: sale ? `#S-${sale.number}` : "—",
        number: sale?.number,
        customer: sale?.customerName || a.sale.walkIn,
      };
    }
    const order = orderById.get(r.orderId);
    const customer = order && customerById.get(order.customerId);
    return {
      kind: "order" as const,
      label: order ? `#${order.number}` : "—",
      number: order?.number,
      customer: customer?.name ?? a.customers.unknown,
    };
    },
    [saleById, orderById, customerById, a],
  );
  const nameOf = (slug: string) =>
    products.find((p) => p.slug === slug)?.name ??
    orders.flatMap((o) => o.items).find((i) => i.slug === slug)?.name ??
    sales.flatMap((x) => x.items).find((i) => i.slug === slug)?.name ??
    slug;

  const source = useMemo(
    () =>
      createLocalSource(returns.items, {
        searchText: (r) => {
          const origin = originOf(r);
          return `${origin.label} ${origin.customer} ${r.slug}`;
        },
        filters: {
          source: (r, value) => (r.orderId ? "order" : "sale") === value,
          reason: (r, value) => r.reason === value,
        },
        sorters: {
          order: (r) => originOf(r).number,
          item: (r) => r.slug,
          reason: (r) => r.reason,
          refund: (r) => r.refund,
          date: (r) => r.createdAt,
        },
      }),
    [returns.items, originOf],
  );
  const table = useServerTable({
    source,
    filterKeys: ["source", "reason"],
    defaults: { sort: { id: "date", desc: true } },
  });
  const sourceFilter = table.query.filters.source ?? "all";
  const reasonFilter = table.query.filters.reason ?? "all";
  const filtersActive =
    sourceFilter !== "all" ||
    reasonFilter !== "all" ||
    table.query.search.trim() !== "";

  if (!can("returns")) return <NoAccess />;
  if (!returns.hydrated) return <LoadingRows />;

  const canEdit = can("returns", "edit");
  const canDelete = can("returns", "delete");
  const openEditor = (r: ReturnRequest) =>
    router.push(
      `${href("/admin/returns/edit/")}?id=${encodeURIComponent(r.id)}`,
    );

  const columns: Column<ReturnRequest>[] = [
    {
      key: "order",
      header: a.returns.source,
      sortable: true,
      cell: (r) => {
        const origin = originOf(r);
        return (
          <div className="min-w-[110px]">
            <div className="flex items-center gap-1.5">
              <span className="font-bold font-mono">{origin.label}</span>
              <span className="rounded border px-1 text-[9px] font-medium text-muted-foreground">
                {a.returns.sources[origin.kind]}
              </span>
            </div>
            <div className="text-[10px] text-muted-foreground">
              {origin.customer}
            </div>
          </div>
        );
      },
    },
    {
      key: "item",
      header: a.returns.product,
      label: a.returns.product,
      sortable: true,
      cell: (r) => (
        <div className="min-w-[160px]">
          <ExchangeLines
            from={{
              slug: r.slug,
              name: nameOf(r.slug),
              size: r.size,
              color: r.color,
              qty: r.qty ?? 1,
            }}
          />
        </div>
      ),
    },
    {
      key: "reason",
      label: a.returns.reason,
      sortable: true,
      header: a.returns.reason,
      hideBelow: "md",
      cell: (r) => a.returns.reasons[r.reason],
    },
    {
      key: "refund",
      header: a.returns.refund,
      label: a.returns.refund,
      sortable: true,
      hideBelow: "sm",
      cell: (r) => (
        <span className="tabular-nums whitespace-nowrap">
          {price(r.refund)}
        </span>
      ),
    },
    {
      key: "date",
      header: a.common.date,
      label: a.common.date,
      sortable: true,
      hideBelow: "lg",
      cell: (r) => (
        <span className="text-muted-foreground whitespace-nowrap tabular-nums">
          {formatDateTime(r.createdAt, locale)}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (r) => (
        <RowActions
          onEdit={canEdit ? () => openEditor(r) : undefined}
          onDelete={canDelete ? () => setConfirm(r.id) : undefined}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.returns}
        subtitle={a.returns.subtitle}
        actions={
          can("returns", "create") && (
            <Button
              nativeButton={false}
              render={<Link href={href("/admin/returns/new/")} />}
            >
              <Plus data-icon="inline-start" />
              {a.returns.add}
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <FilterRow
          onClear={
            filtersActive
              ? () =>
                  table.setQuery({
                    search: "",
                    filters: { source: "all", reason: "all" },
                  })
              : undefined
          }
        >
          <SearchInput value={table.query.search} onChange={table.setSearch} />
          <Select
            items={[
              { value: "all", label: `${a.returns.source}: ${a.common.all}` },
              { value: "order", label: a.returns.sources.order },
              { value: "sale", label: a.returns.sources.sale },
            ]}
            value={sourceFilter}
            onValueChange={(v) => v && table.setFilter("source", v)}
          >
            <SelectTrigger
              aria-label={a.returns.source}
              className="h-9 w-full bg-card sm:w-auto sm:min-w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.returns.source}: {a.common.all}
              </SelectItem>
              <SelectItem value="order">{a.returns.sources.order}</SelectItem>
              <SelectItem value="sale">{a.returns.sources.sale}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            items={[
              { value: "all", label: `${a.returns.reason}: ${a.common.all}` },
              ...reasons.map((r) => ({
                value: r as string,
                label: a.returns.reasons[r],
              })),
            ]}
            value={reasonFilter}
            onValueChange={(v) => v && table.setFilter("reason", v)}
          >
            <SelectTrigger
              aria-label={a.returns.reason}
              className="h-9 w-full bg-card sm:w-auto sm:min-w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.returns.reason}: {a.common.all}
              </SelectItem>
              {reasons.map((r) => (
                <SelectItem key={r} value={r}>
                  {a.returns.reasons[r]}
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
          rowKey={(r) => r.id}
          onRowClick={canEdit ? openEditor : undefined}
        />
      </Panel>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        body={
          returns.items.find((r) => r.id === confirm)?.status === "completed"
            ? a.returns.deleteUndoBody
            : undefined
        }
        onConfirm={() => {
          if (!confirm) return;
          const gone = returns.items.find((r) => r.id === confirm);
          if (gone) undoReturnStock(gone, `${a.common.delete}: ${originOf(gone).label}`);
          returns.remove(confirm);
          if (gone) {
            const origin = originOf(gone);
            logActivity({
              module: "returns",
              action: "delete",
              target: `${origin.label} · ${nameOf(gone.slug)}`,
              targetId: gone.id,
            });
          }
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
