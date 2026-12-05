"use client";

import { ChevronDown, Eye, List, Map as MapIcon, MapPin, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import { OrdersMapView } from "@/components/admin/order-map";
import {
  deleteOrders,
  ORDER_STATUSES,
  OrderStatusMenu,
  setOrderStatus,
} from "@/components/admin/order-status";
import {
  BulkBar,
  ConfirmDialog,
  FilterChips,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
  Toolbar,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { resolveOrderLocation } from "@/lib/admin/locations";
import { useCustomers, useOrders, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { orderStatusTone } from "@/lib/admin/tones";
import { orderTotal, type Order, type OrderStatus } from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";

export default function OrdersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { a, locale, price, href } = useAdminI18n();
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
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const searchTextOf = (o: Order) => {
    const c = customerById.get(o.customerId);
    const loc = resolveOrderLocation(o, c);
    return `#${o.number} ${c?.name ?? ""} ${c?.phone ?? ""} ${loc.city ?? ""} ${loc.address ?? ""} ${loc.label ?? ""} ${o.items.map((i) => i.name).join(" ")}`;
  };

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
          channel: (o) => o.channel,
          total: (o) => orderTotal(o),
          status: (o) => ORDER_STATUSES.indexOf(o.status),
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

  // Same status + search filter applied to the map so both views stay in sync.
  const q = table.query.search.trim().toLowerCase();
  const mapOrders = orders.items.filter(
    (o) => (filter === "all" || o.status === filter) && (!q || searchTextOf(o).toLowerCase().includes(q)),
  );

  if (!can("orders")) return <NoAccess />;
  if (!orders.hydrated) return <LoadingRows />;

  const canEdit = can("orders", "edit");
  const canDelete = can("orders", "delete");

  const viewHref = (o: Order) => `${href("/admin/orders/view/")}?id=${encodeURIComponent(o.id)}`;
  const openOrder = (o: Order) => router.push(viewHref(o));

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
            className="group flex items-start gap-1.5 max-w-[200px] text-start cursor-pointer"
          >
            <MapPin className="size-3.5 text-raven-red shrink-0 mt-0.5 transition-transform group-hover:scale-110" />
            <div className="min-w-0">
              <div className="font-medium truncate group-hover:underline">{loc.city || "—"}</div>
              {loc.address && (
                <div className="text-[10px] text-muted-foreground truncate">{loc.address}</div>
              )}
            </div>
          </button>
        );
      },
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
            <OrderStatusMenu
              value={o.status}
              onChange={(status) => {
                setOrderStatus(o, status);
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
          onEdit={
            canEdit
              ? () => router.push(`${href("/admin/orders/edit/")}?id=${encodeURIComponent(o.id)}`)
              : undefined
          }
          onDelete={canDelete ? () => setConfirm([o.id]) : undefined}
        >
          <IconAction label={a.orders.viewOrder} onClick={() => openOrder(o)}>
            <Eye />
          </IconAction>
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
            <Button nativeButton={false} render={<Link href={href("/admin/orders/new/")} />}>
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
            ...ORDER_STATUSES.map((s) => ({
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
                <OrderStatusMenu
                  onChange={(status) => {
                    for (const o of orders.items.filter((x) => selected.includes(x.id))) {
                      setOrderStatus(o, status);
                    }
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
              onRowClick={openOrder}
            />
          </Panel>
        </TabsContent>

        <TabsContent value="map">
          <OrdersMapView
            orders={mapOrders}
            customerById={customerById}
            selectedOrderId={selectedMapOrderId}
            onSelectOrder={setSelectedMapOrderId}
            viewHref={viewHref}
            onChangeStatus={
              canEdit
                ? (order, status) => {
                    setOrderStatus(order, status);
                    toast.success(a.common.saved);
                  }
                : undefined
            }
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          deleteOrders(orders.items.filter((o) => confirm.includes(o.id)));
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
