"use client";

import { Eye, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CustomerForm } from "@/components/admin/customer-form";
import { DataTable, type Column } from "@/components/admin/data-table";
import {
  BulkBar,
  ConfirmDialog,
  FilterRow,
  FilterTabs,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
} from "@/components/admin/ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  logActivity,
  useCustomers,
  useOrders,
  useSales,
  useSession,
} from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import {
  orderTotal,
  saleTotal,
  type Customer,
  type Order,
  type Sale,
} from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";

type Segment = "all" | "vip" | "repeat";

/** Web/WhatsApp orders and in-store sales, counted together. */
type Stats = { count: number; spent: number; last?: string };

/** One line of a customer's purchase history. */
type Purchase =
  | { kind: "order"; at: string; order: Order }
  | { kind: "sale"; at: string; sale: Sale };

export default function CustomersPage() {
  const router = useRouter();
  const { a, locale, price, href } = useAdminI18n();
  const { can } = useSession();
  const customers = useCustomers();
  const { items: orders, hydrated: ordersHydrated } = useOrders();
  const { items: sales, hydrated: salesHydrated } = useSales();

  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const history = useMemo(() => {
    const map = new Map<string, Purchase[]>();
    const push = (id: string, p: Purchase) =>
      map.set(id, [...(map.get(id) ?? []), p]);
    for (const o of orders)
      push(o.customerId, { kind: "order", at: o.createdAt, order: o });
    for (const s of sales)
      if (s.customerId)
        push(s.customerId, { kind: "sale", at: s.createdAt, sale: s });
    for (const list of map.values())
      list.sort((x, y) => y.at.localeCompare(x.at));
    return map;
  }, [orders, sales]);

  // Cancelled orders and voided sales still show in the history, but they
  // didn't bring money in, so they don't count towards purchases or spend.
  const stats = useMemo(() => {
    const map = new Map<string, Stats>();
    for (const [id, list] of history) {
      const s: Stats = { count: 0, spent: 0 };
      for (const p of list) {
        const counted =
          p.kind === "order"
            ? p.order.status !== "cancelled"
            : p.sale.status === "completed";
        if (!counted) continue;
        s.count++;
        s.spent += p.kind === "order" ? orderTotal(p.order) : saleTotal(p.sale);
        if (!s.last || p.at > s.last) s.last = p.at;
      }
      map.set(id, s);
    }
    return map;
  }, [history]);

  const source = useMemo(
    () =>
      createLocalSource(customers.items, {
        searchText: (c) => `${c.name} ${c.phone} ${c.city} ${c.address}`,
        filters: {
          segment: (c, value) =>
            value === "vip"
              ? c.vip
              : value === "repeat"
                ? (stats.get(c.id)?.count ?? 0) >= 2
                : true,
          city: (c, value) => c.city.trim() === value,
        },
        sorters: {
          name: (c) => c.name,
          city: (c) => c.city,
          purchases: (c) => stats.get(c.id)?.count ?? 0,
          spent: (c) => stats.get(c.id)?.spent ?? 0,
          last: (c) => stats.get(c.id)?.last ?? "",
        },
      }),
    [customers.items, stats],
  );
  const table = useServerTable({
    source,
    filterKeys: ["segment", "city"],
    defaults: { sort: { id: "name", desc: false } },
  });
  const filter = (table.query.filters.segment ?? "all") as Segment;
  const cityFilter = table.query.filters.city ?? "all";
  const filtersActive =
    cityFilter !== "all" || table.query.search.trim() !== "";

  // Every city a customer lives in, alphabetical, without blanks or repeats.
  const cities = useMemo(
    () =>
      [...new Set(customers.items.map((c) => c.city.trim()).filter(Boolean))].sort(
        (x, y) => x.localeCompare(y, locale),
      ),
    [customers.items, locale],
  );

  if (!can("customers")) return <NoAccess />;
  if (!customers.hydrated || !ordersHydrated || !salesHydrated)
    return <LoadingRows />;

  const canEdit = can("customers", "edit");
  const canDelete = can("customers", "delete");
  // Orders only point at the customer, so a customer with orders is kept:
  // deleting them would leave those orders with no name or phone.
  const hasOrders = (id: string) => orders.some((o) => o.customerId === id);
  const askDelete = (ids: string[]) => {
    if (ids.every(hasOrders)) {
      toast.error(a.customers.cannotDeleteWithOrders);
      return;
    }
    setConfirm(ids);
  };
  const pendingHasHistory = confirm?.some(hasOrders);
  const viewHref = (c: Customer) =>
    `${href("/admin/customers/view/")}?id=${encodeURIComponent(c.id)}`;

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: a.common.name,
      sortable: true,
      cell: (c) => (
        <div className="flex min-w-[150px] items-center gap-3">
          <Avatar>
            <AvatarFallback className="text-xs font-bold">
              {c.name.slice(0, 1)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate font-bold">
              {c.name}
              {c.vip && (
                <StatusBadge tone="info">{a.customers.vip}</StatusBadge>
              )}
            </div>
            <div className="text-[10px] text-muted-foreground" dir="ltr">
              {c.phone}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "city",
      header: a.common.city,
      label: a.common.city,
      sortable: true,
      hideBelow: "md",
      cell: (c) => c.city || "—",
    },
    {
      key: "purchases",
      header: a.customers.purchases,
      label: a.customers.purchases,
      sortable: true,
      cell: (c) => (
        <span className="font-semibold tabular-nums">
          {stats.get(c.id)?.count ?? 0}
        </span>
      ),
    },
    {
      key: "spent",
      header: a.customers.spent,
      label: a.customers.spent,
      sortable: true,
      hideBelow: "sm",
      cell: (c) => (
        <span className="whitespace-nowrap font-bold tabular-nums">
          {price(stats.get(c.id)?.spent ?? 0)}
        </span>
      ),
    },
    {
      key: "last",
      header: a.customers.lastOrder,
      label: a.customers.lastOrder,
      sortable: true,
      hideBelow: "lg",
      cell: (c) => {
        const last = stats.get(c.id)?.last;
        return (
          <span className="whitespace-nowrap text-muted-foreground">
            {last ? formatDate(last, locale) : "—"}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (c) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(c) : undefined}
          onDelete={canDelete ? () => askDelete([c.id]) : undefined}
        >
          <IconAction
            label={a.common.view}
            onClick={() => router.push(viewHref(c))}
          >
            <Eye />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.customers}
        subtitle={a.customers.subtitle}
        actions={
          can("customers", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.customers.add}
            </Button>
          )
        }
      />

      {/* Row 1: segment tabs. Row 2: search and city. Each keeps the other when it changes. */}
      <div className="space-y-3">
        <FilterTabs
          label={a.nav.customers}
          value={filter}
          onChange={(value) => table.setFilter("segment", value)}
          options={[
            { id: "all", label: a.common.all, count: customers.items.length },
            {
              id: "vip",
              label: a.customers.vip,
              count: customers.items.filter((c) => c.vip).length,
            },
            {
              id: "repeat",
              label: a.customers.repeat,
              count: customers.items.filter(
                (c) => (stats.get(c.id)?.count ?? 0) >= 2,
              ).length,
            },
          ]}
        />
        <FilterRow
          onClear={
            filtersActive
              ? () => table.setQuery({ search: "", filters: { city: "all" } })
              : undefined
          }
        >
          <SearchInput value={table.query.search} onChange={table.setSearch} />
          <Select
            items={[
              { value: "all", label: `${a.common.city}: ${a.common.all}` },
              ...cities.map((c) => ({ value: c, label: c })),
            ]}
            value={cityFilter}
            onValueChange={(v) => v && table.setFilter("city", v)}
          >
            <SelectTrigger
              aria-label={a.common.city}
              className="h-9 w-full bg-card sm:w-auto sm:min-w-40"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.common.city}: {a.common.all}
              </SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      </div>

      <Panel>
        {canDelete && (
          <BulkBar count={selected.length} onClear={() => setSelected([])}>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setConfirm(selected)}
            >
              {a.common.deleteSelected}
            </Button>
          </BulkBar>
        )}
        <DataTable
          table={table}
          columns={columns}
          rowKey={(c) => c.id}
          selected={canDelete ? selected : undefined}
          onSelectedChange={canDelete ? setSelected : undefined}
          onRowClick={(c) => router.push(viewHref(c))}
        />
      </Panel>

      {editing && (
        <CustomerForm
          customer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete
              ? () => {
                  askDelete([editing.id]);
                  setEditing(null);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        body={pendingHasHistory ? a.customers.hasOrders : undefined}
        onConfirm={() => {
          if (!confirm) return;
          const ids = confirm.filter((id) => !hasOrders(id));
          for (const c of customers.items.filter((x) =>
            ids.includes(x.id),
          )) {
            logActivity({
              module: "customers",
              action: "delete",
              target: c.name,
              targetId: c.id,
            });
          }
          customers.removeMany(ids);
          setSelected((prev) => prev.filter((id) => !ids.includes(id)));
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
