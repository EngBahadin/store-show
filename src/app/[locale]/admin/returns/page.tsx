"use client";

import { Info, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ChoicePills,
  ConfirmDialog,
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
  StatusBadge,
  TextArea,
  Toolbar,
} from "@/components/admin/ui";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useReturns, useSession, useStock } from "@/lib/admin/stores";
import { returnStatusTone } from "@/lib/admin/tones";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import {
  newId,
  type ReturnKind,
  type ReturnReason,
  type ReturnRequest,
  type ReturnStatus,
} from "@/lib/admin/types";
import { useSeller } from "@/lib/store/seller-store";

const statuses: ReturnStatus[] = ["requested", "approved", "completed", "rejected"];
const reasons: ReturnReason[] = ["size", "defect", "changed-mind", "wrong-item", "other"];
const kinds: ReturnKind[] = ["return", "exchange"];

export default function ReturnsPage() {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const returns = useReturns();
  const { items: orders } = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();

  const [editing, setEditing] = useState<ReturnRequest | "new" | null>(null);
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
          onEdit={canEdit ? () => setEditing(r) : undefined}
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
            <Button onClick={() => setEditing("new")}>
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
        <DataTable table={table} columns={columns} rowKey={(r) => r.id} onRowClick={canEdit ? setEditing : undefined} />
      </Panel>

      {editing && (
        <ReturnForm
          request={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete
              ? () => {
                  setConfirm(editing.id);
                  setEditing(null);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          returns.remove(confirm);
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function ReturnForm({
  request,
  onClose,
  onDelete,
}: {
  request: ReturnRequest | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a, size: fmtSize } = useAdminI18n();
  const returns = useReturns();
  const { items: orders } = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, applyStock } = useStock();

  const eligible = useMemo(
    () => [...orders].filter((o) => o.status !== "cancelled").sort((x, y) => y.number - x.number),
    [orders],
  );

  const [orderId, setOrderId] = useState(request?.orderId ?? "");
  const order = orders.find((o) => o.id === orderId);
  const [itemKey, setItemKey] = useState(request ? `${request.slug}|${request.size}` : "");
  const [slug, sizeText] = itemKey.split("|");
  const size = Number(sizeText);
  const item = order?.items.find((i) => i.slug === slug && i.size === size);
  const product = products.find((p) => p.slug === slug);

  const [type, setType] = useState<ReturnKind>(request?.type ?? "exchange");
  const [newSize, setNewSize] = useState<number | "">(request?.newSize ?? "");
  const [reason, setReason] = useState<ReturnReason>(request?.reason ?? "size");
  const [status, setStatus] = useState<ReturnStatus>(request?.status ?? "requested");
  const [refund, setRefund] = useState(request?.refund ?? 0);
  const [note, setNote] = useState(request?.note ?? "");

  const pickOrder = (id: string) => {
    setOrderId(id);
    const first = orders.find((o) => o.id === id)?.items[0];
    setItemKey(first ? `${first.slug}|${first.size}` : "");
    if (first) setRefund(first.price);
  };

  const submit = () => {
    if (!order || !item) {
      toast.error(a.returns.needOrder);
      return;
    }
    if (type === "exchange" && newSize === "") {
      toast.error(a.common.required);
      return;
    }
    const data = {
      orderId,
      type,
      slug: item.slug,
      size: item.size,
      newSize: type === "exchange" ? (newSize as number) : undefined,
      reason,
      status,
      refund: type === "return" ? refund : 0,
      note: note.trim(),
    };

    if (request) returns.update(request.id, data);
    else returns.create({ id: newId("ret"), createdAt: new Date().toISOString(), ...data });

    // Settling a request moves the pairs: the returned one comes back on the
    // shelf, and for an exchange the replacement leaves it.
    if (status === "completed" && request?.status !== "completed" && product) {
      const note = `#${order.number}`;
      applyStock([
        { product, size: item.size, delta: 1, reason: "return", note },
        ...(type === "exchange" && typeof newSize === "number"
          ? [{ product, size: newSize, delta: -1, reason: "sale" as const, note }]
          : []),
      ]);
    }

    toast.success(request ? a.common.saved : a.common.created);
    onClose();
  };

  const customerOf = (customerId: string) => customers.find((c) => c.id === customerId)?.name ?? a.customers.unknown;

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={request ? a.returns.edit : a.returns.add}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <SelectInput
        label={a.returns.order}
        required
        value={orderId}
        onChange={pickOrder}
        placeholder={a.returns.chooseOrder}
        options={eligible.map((o) => ({ value: o.id, label: `#${o.number} · ${customerOf(o.customerId)}` }))}
      />

      {order && (
        <SelectInput
          label={a.returns.product}
          required
          value={itemKey}
          onChange={(key) => {
            setItemKey(key);
            const [s, z] = key.split("|");
            const it = order.items.find((i) => i.slug === s && i.size === Number(z));
            if (it) setRefund(it.price);
          }}
          options={order.items.map((i) => ({
            value: `${i.slug}|${i.size}`,
            label: `${i.name} · ${a.returns.size} ${fmtSize(i.size)}`,
          }))}
        />
      )}

      <ChoicePills
        label={a.returns.type}
        value={type}
        onChange={setType}
        options={kinds.map((k) => ({ value: k, label: a.returns.types[k] }))}
      />

      <div className="grid grid-cols-2 gap-3">
        {type === "exchange" ? (
          <SelectInput
            label={a.returns.newSize}
            required
            value={newSize}
            onChange={setNewSize}
            placeholder="—"
            options={(product?.sizes ?? []).map((s) => ({
              value: s,
              label: product ? `${fmtSize(s)} (${qtyOf(product, s)})` : fmtSize(s),
            }))}
          />
        ) : (
          <NumberInput label={a.returns.refund} value={refund} onChange={setRefund} />
        )}
        <SelectInput
          label={a.returns.reason}
          value={reason}
          onChange={setReason}
          options={reasons.map((r) => ({ value: r, label: a.returns.reasons[r] }))}
        />
      </div>

      <SelectInput
        label={a.common.status}
        value={status}
        onChange={setStatus}
        options={statuses.map((s) => ({ value: s, label: a.returns.statuses[s] }))}
      />
      <TextArea label={`${a.common.notes} (${a.common.optional})`} value={note} onChange={setNote} />
      <Alert>
        <Info />
        <AlertDescription className="text-xs">{a.returns.restockHint}</AlertDescription>
      </Alert>
    </FormDialog>
  );
}
