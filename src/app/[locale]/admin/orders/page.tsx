"use client";

import { ChevronDown, List, Map as MapIcon, MapPin, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import { OrderLocationPicker, OrdersMapView } from "@/components/admin/order-map";
import {
  BulkBar,
  ChoicePills,
  ConfirmDialog,
  FilterChips,
  FormDialog,
  IconAction,
  LoadingRows,
  NoAccess,
  NumberInput,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  SelectInput,
  StatusBadge,
  Switch,
  TextArea,
  Toolbar,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_MAP_CENTER,
  locationForCustomer,
  locationForStoreBranch,
  resolveOrderLocation,
} from "@/lib/admin/locations";
import { useCustomers, useOrders, useSession, useStock } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { orderStatusTone } from "@/lib/admin/tones";
import {
  newId,
  orderPairs,
  orderSubtotal,
  orderTotal,
  type Channel,
  type Order,
  type OrderItem,
  type OrderLocation,
  type OrderStatus,
} from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";

const statuses: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
const channels: Channel[] = ["whatsapp", "instagram", "store"];

export default function OrdersPage() {
  const searchParams = useSearchParams();
  const { a, locale, price } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const { items: customers } = useCustomers();

  const [view, setView] = useState<"table" | "map">(() =>
    searchParams.get("view") === "map" ? "map" : "table",
  );
  const [selectedMapOrderId, setSelectedMapOrderId] = useState<string | null>(
    () => searchParams.get("order") || null,
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Order | "new" | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const source = useMemo(
    () =>
      createLocalSource(orders.items, {
        searchText: (o) => {
          const c = customerById.get(o.customerId);
          const loc = resolveOrderLocation(o, c);
          return `#${o.number} ${c?.name ?? ""} ${c?.phone ?? ""} ${loc.city ?? ""} ${loc.address ?? ""} ${loc.label ?? ""} ${o.items.map((i) => i.name).join(" ")}`;
        },
        filters: { status: (o, value) => o.status === value },
        sorters: {
          number: (o) => o.number,
          customer: (o) => customerById.get(o.customerId)?.name,
          location: (o) => resolveOrderLocation(o, customerById.get(o.customerId)).city ?? "",
          items: (o) => orderPairs(o),
          channel: (o) => o.channel,
          total: (o) => orderTotal(o),
          status: (o) => statuses.indexOf(o.status),
        },
      }),
    [orders.items, customerById],
  );
  const table = useServerTable({
    source,
    filterKeys: ["status"],
    defaults: { sort: { id: "number", desc: true } },
  });
  const filter = (table.query.filters.status ?? "all") as OrderStatus | "all";

  // Same status + search filter applied to the Map view so both tabs stay in sync
  const mapOrders = useMemo(() => {
    const q = table.query.search.trim().toLowerCase();
    return orders.items.filter((o) => {
      if (filter !== "all" && o.status !== filter) return false;
      if (!q) return true;
      const c = customerById.get(o.customerId);
      const loc = resolveOrderLocation(o, c);
      const haystack = `#${o.number} ${c?.name ?? ""} ${c?.phone ?? ""} ${loc.city ?? ""} ${loc.address ?? ""} ${loc.label ?? ""} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [orders.items, filter, table.query.search, customerById]);

  if (!can("orders")) return <NoAccess />;
  if (!orders.hydrated) return <LoadingRows />;

  const canEdit = can("orders", "edit");
  const canDelete = can("orders", "delete");

  const showOrderOnMap = (order: Order) => {
    setSelectedMapOrderId(order.id);
    setView("map");
  };

  const columns: Column<Order>[] = [
    {
      key: "number",
      header: a.orders.order,
      sortable: true,
      cell: (o) => (
        <div>
          <div className="font-bold font-mono">#{o.number}</div>
          <div className="text-[10px] text-muted-foreground whitespace-nowrap">
            {formatDate(o.createdAt, locale)}
          </div>
        </div>
      ),
    },
    {
      key: "customer",
      header: a.orders.customer,
      label: a.orders.customer,
      sortable: true,
      cell: (o) => {
        const c = customerById.get(o.customerId);
        return (
          <div className="min-w-[120px]">
            <div className="font-semibold">{c?.name ?? a.customers.unknown}</div>
            {c && (
              <div className="text-[10px] text-muted-foreground" dir="ltr">
                {c.phone}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "location",
      header: a.orders.location,
      label: a.orders.location,
      sortable: true,
      hideBelow: "md",
      cell: (o) => {
        const loc = resolveOrderLocation(o, customerById.get(o.customerId));
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              showOrderOnMap(o);
            }}
            title={a.orders.showOnMap}
            className="group flex items-start gap-1.5 max-w-[180px] text-start cursor-pointer"
          >
            <MapPin className="size-3.5 text-raven-red shrink-0 mt-0.5 transition-transform group-hover:scale-110" />
            <div className="min-w-0">
              <div className="font-medium truncate group-hover:underline">
                {loc.city || "—"}
              </div>
              {loc.address && (
                <div className="text-[10px] text-muted-foreground truncate">
                  {loc.address}
                </div>
              )}
            </div>
          </button>
        );
      },
    },
    {
      key: "items",
      header: a.orders.items,
      label: a.orders.items,
      sortable: true,
      hideBelow: "lg",
      cell: (o) => (
        <div className="max-w-[200px]">
          <div className="truncate">{o.items[0]?.name}</div>
          <div className="text-[10px] text-muted-foreground">
            {orderPairs(o)} {orderPairs(o) === 1 ? a.common.pair : a.common.pairs}
            {o.items.length > 1 && ` · +${o.items.length - 1}`}
          </div>
        </div>
      ),
    },
    {
      key: "channel",
      header: a.orders.channel,
      label: a.orders.channel,
      sortable: true,
      hideBelow: "lg",
      cell: (o) => a.orders.channels[o.channel],
    },
    {
      key: "total",
      header: a.orders.total,
      label: a.orders.total,
      sortable: true,
      cell: (o) => (
        <span className="font-bold tabular-nums whitespace-nowrap">{price(orderTotal(o))}</span>
      ),
    },
    {
      key: "status",
      header: a.common.status,
      label: a.common.status,
      sortable: true,
      cell: (o) =>
        canEdit ? (
          <div onClick={(e) => e.stopPropagation()}>
            <StatusMenu
              value={o.status}
              onChange={(status) => {
                orders.update(o.id, { status });
                toast.success(a.common.saved);
              }}
              trigger={
                <button
                  type="button"
                  className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  <StatusBadge tone={orderStatusTone[o.status]}>
                    {a.orders.statuses[o.status]}
                    <ChevronDown className="size-3 opacity-60" />
                  </StatusBadge>
                </button>
              }
            />
          </div>
        ) : (
          <StatusBadge tone={orderStatusTone[o.status]}>{a.orders.statuses[o.status]}</StatusBadge>
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (o) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(o) : undefined}
          onDelete={canDelete ? () => setConfirm([o.id]) : undefined}
        >
          <IconAction label={a.orders.showOnMap} onClick={() => showOrderOnMap(o)}>
            <MapPin />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.orders}
        subtitle={a.orders.subtitle}
        actions={
          can("orders", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.orders.add}
            </Button>
          )
        }
      />

      <Toolbar>
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("status", value)}
          options={[
            { id: "all" as const, label: a.common.all, count: orders.items.length },
            ...statuses.map((s) => ({
              id: s,
              label: a.orders.statuses[s],
              count: orders.items.filter((o) => o.status === s).length,
            })),
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </Toolbar>

      <Tabs
        value={view}
        onValueChange={(v) => {
          if (v === "table" || v === "map") setView(v);
        }}
        className="gap-4"
      >
        <TabsList className="h-10 p-1">
          <TabsTrigger value="table" className="px-4 gap-2">
            <List className="size-4" />
            <span>{a.orders.tabTable}</span>
          </TabsTrigger>
          <TabsTrigger value="map" className="px-4 gap-2">
            <MapIcon className="size-4" />
            <span>{a.orders.tabMap}</span>
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
              {mapOrders.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="table">
          <Panel>
            <BulkBar count={selected.length} onClear={() => setSelected([])}>
              {canEdit && (
                <StatusMenu
                  onChange={(status) => {
                    selected.forEach((id) => orders.update(id, { status }));
                    toast.success(a.common.saved);
                    setSelected([]);
                  }}
                  trigger={
                    <Button size="sm" variant="outline">
                      {a.common.status}
                      <ChevronDown data-icon="inline-end" />
                    </Button>
                  }
                />
              )}
              {canDelete && (
                <Button size="sm" variant="destructive" onClick={() => setConfirm(selected)}>
                  {a.common.deleteSelected}
                </Button>
              )}
            </BulkBar>
            <DataTable
              table={table}
              columns={columns}
              rowKey={(o) => o.id}
              selected={canEdit || canDelete ? selected : undefined}
              onSelectedChange={canEdit || canDelete ? setSelected : undefined}
              onRowClick={canEdit ? setEditing : showOrderOnMap}
            />
          </Panel>
        </TabsContent>

        <TabsContent value="map">
          <OrdersMapView
            orders={mapOrders}
            customerById={customerById}
            selectedOrderId={selectedMapOrderId}
            onSelectOrder={setSelectedMapOrderId}
            onEditOrder={canEdit ? (order) => setEditing(order) : undefined}
            onChangeStatus={
              canEdit
                ? (orderId, status) => {
                    orders.update(orderId, { status });
                    toast.success(a.common.saved);
                  }
                : undefined
            }
            canEdit={canEdit}
          />
        </TabsContent>
      </Tabs>

      {editing && (
        <OrderForm
          key={editing === "new" ? "new" : editing.id}
          order={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(savedId) => {
            if (view === "map") setSelectedMapOrderId(savedId);
          }}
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
        onConfirm={() => {
          if (!confirm) return;
          orders.removeMany(confirm);
          setSelected((prev) => prev.filter((id) => !confirm.includes(id)));
          if (selectedMapOrderId && confirm.includes(selectedMapOrderId)) {
            setSelectedMapOrderId(null);
          }
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

type Line = OrderItem & { key: string };

function OrderForm({
  order,
  onClose,
  onSaved,
  onDelete,
}: {
  order: Order | null;
  onClose: () => void;
  onSaved?: (orderId: string) => void;
  onDelete?: () => void;
}) {
  const { a, price, size: fmtSize } = useAdminI18n();
  const orders = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, applyStock } = useStock();

  const initialCustomer = customers.find((c) => c.id === order?.customerId);

  const [customerId, setCustomerId] = useState(order?.customerId ?? "");
  const [channel, setChannel] = useState<Channel>(order?.channel ?? "whatsapp");
  const [status, setStatus] = useState<OrderStatus>(order?.status ?? "pending");
  const [lines, setLines] = useState<Line[]>(
    order?.items.map((it, i) => ({ ...it, key: String(i) })) ?? [],
  );
  const [deliveryFee, setDeliveryFee] = useState(order?.deliveryFee ?? site.deliveryFee);
  const [discount, setDiscount] = useState(order?.discount ?? 0);
  const [note, setNote] = useState(order?.note ?? "");
  const [deduct, setDeduct] = useState(true);
  const [pinTouched, setPinTouched] = useState(Boolean(order?.location));
  const [location, setLocation] = useState<OrderLocation>(() => {
    if (order) {
      const resolved = resolveOrderLocation(order, initialCustomer);
      return {
        lat: resolved.lat,
        lng: resolved.lng,
        city: resolved.city,
        address: resolved.address,
        label: resolved.label,
      };
    }
    return {
      lat: DEFAULT_MAP_CENTER.lat,
      lng: DEFAULT_MAP_CENTER.lng,
      city: "Sulaymaniyah",
      address: "",
      label: "",
    };
  });

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    if (!order && !pinTouched && channel !== "store") {
      const nextCust = customers.find((c) => c.id === nextCustomerId);
      if (nextCust) {
        setLocation(locationForCustomer(nextCust));
      }
    }
  };

  const handleChannelChange = (nextChannel: Channel) => {
    setChannel(nextChannel);
    if (!order && !pinTouched) {
      if (nextChannel === "store") {
        setLocation(locationForStoreBranch("new-store-order"));
        setDeliveryFee(0);
      } else {
        setDeliveryFee(site.deliveryFee);
        if (selectedCustomer) {
          setLocation(locationForCustomer(selectedCustomer));
        }
      }
    }
  };

  const syncFromCustomer = () => {
    if (!selectedCustomer) return;
    setLocation(locationForCustomer(selectedCustomer));
    setPinTouched(true);
    toast.success(a.orders.locationFound);
  };

  const subtotal = orderSubtotal({ items: lines });
  const total = Math.max(0, subtotal + deliveryFee - discount);

  const addLine = () => {
    const p = products.find((x) => x.price > 0) ?? products[0];
    if (!p) return;
    setLines((prev) => [
      ...prev,
      { key: newId("ln"), slug: p.slug, name: p.name, size: p.sizes[0], qty: 1, price: p.price },
    ]);
  };

  const patchLine = (key: string, changes: Partial<OrderItem>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const submit = () => {
    if (!customerId) {
      toast.error(a.common.required);
      return;
    }
    const items: OrderItem[] = lines
      .filter((l) => l.slug && l.qty > 0)
      .map((l) => ({ slug: l.slug, name: l.name, size: l.size, qty: l.qty, price: l.price }));
    if (items.length === 0) {
      toast.error(a.orders.needItems);
      return;
    }

    const cleanedLocation: OrderLocation = {
      lat: location.lat,
      lng: location.lng,
      city: location.city?.trim() || selectedCustomer?.city || "Sulaymaniyah",
      address: location.address?.trim() || selectedCustomer?.address || "",
      label: location.label?.trim() || undefined,
    };

    const data = {
      customerId,
      channel,
      status,
      items,
      deliveryFee,
      discount,
      note: note.trim(),
      location: cleanedLocation,
    };

    if (order) {
      orders.update(order.id, data);
      onSaved?.(order.id);
      toast.success(a.common.saved);
    } else {
      const id = newId("ord");
      const number = Math.max(1000, ...orders.items.map((o) => o.number)) + 1;
      orders.create({ id, number, createdAt: new Date().toISOString(), ...data });
      if (deduct && status !== "cancelled") {
        applyStock(
          items.flatMap((item) => {
            const product = products.find((x) => x.slug === item.slug);
            return product && product.sizes.includes(item.size)
              ? [
                  {
                    product,
                    size: item.size,
                    delta: -item.qty,
                    reason: "sale" as const,
                    note: `#${number}`,
                  },
                ]
              : [];
          }),
        );
      }
      onSaved?.(id);
      toast.success(a.common.created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={order ? `${a.orders.edit} #${order.number}` : a.orders.add}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <SelectInput
        label={a.orders.customer}
        required
        value={customerId}
        onChange={handleCustomerChange}
        placeholder={a.orders.chooseCustomer}
        options={customers.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone}` }))}
      />

      <div className="grid sm:grid-cols-2 gap-4">
        <ChoicePills
          label={a.orders.channel}
          value={channel}
          onChange={handleChannelChange}
          options={channels.map((c) => ({ value: c, label: a.orders.channels[c] }))}
        />
        <SelectInput
          label={a.common.status}
          value={status}
          onChange={setStatus}
          options={statuses.map((s) => ({ value: s, label: a.orders.statuses[s] }))}
        />
      </div>

      {/* Interactive Delivery Location Map Picker */}
      <OrderLocationPicker
        value={location}
        onChange={(next) => {
          setPinTouched(true);
          setLocation(next);
        }}
        customer={selectedCustomer}
        onUseCustomerAddress={selectedCustomer ? syncFromCustomer : undefined}
      />

      {/* Line items */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">
            {a.orders.items}
            <span className="text-destructive ms-0.5">*</span>
          </span>
          <Button type="button" size="sm" variant="outline" onClick={addLine}>
            <Plus data-icon="inline-start" />
            {a.orders.addLine}
          </Button>
        </div>

        {lines.length === 0 && (
          <Empty className="border py-6">
            <EmptyHeader>
              <EmptyDescription>{a.orders.needItems}</EmptyDescription>
            </EmptyHeader>
            <Button type="button" size="sm" variant="outline" onClick={addLine}>
              <Plus data-icon="inline-start" />
              {a.orders.addLine}
            </Button>
          </Empty>
        )}

        {lines.map((line) => {
          const product = products.find((p) => p.slug === line.slug);
          const sizes = product?.sizes ?? [line.size];
          return (
            <div key={line.key} className="rounded-lg border p-3 grid grid-cols-12 gap-2 items-end">
              <div className="col-span-12 sm:col-span-5">
                <SelectInput
                  label={a.orders.product}
                  value={line.slug}
                  onChange={(slug) => {
                    const p = products.find((x) => x.slug === slug);
                    if (p) {
                      patchLine(line.key, { slug, name: p.name, price: p.price, size: p.sizes[0] });
                    }
                  }}
                  options={[
                    ...(product ? [] : [{ value: line.slug, label: line.name }]),
                    ...products.map((p) => ({ value: p.slug, label: `${p.name} · ${p.code}` })),
                  ]}
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <SelectInput
                  label={a.orders.size}
                  value={line.size}
                  onChange={(size) => patchLine(line.key, { size })}
                  options={sizes.map((s) => ({
                    value: s,
                    label: product ? `${fmtSize(s)} (${qtyOf(product, s)})` : fmtSize(s),
                  }))}
                />
              </div>
              <div className="col-span-3 sm:col-span-2">
                <NumberInput
                  label={a.orders.qty}
                  value={line.qty}
                  min={1}
                  onChange={(qty) => patchLine(line.key, { qty })}
                />
              </div>
              <div className="col-span-5 sm:col-span-3 flex items-end gap-1">
                <div className="flex-1">
                  <NumberInput
                    label={a.orders.unitPrice}
                    value={line.price}
                    onChange={(p) => patchLine(line.key, { price: p })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  aria-label={a.common.delete}
                  className="mb-0.5 size-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <NumberInput label={a.orders.deliveryFee} value={deliveryFee} onChange={setDeliveryFee} />
        <NumberInput label={a.orders.discount} value={discount} onChange={setDiscount} />
      </div>

      <div className="rounded-lg bg-muted/60 p-3 space-y-1.5 text-xs">
        <Row label={a.orders.subtotal} value={price(subtotal)} />
        <Row label={a.orders.deliveryFee} value={price(deliveryFee)} />
        {discount > 0 && <Row label={a.orders.discount} value={`− ${price(discount)}`} />}
        <div className="border-t border-border pt-1.5">
          <Row label={a.orders.total} value={price(total)} strong />
        </div>
      </div>

      <TextArea label={`${a.common.notes} (${a.common.optional})`} value={note} onChange={setNote} />

      {!order && <Switch label={a.orders.deductStock} checked={deduct} onChange={setDeduct} />}
    </FormDialog>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between ${strong ? "font-extrabold text-sm" : "text-muted-foreground"}`}
    >
      <span>{label}</span>
      <span className={`tabular-nums ${strong ? "text-foreground" : "text-foreground font-semibold"}`}>
        {value}
      </span>
    </div>
  );
}

/** Status picker as a menu; with no `value` it acts as a bulk "set status to…" action. */
function StatusMenu({
  value,
  onChange,
  trigger,
}: {
  value?: OrderStatus;
  onChange: (status: OrderStatus) => void;
  trigger: React.ReactElement;
}) {
  const { a } = useAdminI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{a.common.status}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={value ?? null}
            onValueChange={(next) => onChange(next as OrderStatus)}
          >
            {statuses.map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {a.orders.statuses[s]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
