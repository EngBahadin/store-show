"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  BulkBar,
  ConfirmDialog,
  FilterChips,
  FormDialog,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
  Switch,
  TextArea,
  TextInput,
  Toolbar,
} from "@/components/admin/ui";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useCustomers, useOrders, useSession } from "@/lib/admin/stores";
import { orderStatusTone } from "@/lib/admin/tones";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { newId, orderTotal, type Customer, type Order } from "@/lib/admin/types";

type Stats = { count: number; spent: number; last?: string };

export default function CustomersPage() {
  const { a, locale, price } = useAdminI18n();
  const { can } = useSession();
  const customers = useCustomers();
  const { items: orders } = useOrders();

  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const stats = useMemo(() => {
    const map = new Map<string, Stats>();
    for (const o of orders) {
      const s = map.get(o.customerId) ?? { count: 0, spent: 0 };
      s.count++;
      if (o.status !== "cancelled") s.spent += orderTotal(o);
      if (!s.last || o.createdAt > s.last) s.last = o.createdAt;
      map.set(o.customerId, s);
    }
    return map;
  }, [orders]);

  const source = useMemo(
    () =>
      createLocalSource(customers.items, {
        searchText: (c) => `${c.name} ${c.phone} ${c.city}`,
        filters: {
          segment: (c, value) =>
            value === "vip" ? c.vip : value === "repeat" ? (stats.get(c.id)?.count ?? 0) >= 2 : true,
        },
        sorters: {
          name: (c) => c.name,
          city: (c) => c.city,
          orders: (c) => stats.get(c.id)?.count ?? 0,
          spent: (c) => stats.get(c.id)?.spent ?? 0,
          last: (c) => stats.get(c.id)?.last ?? "",
        },
      }),
    [customers.items, stats],
  );
  const table = useServerTable({ source, filterKeys: ["segment"], defaults: { sort: { id: "name", desc: false } } });
  const filter = (table.query.filters.segment ?? "all") as "all" | "vip" | "repeat";

  if (!can("customers")) return <NoAccess />;
  if (!customers.hydrated) return <LoadingRows />;

  const canEdit = can("customers", "edit");
  const canDelete = can("customers", "delete");
  const pendingHasOrders = confirm?.some((id) => stats.has(id));

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: a.common.name,
      sortable: true,
      cell: (c) => (
        <div className="flex items-center gap-3 min-w-[150px]">
          <Avatar>
            <AvatarFallback className="text-xs font-bold">{c.name.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="font-bold truncate flex items-center gap-1.5">
              {c.name}
              {c.vip && <StatusBadge tone="info">{a.customers.vip}</StatusBadge>}
            </div>
            <div className="text-[10px] text-muted-foreground" dir="ltr">
              {c.phone}
            </div>
          </div>
        </div>
      ),
    },
    { key: "city", label: a.common.city, sortable: true, header: a.common.city, hideBelow: "md", cell: (c) => c.city || "—" },
    {
      key: "orders",
      header: a.customers.orders,
      label: a.customers.orders,
      sortable: true,
      cell: (c) => <span className="tabular-nums font-semibold">{stats.get(c.id)?.count ?? 0}</span>,
    },
    {
      key: "spent",
      header: a.customers.spent,
      label: a.customers.spent,
      sortable: true,
      hideBelow: "sm",
      cell: (c) => <span className="tabular-nums font-bold whitespace-nowrap">{price(stats.get(c.id)?.spent ?? 0)}</span>,
    },
    {
      key: "last",
      header: a.customers.lastOrder,
      label: a.customers.lastOrder,
      sortable: true,
      hideBelow: "lg",
      cell: (c) => {
        const last = stats.get(c.id)?.last;
        return <span className="text-muted-foreground whitespace-nowrap">{last ? formatDate(last, locale) : "—"}</span>;
      },
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (c) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(c) : undefined}
          onDelete={canDelete ? () => setConfirm([c.id]) : undefined}
        />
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

      <Toolbar>
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("segment", value)}
          options={[
            { id: "all", label: a.common.all, count: customers.items.length },
            { id: "vip", label: a.customers.vip, count: customers.items.filter((c) => c.vip).length },
            {
              id: "repeat",
              label: `${a.customers.orders} 2+`,
              count: customers.items.filter((c) => (stats.get(c.id)?.count ?? 0) >= 2).length,
            },
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </Toolbar>

      <Panel>
        {canDelete && (
          <BulkBar count={selected.length} onClear={() => setSelected([])}>
            <Button size="sm" variant="destructive" onClick={() => setConfirm(selected)}>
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
          onRowClick={canEdit ? setEditing : undefined}
        />
      </Panel>

      {editing && (
        <CustomerForm
          customer={editing === "new" ? null : editing}
          history={editing === "new" ? [] : orders.filter((o) => o.customerId === editing.id)}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete
              ? () => {
                  setConfirm([editing.id]);
                  setEditing(null);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        body={pendingHasOrders ? a.customers.hasOrders : undefined}
        onConfirm={() => {
          if (!confirm) return;
          for (const c of customers.items.filter((x) => confirm.includes(x.id))) {
            logActivity({ module: "customers", action: "delete", target: c.name, targetId: c.id });
          }
          customers.removeMany(confirm);
          setSelected((prev) => prev.filter((id) => !confirm.includes(id)));
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function CustomerForm({
  customer,
  history,
  onClose,
  onDelete,
}: {
  customer: Customer | null;
  history: Order[];
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a, locale, price, href } = useAdminI18n();
  const customers = useCustomers();

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [city, setCity] = useState(customer?.city ?? "Sulaymaniyah");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [vip, setVip] = useState(customer?.vip ?? false);
  const [note, setNote] = useState(customer?.note ?? "");

  const submit = () => {
    if (!name.trim() || !phone.trim()) {
      toast.error(a.common.required);
      return;
    }
    const data = {
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
      vip,
      note: note.trim(),
    };
    if (customer) {
      customers.update(customer.id, data);
      logActivity({ module: "customers", action: "update", target: data.name, targetId: customer.id });
      toast.success(a.common.saved);
    } else {
      const id = newId("cus");
      customers.create({ id, createdAt: new Date().toISOString(), ...data });
      logActivity({ module: "customers", action: "create", target: data.name, targetId: id });
      toast.success(a.common.created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={customer ? a.customers.edit : a.customers.add}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required />
      <div className="grid grid-cols-2 gap-3">
        <TextInput label={a.common.phone} value={phone} onChange={setPhone} type="tel" dir="ltr" required placeholder="0750 000 0000" />
        <TextInput label={a.common.city} value={city} onChange={setCity} />
      </div>
      <TextInput label={a.common.address} value={address} onChange={setAddress} />
      <Switch label={a.customers.vip} checked={vip} onChange={setVip} />
      <TextArea label={`${a.common.notes} (${a.common.optional})`} value={note} onChange={setNote} />

      {customer && (
        <div className="space-y-2 pt-1">
          <div className="text-sm font-medium">
            {a.customers.orders} · {a.customers.since} {formatDate(customer.createdAt, locale)}
          </div>
          {history.length === 0 ? (
            <div className="text-xs text-muted-foreground">—</div>
          ) : (
            <ul className="rounded-lg border divide-y text-xs">
              {[...history]
                .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
                .map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-3 py-2">
                    <Link
                      href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(o.id)}`}
                      className="font-mono font-bold hover:underline"
                    >
                      #{o.number}
                    </Link>
                    <span className="text-muted-foreground">{formatDate(o.createdAt, locale)}</span>
                    <span className="ms-auto tabular-nums font-semibold">{price(orderTotal(o))}</span>
                    <StatusBadge tone={orderStatusTone[o.status]}>{a.orders.statuses[o.status]}</StatusBadge>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </FormDialog>
  );
}
