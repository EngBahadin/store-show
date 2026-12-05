"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { RETURN_STATUSES as statuses } from "@/components/admin/return-form";
import {
  ConfirmDialog,
  FilterChips,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
  Toolbar,
} from "@/components/admin/ui";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useCustomers, useOrders, useReturns, useSession } from "@/lib/admin/stores";
import { returnStatusTone } from "@/lib/admin/tones";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import type { ReturnRequest, ReturnStatus } from "@/lib/admin/types";
import { useSeller } from "@/lib/store/seller-store";

export default function ReturnsPage() {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const returns = useReturns();
  const { items: orders } = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();

  const [confirm, setConfirm] = useState<string | null>(null);

  const orderById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const nameOf = (slug: string) =>
    products.find((p) => p.slug === slug)?.name ??
    orders.flatMap((o) => o.items).find((i) => i.slug === slug)?.name ??
    slug;

  const source = useMemo(
    () =>
      createLocalSource(returns.items, {
        searchText: (r) => {
          const order = orderById.get(r.orderId);
          const customer = order && customerById.get(order.customerId);
          return `#${order?.number ?? ""} ${customer?.name ?? ""} ${r.slug}`;
        },
        filters: { status: (r, value) => r.status === value },
        sorters: {
          order: (r) => orderById.get(r.orderId)?.number,
          item: (r) => r.slug,
          type: (r) => r.type,
          reason: (r) => r.reason,
          refund: (r) => (r.type === "return" ? r.refund : null),
          date: (r) => r.createdAt,
          status: (r) => statuses.indexOf(r.status),
        },
      }),
    [returns.items, orderById, customerById],
  );
  const table = useServerTable({ source, filterKeys: ["status"], defaults: { sort: { id: "date", desc: true } } });
  const filter = (table.query.filters.status ?? "all") as ReturnStatus | "all";

  if (!can("returns")) return <NoAccess />;
  if (!returns.hydrated) return <LoadingRows />;

  const canEdit = can("returns", "edit");
  const canDelete = can("returns", "delete");
  const openEditor = (r: ReturnRequest) =>
    router.push(`${href("/admin/returns/edit/")}?id=${encodeURIComponent(r.id)}`);

  const columns: Column<ReturnRequest>[] = [
    {
      key: "order",
      header: a.returns.order,
      sortable: true,
      cell: (r) => {
        const order = orderById.get(r.orderId);
        const customer = order && customerById.get(order.customerId);
        return (
          <div className="min-w-[110px]">
            <div className="font-bold font-mono">{order ? `#${order.number}` : "—"}</div>
            <div className="text-[10px] text-muted-foreground">{customer?.name ?? a.customers.unknown}</div>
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
        <div className="min-w-[140px]">
          <div className="font-semibold truncate max-w-[200px]">{nameOf(r.slug)}</div>
          <div className="text-[10px] text-muted-foreground tabular-nums">
            {a.returns.size} {fmtSize(r.size)}
            {r.type === "exchange" && r.newSize != null && (
              <>
                {" → "}
                <span className="font-bold text-foreground">{fmtSize(r.newSize)}</span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "type",
      header: a.returns.type,
      label: a.returns.type,
      sortable: true,
      cell: (r) => <span className="font-semibold">{a.returns.types[r.type]}</span>,
    },
    { key: "reason", label: a.returns.reason, sortable: true, header: a.returns.reason, hideBelow: "md", cell: (r) => a.returns.reasons[r.reason] },
    {
      key: "refund",
      header: a.returns.refund,
      label: a.returns.refund,
      sortable: true,
      hideBelow: "sm",
      cell: (r) => <span className="tabular-nums whitespace-nowrap">{r.type === "return" ? price(r.refund) : "—"}</span>,
    },
    {
      key: "date",
      header: a.common.date,
      label: a.common.date,
      sortable: true,
      hideBelow: "lg",
      cell: (r) => <span className="text-muted-foreground whitespace-nowrap">{formatDate(r.createdAt, locale)}</span>,
    },
    {
      key: "status",
      header: a.common.status,
      label: a.common.status,
      sortable: true,
      cell: (r) => <StatusBadge tone={returnStatusTone[r.status]}>{a.returns.statuses[r.status]}</StatusBadge>,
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
            <Button nativeButton={false} render={<Link href={href("/admin/returns/new/")} />}>
              <Plus data-icon="inline-start" />
              {a.returns.add}
            </Button>
          )
        }
      />

      <Toolbar>
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("status", value)}
          options={[
            { id: "all" as const, label: a.common.all, count: returns.items.length },
            ...statuses.map((s) => ({
              id: s,
              label: a.returns.statuses[s],
              count: returns.items.filter((r) => r.status === s).length,
            })),
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </Toolbar>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(r) => r.id} onRowClick={canEdit ? openEditor : undefined} />
      </Panel>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          const gone = returns.items.find((r) => r.id === confirm);
          returns.remove(confirm);
          if (gone) {
            const order = orderById.get(gone.orderId);
            logActivity({
              module: "returns",
              action: "delete",
              target: order ? `#${order.number} · ${nameOf(gone.slug)}` : nameOf(gone.slug),
              targetId: gone.id,
            });
          }
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
