"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { SummaryRow } from "@/components/admin/order-form";
import { OrderLocationMap } from "@/components/admin/order-map";
import { deleteOrders, OrderStatusMenu, setOrderStatus } from "@/components/admin/order-status";
import { ConfirmDialog, PageHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { productImage } from "@/data/products";
import {
  describeActivity,
  formatDate,
  formatDateTime,
  useAdminI18n,
} from "@/lib/admin/i18n";
import {
  formatCoords,
  googleMapsDirectionsUrl,
  googleMapsUrl,
  nearestBranchDistance,
  resolveOrderLocation,
} from "@/lib/admin/locations";
import { useActivity, useCustomers, useOrders, useReturns, useSession } from "@/lib/admin/stores";
import { activityTone, orderStatusTone, returnStatusTone } from "@/lib/admin/tones";
import {
  orderPairs,
  orderSubtotal,
  orderTotal,
  type Order,
  type OrderStatus,
} from "@/lib/admin/types";
import { formatNumber } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** The normal path an order travels; "cancelled" sits outside it. */
const FLOW: OrderStatus[] = ["pending", "confirmed", "shipped", "delivered"];

export function OrderDetailView({ order }: { order: Order }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { items: customers } = useCustomers();
  const { items: orders } = useOrders();
  const { items: returns } = useReturns();
  const { items: activity } = useActivity();
  const { products } = useSeller();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canEdit = can("orders", "edit");
  const canDelete = can("orders", "delete");
  const customer = customers.find((c) => c.id === order.customerId);
  const loc = resolveOrderLocation(order, customer);
  const nearest = nearestBranchDistance(loc.lat, loc.lng);
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);

  const customerOrders = orders.filter((o) => o.customerId === order.customerId);
  const orderReturns = returns
    .filter((r) => r.orderId === order.id)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const history = activity.filter((e) => e.module === "orders" && e.targetId === order.id);

  const changeStatus = (status: OrderStatus) => {
    setOrderStatus(order, status);
    toast.success(a.common.saved);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(a.common.copied);
    } catch {
      toast.error(a.common.copy);
    }
  };

  const flowIndex = FLOW.indexOf(order.status);
  const whatsapp = customer?.phone.replace(/\D/g, "").replace(/^0/, "964");

  return (
    <>
      <div className="space-y-2">
        <Link
          href={href("/admin/orders/")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" />
          {a.orders.backToOrders}
        </Link>
        <PageHeader
          title={`${a.orders.order} #${order.number}`}
          subtitle={`${formatDateTime(order.createdAt, locale)} · ${a.orders.channels[order.channel]}`}
          actions={
            <>
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link href={`${href("/admin/orders/")}?view=map&order=${encodeURIComponent(order.id)}`} />}
              >
                <MapIcon data-icon="inline-start" />
                {a.orders.showOnMap}
              </Button>
              {canEdit && (
                <Button
                  nativeButton={false}
                  render={<Link href={`${href("/admin/orders/edit/")}?id=${encodeURIComponent(order.id)}`} />}
                >
                  <Pencil data-icon="inline-start" />
                  {a.common.edit}
                </Button>
              )}
              {canDelete && (
                <Button
                  variant="outline"
                  onClick={() => setConfirmDelete(true)}
                  className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 data-icon="inline-start" />
                  {a.common.delete}
                </Button>
              )}
            </>
          }
        />
      </div>

      {/* Status: where the order is on its way, and the switch to move it */}
      <Card size="sm">
        <CardContent className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{a.common.status}</span>
            {canEdit ? (
              <OrderStatusMenu
                value={order.status}
                onChange={changeStatus}
                trigger={
                  <button type="button" className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer">
                    <StatusBadge tone={orderStatusTone[order.status]}>
                      {a.orders.statuses[order.status]}
                      <ChevronDown className="size-3 opacity-60" />
                    </StatusBadge>
                  </button>
                }
              />
            ) : (
              <StatusBadge tone={orderStatusTone[order.status]}>{a.orders.statuses[order.status]}</StatusBadge>
            )}
          </div>

          <ol className="flex flex-1 items-center gap-1 overflow-x-auto scrollbar-none">
            {FLOW.map((step, i) => {
              const done = order.status !== "cancelled" && i <= flowIndex;
              const current = step === order.status;
              const label = a.orders.statuses[step];
              const content = (
                <>
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold",
                      done ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {done && !current ? <Check className="size-3" /> : i + 1}
                  </span>
                  <span className={cn("whitespace-nowrap text-xs", current ? "font-bold" : "text-muted-foreground")}>
                    {label}
                  </span>
                </>
              );
              return (
                <li key={step} className="flex items-center gap-1">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn("h-px w-4 sm:w-8", done ? "bg-primary" : "bg-border")}
                    />
                  )}
                  {canEdit && !current ? (
                    <button
                      type="button"
                      onClick={() => changeStatus(step)}
                      title={`${a.orders.markAs} ${label}`}
                      className="flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-muted"
                    >
                      {content}
                    </button>
                  ) : (
                    <span className="flex items-center gap-1.5 px-1.5 py-1" aria-current={current ? "step" : undefined}>
                      {content}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          {canEdit && order.status !== "cancelled" && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => changeStatus("cancelled")}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <X data-icon="inline-start" />
              {a.orders.cancelOrder}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Items */}
          <Panel
            title={a.orders.items}
            action={
              <Badge variant="secondary" className="tabular-nums">
                {orderPairs(order)} {orderPairs(order) === 1 ? a.common.pair : a.common.pairs}
              </Badge>
            }
          >
            <Table className="text-xs">
              <TableHeader className="bg-muted/40">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4">{a.orders.product}</TableHead>
                  <TableHead className="px-2 text-center">{a.orders.size}</TableHead>
                  <TableHead className="px-2 text-center">{a.orders.qty}</TableHead>
                  <TableHead className="px-3 text-end">{a.orders.unitPrice}</TableHead>
                  <TableHead className="px-4 text-end">{a.orders.lineTotal}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((item, idx) => {
                  const product = productBySlug.get(item.slug);
                  return (
                    <TableRow key={`${item.slug}-${item.size}-${idx}`}>
                      <TableCell className="px-4">
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border bg-muted">
                            <Image
                              src={productImage(product ?? { slug: item.slug })}
                              alt=""
                              fill
                              sizes="44px"
                              className="object-contain p-1"
                            />
                          </div>
                          <div className="min-w-0">
                            {product ? (
                              <Link
                                href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(item.slug)}`}
                                className="block truncate font-bold hover:underline"
                              >
                                {item.name}
                              </Link>
                            ) : (
                              <span className="block truncate font-bold">{item.name}</span>
                            )}
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {product?.code ?? a.orders.removedProduct}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 text-center font-semibold tabular-nums">EU {fmtSize(item.size)}</TableCell>
                      <TableCell className="px-2 text-center font-semibold tabular-nums">×{item.qty}</TableCell>
                      <TableCell className="px-3 text-end tabular-nums whitespace-nowrap">{price(item.price)}</TableCell>
                      <TableCell className="px-4 text-end font-bold tabular-nums whitespace-nowrap">
                        {price(item.price * item.qty)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>

          {/* Delivery location */}
          <Panel
            title={
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-raven-red" />
                {a.orders.deliveryLocation}
              </span>
            }
            action={
              <Badge variant="outline" className="text-[10px]">
                {order.channel === "store"
                  ? a.orders.inStorePickup
                  : loc.isPinned
                    ? a.orders.exactPin
                    : a.orders.estimatedPin}
              </Badge>
            }
          >
            <div className="space-y-3 p-4">
              <OrderLocationMap lat={loc.lat} lng={loc.lng} orderNumber={order.number} status={order.status} />
              <div className="flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-sm">{loc.city || "—"}</div>
                  {loc.address && <div className="text-muted-foreground">{loc.address}</div>}
                  {loc.label && loc.label !== loc.address && (
                    <div className="italic text-muted-foreground">{loc.label}</div>
                  )}
                  <button
                    type="button"
                    onClick={() => void copy(formatCoords(loc.lat, loc.lng))}
                    title={a.orders.copyCoords}
                    dir="ltr"
                    className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    {formatCoords(loc.lat, loc.lng)}
                    <Copy className="size-3" />
                  </button>
                  {Number.isFinite(nearest.km) && (
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      {nearest.km < 1 ? `${Math.round(nearest.km * 1000)} m` : `${nearest.km.toFixed(1)} km`}{" "}
                      {a.orders.distanceFromStore}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={<a href={googleMapsUrl(loc.lat, loc.lng)} target="_blank" rel="noopener noreferrer" />}
                  >
                    <ExternalLink data-icon="inline-start" className="rtl:-scale-x-100" />
                    {a.orders.openGoogleMaps}
                  </Button>
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <a href={googleMapsDirectionsUrl(loc.lat, loc.lng)} target="_blank" rel="noopener noreferrer" />
                    }
                  >
                    <Navigation data-icon="inline-start" />
                    {a.orders.directions}
                  </Button>
                </div>
              </div>
            </div>
          </Panel>

          {/* Who changed this order (part of the activity log, so it follows that permission) */}
          {can("activity") && (
          <Panel title={a.orders.history}>
            {history.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">{a.activity.empty}</div>
            ) : (
              <ol className="divide-y">
                {history.map((e) => {
                  const detail = describeActivity(e, a, locale);
                  return (
                    <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-xs">
                      <StatusBadge tone={activityTone[e.action]}>{a.activity.actions[e.action]}</StatusBadge>
                      {detail && typeof detail !== "string" && (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          {detail.from}
                          <ArrowRight className="size-3 rtl:rotate-180" />
                          <span className="font-semibold text-foreground">{detail.to}</span>
                        </span>
                      )}
                      {typeof detail === "string" && <span className="text-muted-foreground">{detail}</span>}
                      <span className="ms-auto text-muted-foreground">
                        {e.staffName} · <span dir="ltr">{formatDateTime(e.createdAt, locale)}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          {/* Customer */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-sm font-semibold">{a.orders.customer}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 pt-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-bold">
                {customer?.name ?? a.customers.unknown}
                {customer?.vip && <StatusBadge tone="info">{a.customers.vip}</StatusBadge>}
              </div>
              {customer && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={<a href={`tel:${customer.phone.replace(/\s+/g, "")}`} />}
                    >
                      <Phone data-icon="inline-start" />
                      <span dir="ltr">{customer.phone}</span>
                    </Button>
                    {whatsapp && (
                      <Button
                        size="sm"
                        variant="outline"
                        nativeButton={false}
                        render={<a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" />}
                      >
                        <MessageCircle data-icon="inline-start" />
                        WhatsApp
                      </Button>
                    )}
                  </div>
                  <dl className="space-y-1.5">
                    <InfoRow label={a.common.city} value={customer.city || "—"} />
                    <InfoRow label={a.common.address} value={customer.address || "—"} />
                    <InfoRow label={a.customers.orders} value={formatNumber(customerOrders.length)} />
                    <InfoRow label={a.customers.since} value={formatDate(customer.createdAt, locale)} />
                  </dl>
                </>
              )}
            </CardContent>
          </Card>

          {/* Payment */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-sm font-semibold">{a.orders.payment}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 pt-4 text-xs">
              <SummaryRow label={a.orders.subtotal} value={price(orderSubtotal(order))} />
              <SummaryRow label={a.orders.deliveryFee} value={price(order.deliveryFee)} />
              {order.discount > 0 && <SummaryRow label={a.orders.discount} value={`− ${price(order.discount)}`} />}
              <div className="border-t border-border pt-1.5">
                <SummaryRow label={a.orders.total} value={price(orderTotal(order))} strong />
              </div>
            </CardContent>
          </Card>

          {order.note && (
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-sm font-semibold">{a.common.notes}</CardTitle>
              </CardHeader>
              <CardContent className="pt-4 text-xs whitespace-pre-line">{order.note}</CardContent>
            </Card>
          )}

          {/* Returns & exchanges for this order */}
          {can("returns") && (
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <ArrowLeftRight className="size-4 text-muted-foreground" />
                  {a.nav.returns}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-4 text-xs">
                {orderReturns.length === 0 ? (
                  <p className="text-muted-foreground">{a.orders.noReturns}</p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {orderReturns.map((r) => {
                      const content = (
                        <>
                          <span className="font-semibold">{a.returns.types[r.type]}</span>
                          <span className="text-muted-foreground tabular-nums">
                            EU {fmtSize(r.size)}
                            {r.newSize != null && ` → ${fmtSize(r.newSize)}`}
                          </span>
                          <StatusBadge tone={returnStatusTone[r.status]} className="ms-auto">
                            {a.returns.statuses[r.status]}
                          </StatusBadge>
                        </>
                      );
                      return (
                        <li key={r.id}>
                          {can("returns", "edit") ? (
                            <Link
                              href={`${href("/admin/returns/edit/")}?id=${encodeURIComponent(r.id)}`}
                              className="flex items-center gap-2 px-3 py-2 transition-colors hover:bg-muted/50"
                            >
                              {content}
                            </Link>
                          ) : (
                            <div className="flex items-center gap-2 px-3 py-2">{content}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {can("returns", "create") && order.status !== "cancelled" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    nativeButton={false}
                    render={<Link href={`${href("/admin/returns/new/")}?order=${encodeURIComponent(order.id)}`} />}
                  >
                    <Plus data-icon="inline-start" />
                    {a.returns.add}
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={() => {
          deleteOrders([order]);
          toast.success(a.common.deleted);
          router.push(href("/admin/orders/"));
        }}
      />
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-end font-medium">{value}</dd>
    </div>
  );
}
