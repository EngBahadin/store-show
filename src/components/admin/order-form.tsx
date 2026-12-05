"use client";

import { AlertTriangle, ArrowLeft, Phone, Plus, Trash2, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { OrderLocationPicker } from "@/components/admin/order-map";
import { deleteOrders, ORDER_STATUSES } from "@/components/admin/order-status";
import { QuickCustomerDialog, QuickProductDialog } from "@/components/admin/quick-create";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  NumberInput,
  PageHeader,
  SelectInput,
  StatusBadge,
  Switch,
  TextArea,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { productImage, type Product } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_MAP_CENTER,
  locationForCustomer,
  locationForStoreBranch,
  resolveOrderLocation,
} from "@/lib/admin/locations";
import { logActivity, useCustomers, useOrders, useSession, useStock } from "@/lib/admin/stores";
import {
  newId,
  type Channel,
  type Customer,
  type Order,
  type OrderItem,
  type OrderLocation,
  type OrderStatus,
} from "@/lib/admin/types";
import { site } from "@/lib/site";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const channels: Channel[] = ["whatsapp", "instagram", "store"];

type Line = {
  key: string;
  /** Empty until a product is picked. */
  slug: string;
  name: string;
  size: number | null;
  qty: number;
  price: number;
};

const blankLine = (): Line => ({ key: newId("ln"), slug: "", name: "", size: null, qty: 1, price: 0 });

function Thumb({ src }: { src: string }) {
  return (
    <span className="relative block size-7 shrink-0 overflow-hidden rounded-md border bg-muted">
      <Image src={src} alt="" fill sizes="28px" className="object-contain p-0.5" />
    </span>
  );
}

/** Add or edit an order on its own page. */
export function OrderForm({ order }: { order?: Order | null }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, totalOf, applyStock } = useStock();

  const isEditing = Boolean(order);
  const initialCustomer = customers.find((c) => c.id === order?.customerId);

  const [customerId, setCustomerId] = useState(order?.customerId ?? "");
  const [channel, setChannel] = useState<Channel>(order?.channel ?? "whatsapp");
  const [status, setStatus] = useState<OrderStatus>(order?.status ?? "pending");
  const [lines, setLines] = useState<Line[]>(() =>
    order ? order.items.map((it, i) => ({ ...it, key: `ln-${i}` })) : [blankLine()],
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

  // Quick-add dialogs: what was typed when "Add …" was chosen.
  const [customerQuery, setCustomerQuery] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState<{ lineKey: string; query: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);

  const customerOptions = useMemo<ComboOption[]>(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.name,
        description: [c.phone, c.city].filter(Boolean).join(" · "),
        keywords: `${c.phone} ${c.city} ${c.address}`,
        icon: (
          <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-bold">
            {c.name.slice(0, 1)}
          </span>
        ),
      })),
    [customers],
  );

  const productOptions = useMemo<ComboOption[]>(
    () =>
      products.map((p) => {
        const pairs = totalOf(p);
        return {
          value: p.slug,
          label: p.name,
          description: `${p.code} · ${p.price > 0 ? price(p.price) : a.products.askPrice} · ${pairs} ${a.common.pairs}`,
          keywords: `${p.code} ${p.colorway[locale]} ${p.brand}`,
          icon: <Thumb src={productImage(p)} />,
        };
      }),
    [products, totalOf, price, a, locale],
  );

  const pickCustomer = (nextId: string, picked?: Customer) => {
    setCustomerId(nextId);
    if (!order && !pinTouched && channel !== "store") {
      const next = picked ?? customers.find((c) => c.id === nextId);
      if (next) setLocation(locationForCustomer(next));
    }
  };

  const handleChannelChange = (next: Channel) => {
    setChannel(next);
    if (!order && !pinTouched) {
      if (next === "store") {
        setLocation(locationForStoreBranch("new-store-order"));
        setDeliveryFee(0);
      } else {
        setDeliveryFee(site.deliveryFee);
        if (selectedCustomer) setLocation(locationForCustomer(selectedCustomer));
      }
    }
  };

  const syncFromCustomer = () => {
    if (!selectedCustomer) return;
    setLocation(locationForCustomer(selectedCustomer));
    setPinTouched(true);
    toast.success(a.orders.locationFound);
  };

  const patchLine = (key: string, changes: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const pickProduct = (key: string, product: Product) => {
    // Start on the first size that still has pairs.
    const size = product.sizes.find((s) => qtyOf(product, s) > 0) ?? product.sizes[0] ?? null;
    patchLine(key, { slug: product.slug, name: product.name, price: product.price, size });
  };

  const subtotal = lines.reduce((sum, l) => sum + (l.slug ? l.price * l.qty : 0), 0);
  const total = Math.max(0, subtotal + deliveryFee - discount);
  const pairs = lines.reduce((sum, l) => sum + (l.slug ? l.qty : 0), 0);

  const viewHref = (id: string) => `${href("/admin/orders/view/")}?id=${encodeURIComponent(id)}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!customerId) {
      toast.error(a.orders.needCustomer);
      return;
    }
    const items: OrderItem[] = lines
      .filter((l) => l.slug && l.size != null && l.qty > 0)
      .map((l) => ({ slug: l.slug, name: l.name, size: l.size!, qty: l.qty, price: l.price }));
    if (items.length === 0 || lines.some((l) => l.slug && l.size == null)) {
      toast.error(a.orders.needItems);
      return;
    }

    const data = {
      customerId,
      channel,
      status,
      items,
      deliveryFee,
      discount,
      note: note.trim(),
      location: {
        lat: location.lat,
        lng: location.lng,
        city: location.city?.trim() || selectedCustomer?.city || "Sulaymaniyah",
        address: location.address?.trim() || selectedCustomer?.address || "",
        label: location.label?.trim() || undefined,
      },
    };

    if (order) {
      orders.update(order.id, data);
      logActivity({ module: "orders", action: "update", target: `#${order.number}`, targetId: order.id });
      if (order.status !== status) {
        logActivity({
          module: "orders",
          action: "status",
          target: `#${order.number}`,
          targetId: order.id,
          from: order.status,
          to: status,
        });
      }
      toast.success(a.common.saved);
      router.push(viewHref(order.id));
      return;
    }

    const id = newId("ord");
    const number = Math.max(1000, ...orders.items.map((o) => o.number)) + 1;
    orders.create({ id, number, createdAt: new Date().toISOString(), ...data });
    if (deduct && status !== "cancelled") {
      applyStock(
        items.flatMap((item) => {
          const product = productBySlug.get(item.slug);
          return product && product.sizes.includes(item.size)
            ? [{ product, size: item.size, delta: -item.qty, reason: "sale" as const, note: `#${number}` }]
            : [];
        }),
      );
    }
    logActivity({ module: "orders", action: "create", target: `#${number}`, targetId: id });
    toast.success(a.common.created);
    router.push(viewHref(id));
  };

  const cancelHref = order ? viewHref(order.id) : href("/admin/orders/");
  const saveLabel = order ? a.common.save : a.orders.createOrder;

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <Link
            href={href("/admin/orders/")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5 rtl:rotate-180" />
            {a.orders.backToOrders}
          </Link>
          <PageHeader
            title={order ? `${a.orders.edit} #${order.number}` : a.orders.add}
            subtitle={order ? a.orders.editSubtitle : a.orders.newSubtitle}
            actions={
              <>
                {order && can("orders", "delete") && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                    className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 data-icon="inline-start" />
                    {a.common.delete}
                  </Button>
                )}
                <Button type="button" variant="outline" nativeButton={false} render={<Link href={cancelHref} />}>
                  {a.common.cancel}
                </Button>
                <Button type="submit">{saveLabel}</Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Main column: customer, items, delivery spot */}
          <div className="space-y-6 lg:col-span-8">
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">
                  {a.orders.customer}
                  <span className="text-destructive ms-0.5">*</span>
                </CardTitle>
                <CardDescription className="text-xs">{a.orders.customerHint}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-5">
                <ComboboxField
                  value={customerId || null}
                  onValueChange={(v) => v && pickCustomer(v)}
                  options={customerOptions}
                  placeholder={a.orders.searchCustomer}
                  emptyText={a.orders.noCustomerMatch}
                  onCreate={can("customers", "create") ? setCustomerQuery : undefined}
                  createLabel={a.customers.add}
                  invalid={triedSubmit && !customerId}
                  aria-label={a.orders.customer}
                />
                {selectedCustomer && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg bg-muted/50 px-3 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <UserRound className="size-3.5 text-muted-foreground" />
                      {selectedCustomer.name}
                      {selectedCustomer.vip && <StatusBadge tone="info">{a.customers.vip}</StatusBadge>}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground" dir="ltr">
                      <Phone className="size-3.5" />
                      {selectedCustomer.phone}
                    </span>
                    <span className="text-muted-foreground">
                      {[selectedCustomer.city, selectedCustomer.address].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">
                  {a.orders.items}
                  <span className="text-destructive ms-0.5">*</span>
                </CardTitle>
                <CardDescription className="text-xs">{a.orders.itemsHint}</CardDescription>
                <CardAction>
                  <Badge variant="secondary" className="tabular-nums">
                    {pairs} {pairs === 1 ? a.common.pair : a.common.pairs}
                  </Badge>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-3 pt-5">
                {lines.length === 0 && (
                  <Empty className="border py-6">
                    <EmptyHeader>
                      <EmptyDescription>{a.orders.needItems}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                )}

                {lines.map((line, index) => {
                  const product = productBySlug.get(line.slug);
                  const options =
                    line.slug && !product
                      ? [{ value: line.slug, label: line.name, description: a.orders.removedProduct }, ...productOptions]
                      : productOptions;
                  const available = product && line.size != null ? qtyOf(product, line.size) : null;
                  const short = available != null && line.qty > available;
                  return (
                    <div key={line.key} className="space-y-3 rounded-lg border p-3">
                      <div className="flex items-start gap-2">
                        <span className="mt-2 w-5 shrink-0 text-center text-xs font-bold text-muted-foreground tabular-nums">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <ComboboxField
                            value={line.slug || null}
                            onValueChange={(slug) => {
                              const p = slug ? productBySlug.get(slug) : undefined;
                              if (p) pickProduct(line.key, p);
                            }}
                            options={options}
                            placeholder={a.orders.searchProduct}
                            emptyText={a.orders.noProductMatch}
                            onCreate={
                              can("products", "create")
                                ? (query) => setProductQuery({ lineKey: line.key, query })
                                : undefined
                            }
                            createLabel={a.products.add}
                            invalid={triedSubmit && !line.slug && lines.length === 1}
                            aria-label={`${a.orders.product} ${index + 1}`}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-lg"
                          onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                          aria-label={a.common.delete}
                          className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 />
                        </Button>
                      </div>

                      {line.slug && (
                        <div className="grid grid-cols-2 gap-3 ps-7 sm:grid-cols-4">
                          <SelectInput
                            label={a.orders.size}
                            value={line.size ?? ""}
                            onChange={(size) => patchLine(line.key, { size })}
                            placeholder="—"
                            options={(product?.sizes ?? (line.size != null ? [line.size] : [])).map((s) => ({
                              value: s,
                              label: product ? `${fmtSize(s)} (${qtyOf(product, s)})` : fmtSize(s),
                            }))}
                          />
                          <NumberInput
                            label={a.orders.qty}
                            value={line.qty}
                            min={1}
                            onChange={(qty) => patchLine(line.key, { qty })}
                          />
                          <NumberInput
                            label={a.orders.unitPrice}
                            value={line.price}
                            onChange={(p) => patchLine(line.key, { price: p })}
                          />
                          <Field label={a.orders.lineTotal}>
                            <div className="flex h-9 items-center text-sm font-extrabold tabular-nums">
                              {price(line.price * line.qty)}
                            </div>
                          </Field>
                          {short && (
                            <p className="col-span-full inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="size-3.5 shrink-0" />
                              {a.orders.lowStockWarning.replace("{count}", String(available))}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-dashed"
                  onClick={() => setLines((prev) => [...prev, blankLine()])}
                >
                  <Plus data-icon="inline-start" />
                  {a.orders.addLine}
                </Button>
              </CardContent>
            </Card>

            <OrderLocationPicker
              value={location}
              onChange={(next) => {
                setPinTouched(true);
                setLocation(next);
              }}
              customer={selectedCustomer}
              onUseCustomerAddress={selectedCustomer ? syncFromCustomer : undefined}
            />
          </div>

          {/* Side column: settings and totals */}
          <div className="space-y-6 lg:col-span-4 lg:sticky lg:top-20">
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">{a.orders.settings}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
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
                  options={ORDER_STATUSES.map((s) => ({ value: s, label: a.orders.statuses[s] }))}
                />
                {!isEditing && (
                  <Switch label={a.orders.deductStock} checked={deduct} onChange={setDeduct} />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">{a.orders.payment}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-5">
                <div className="grid grid-cols-2 gap-3">
                  <NumberInput label={a.orders.deliveryFee} value={deliveryFee} onChange={setDeliveryFee} />
                  <NumberInput label={a.orders.discount} value={discount} onChange={setDiscount} />
                </div>
                <div className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-xs">
                  <SummaryRow label={a.orders.subtotal} value={price(subtotal)} />
                  <SummaryRow label={a.orders.deliveryFee} value={price(deliveryFee)} />
                  {discount > 0 && <SummaryRow label={a.orders.discount} value={`− ${price(discount)}`} />}
                  <div className="border-t border-border pt-1.5">
                    <SummaryRow label={a.orders.total} value={price(total)} strong />
                  </div>
                </div>
                <TextArea label={`${a.common.notes} (${a.common.optional})`} value={note} onChange={setNote} />
                <Button type="submit" size="lg" className="h-10 w-full">
                  {saveLabel}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {/* Dialogs sit outside the form so their own submit never saves the order. */}
      {customerQuery !== null && (
        <QuickCustomerDialog
          initialQuery={customerQuery}
          onClose={() => setCustomerQuery(null)}
          onCreated={(customer) => pickCustomer(customer.id, customer)}
        />
      )}
      {productQuery !== null && (
        <QuickProductDialog
          initialName={productQuery.query}
          onClose={() => setProductQuery(null)}
          onCreated={(product) => pickProduct(productQuery.lineKey, product)}
        />
      )}
      {order && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onConfirm={() => {
            deleteOrders([order]);
            toast.success(a.common.deleted);
            router.push(href("/admin/orders/"));
          }}
        />
      )}
    </>
  );
}

export function SummaryRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={cn("flex items-center justify-between", strong ? "text-sm font-extrabold" : "text-muted-foreground")}>
      <span>{label}</span>
      <span className={cn("tabular-nums", strong ? "text-foreground" : "font-semibold text-foreground")}>{value}</span>
    </div>
  );
}
