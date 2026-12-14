"use client";

import { ArrowLeft, ExternalLink, Info, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ColorDot } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { ExchangePair } from "@/components/admin/exchange-pair";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  NumberInput,
  PageHeader,
  SelectInput,
  StatusBadge,
  TextArea,
} from "@/components/admin/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { productImage } from "@/data/products";
import { colorName, colorsOf } from "@/lib/colors";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  logActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { orderStatusTone } from "@/lib/admin/tones";
import {
  newId,
  orderTotal,
  type ReturnKind,
  type ReturnReason,
  type ReturnRequest,
  type ReturnStatus,
} from "@/lib/admin/types";
import { liveDiscounts, quote } from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

export const RETURN_STATUSES: ReturnStatus[] = [
  "requested",
  "approved",
  "completed",
  "rejected",
];
export const RETURN_REASONS: ReturnReason[] = [
  "size",
  "defect",
  "changed-mind",
  "wrong-item",
  "other",
];
const kinds: ReturnKind[] = ["return", "exchange"];

/** Which order line a return is about: product, size and (when it has one) color. */
const itemKeyOf = (item: {
  slug: string;
  size: number;
  color?: { id: string };
}) => `${item.slug}|${item.size}|${item.color?.id ?? ""}`;

/** Create or edit a return / exchange request on its own page. */
export function ReturnForm({
  request,
  initialOrderId,
}: {
  request?: ReturnRequest | null;
  /** Preselects the order when opened from an order's page. */
  initialOrderId?: string;
}) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const returns = useReturns();
  const { items: orders } = useOrders();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, applyStock } = useStock();

  const customerById = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );

  const firstItemOf = (id: string) => orders.find((o) => o.id === id)?.items[0];
  const startOrderId =
    request?.orderId ??
    (initialOrderId && orders.some((o) => o.id === initialOrderId)
      ? initialOrderId
      : "");

  const [orderId, setOrderId] = useState(startOrderId);
  const [itemKey, setItemKey] = useState(() => {
    if (request) return itemKeyOf(request);
    const first = startOrderId ? firstItemOf(startOrderId) : undefined;
    return first ? itemKeyOf(first) : "";
  });
  const [type, setType] = useState<ReturnKind>(request?.type ?? "exchange");
  const [newSize, setNewSize] = useState<number | "">(request?.newSize ?? "");
  /** Exchanges of a product stocked in colors: the replacement's color ("" = same as returned). */
  const [newColorId, setNewColorId] = useState<string>(
    request?.newColor?.id ?? "",
  );
  /** Exchanges: the product swapped to ("" = the returned product). */
  const [newSlug, setNewSlug] = useState<string>(request?.newSlug ?? "");
  const [reason, setReason] = useState<ReturnReason>(request?.reason ?? "size");
  const [status, setStatus] = useState<ReturnStatus>(
    request?.status ?? "requested",
  );
  const [refund, setRefund] = useState(
    () =>
      request?.refund ??
      (startOrderId ? (firstItemOf(startOrderId)?.price ?? 0) : 0),
  );
  const [note, setNote] = useState(request?.note ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

  const order = orders.find((o) => o.id === orderId);
  const customer = order ? customerById.get(order.customerId) : undefined;
  const [slug] = itemKey.split("|");
  const item = order?.items.find((i) => itemKeyOf(i) === itemKey);
  const product = products.find((p) => p.slug === slug);
  // The replacement is the returned product unless another one is picked.
  const newProduct =
    (newSlug && products.find((p) => p.slug === newSlug)) || product;
  const sameProduct = newProduct?.slug === slug;
  const productColors = newProduct ? colorsOf(newProduct) : [];
  // It keeps the returned pair's color unless another is picked.
  const newColor =
    productColors.find((c) => c.id === newColorId) ??
    (sameProduct
      ? productColors.find((c) => c.id === item?.color?.id)
      : undefined) ??
    productColors[0];

  // Same product: the pair swaps at the price paid. Another product: today's website price.
  const newPrice =
    !item || !newProduct
      ? 0
      : sameProduct
        ? item.price
        : quote(
            newProduct,
            typeof newSize === "number" ? newSize : undefined,
            liveDiscounts("website"),
          ).price;
  const priceDiff = item ? newPrice - item.price : 0;

  const productOptions = useMemo<ComboOption[]>(
    () =>
      products.map((p) => ({
        value: p.slug,
        label: p.name,
        description: `${p.code} · ${price(p.price)}`,
        keywords: `${p.code} ${p.brand}`,
      })),
    [products, price],
  );

  const orderOptions = useMemo<ComboOption[]>(
    () =>
      [...orders]
        .filter((o) => o.status !== "cancelled" || o.id === request?.orderId)
        .sort((x, y) => y.number - x.number)
        .map((o) => {
          const c = customerById.get(o.customerId);
          return {
            value: o.id,
            label: `#${o.number} · ${c?.name ?? a.customers.unknown}`,
            description: `${formatDate(o.createdAt, locale)} · ${price(orderTotal(o))} · ${a.orders.statuses[o.status]}`,
            keywords: `${o.number} ${c?.phone ?? ""} ${o.items.map((i) => i.name).join(" ")}`,
          };
        }),
    [orders, customerById, request?.orderId, a, locale, price],
  );

  const pickOrder = (id: string) => {
    setOrderId(id);
    const first = firstItemOf(id);
    setItemKey(first ? itemKeyOf(first) : "");
    setNewSize("");
    setNewColorId("");
    setNewSlug("");
    if (first) setRefund(first.price);
  };

  const pickItem = (key: string) => {
    setItemKey(key);
    setNewSize("");
    setNewColorId("");
    setNewSlug("");
    const it = order?.items.find((i) => itemKeyOf(i) === key);
    if (it) setRefund(it.price);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!order || !item) {
      toast.error(a.returns.needOrder);
      return;
    }
    if (type === "exchange" && newSize === "") {
      toast.error(a.returns.needNewSize);
      return;
    }
    const isExchange = type === "exchange";
    const data = {
      orderId,
      type,
      slug: item.slug,
      size: item.size,
      color: item.color,
      newSize: isExchange ? (newSize as number) : undefined,
      newColor: isExchange ? newColor : undefined,
      newSlug: isExchange && !sameProduct ? newProduct?.slug : undefined,
      newName: isExchange ? newProduct?.name : undefined,
      newPrice: isExchange ? newPrice : undefined,
      priceDiff: isExchange ? priceDiff : undefined,
      reason,
      status,
      // A cheaper replacement hands the difference back.
      refund: isExchange ? Math.max(0, -priceDiff) : refund,
      note: note.trim(),
    };
    const target = `#${order.number} · ${item.name}`;

    if (request) {
      returns.update(request.id, data);
      logActivity({
        module: "returns",
        action: "update",
        target,
        targetId: request.id,
      });
      if (request.status !== status) {
        logActivity({
          module: "returns",
          action: "status",
          target,
          targetId: request.id,
          from: request.status,
          to: status,
        });
      }
    } else {
      const id = newId("ret");
      returns.create({ id, createdAt: new Date().toISOString(), ...data });
      logActivity({
        module: "returns",
        action: "create",
        target,
        targetId: id,
      });
    }

    // Settling a request moves the pairs: the returned one comes back on the
    // shelf, and for an exchange the replacement leaves it.
    if (status === "completed" && request?.status !== "completed" && product) {
      const stockNote = `#${order.number}`;
      applyStock([
        {
          product,
          size: item.size,
          color: item.color?.id,
          delta: 1,
          reason: "return",
          note: stockNote,
        },
        ...(type === "exchange" && typeof newSize === "number" && newProduct
          ? [
              {
                product: newProduct,
                size: newSize,
                color: newColor?.id,
                delta: -1,
                reason: "sale" as const,
                note: stockNote,
              },
            ]
          : []),
      ]);
    }

    toast.success(request ? a.common.saved : a.common.created);
    router.push(href("/admin/returns/"));
  };

  const saveLabel = request ? a.common.save : a.returns.createRequest;

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <Link
            href={href("/admin/returns/")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5 rtl:rotate-180" />
            {a.returns.backToReturns}
          </Link>
          <PageHeader
            title={request ? a.returns.edit : a.returns.add}
            subtitle={request ? a.returns.editSubtitle : a.returns.newSubtitle}
            actions={
              <>
                {request && can("returns", "delete") && (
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
                <Button
                  type="button"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={href("/admin/returns/")} />}
                >
                  {a.common.cancel}
                </Button>
                <Button type="submit">{saveLabel}</Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {/* Which pair is coming back */}
            <Card>
              <CardContent className="space-y-4">
                <Field label={a.returns.order} required>
                  <ComboboxField
                    value={orderId || null}
                    onValueChange={(v) => v && pickOrder(v)}
                    options={orderOptions}
                    placeholder={a.returns.searchOrder}
                    emptyText={a.returns.noOrderMatch}
                    invalid={triedSubmit && !order}
                    aria-label={a.returns.order}
                  />
                </Field>

                {order && (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">
                      {a.returns.product}
                      <span className="text-destructive ms-0.5">*</span>
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {order.items.map((it, idx) => {
                        const key = itemKeyOf(it);
                        const active = key === itemKey;
                        const p = products.find((x) => x.slug === it.slug);
                        return (
                          <button
                            key={`${key}-${idx}`}
                            type="button"
                            onClick={() => pickItem(key)}
                            aria-pressed={active}
                            className={cn(
                              "flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-start transition-colors",
                              active
                                ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                                : "hover:bg-muted/50",
                            )}
                          >
                            <span className="relative size-11 shrink-0 overflow-hidden rounded-md border bg-muted">
                              <Image
                                src={productImage(p ?? { slug: it.slug })}
                                alt=""
                                fill
                                sizes="44px"
                                className="object-contain p-1"
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-bold">
                                {it.name}
                              </span>
                              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                                {it.color && (
                                  <ColorDot
                                    color={it.color}
                                    className="size-2.5"
                                  />
                                )}
                                <span className="truncate">
                                  {it.color
                                    ? `${colorName(it.color, locale)} · `
                                    : ""}
                                  EU {fmtSize(it.size)} × {it.qty} ·{" "}
                                  {price(it.price)}
                                </span>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
              </CardContent>
            </Card>

            {/* What happens to it */}
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">
                  {a.returns.requestDetails}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 ">
                <ChoicePills
                  label={a.returns.type}
                  value={type}
                  onChange={setType}
                  options={kinds.map((k) => ({
                    value: k,
                    label: a.returns.types[k],
                  }))}
                />

                {/* First the pair coming back, then (for an exchange) the one going out. */}
                {item && (
                  <ExchangePair
                    exchange={type === "exchange"}
                    from={{
                      slug: item.slug,
                      name: item.name,
                      image: product?.image,
                      size: item.size,
                      color: item.color,
                      price: item.price,
                    }}
                    to={
                      newProduct && typeof newSize === "number"
                        ? {
                            slug: newProduct.slug,
                            name: newProduct.name,
                            image: newProduct.image,
                            size: newSize,
                            color: newColor,
                            price: newPrice,
                          }
                        : undefined
                    }
                    diff={priceDiff}
                  />
                )}

                {type === "exchange" && (
                  <p className="text-xs text-muted-foreground">
                    {a.returns.exchangeHint}
                  </p>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {type === "exchange" && (
                    <div className="sm:col-span-2">
                      <Field label={a.returns.newProduct} required>
                        <ComboboxField
                          value={newProduct?.slug ?? null}
                          onValueChange={(v) => {
                            if (!v) return;
                            setNewSlug(v === slug ? "" : v);
                            setNewSize("");
                            setNewColorId("");
                          }}
                          options={productOptions}
                          placeholder={a.returns.searchProduct}
                          emptyText={a.returns.noProductMatch}
                          aria-label={a.returns.newProduct}
                        />
                      </Field>
                    </div>
                  )}
                  {type === "exchange" &&
                    newProduct &&
                    productColors.length > 0 &&
                    newColor && (
                      <SelectInput
                        label={a.colors.newColor}
                        required
                        value={newColor.id}
                        onChange={setNewColorId}
                        options={productColors.map((c) => ({
                          value: c.id,
                          label: `${colorName(c, locale)} (${qtyOf(newProduct, typeof newSize === "number" ? newSize : (item?.size ?? 0), c.id)} ${a.common.pairs})`,
                        }))}
                      />
                    )}
                  {type === "exchange" ? (
                    <SelectInput
                      label={a.returns.newSize}
                      required
                      value={newSize}
                      onChange={setNewSize}
                      placeholder="—"
                      options={(newProduct?.sizes ?? []).map((s) => ({
                        value: s,
                        label: `EU ${fmtSize(s)} (${qtyOf(newProduct!, s, newColor?.id)} ${a.common.pairs})`,
                      }))}
                    />
                  ) : (
                    <NumberInput
                      label={a.returns.refund}
                      value={refund}
                      onChange={setRefund}
                      suffix={locale === "en" ? "IQD" : "د.ع"}
                    />
                  )}
                  <SelectInput
                    label={a.returns.reason}
                    value={reason}
                    onChange={setReason}
                    options={RETURN_REASONS.map((r) => ({
                      value: r,
                      label: a.returns.reasons[r],
                    }))}
                  />
                </div>
                <TextArea
                  label={`${a.common.notes} (${a.common.optional})`}
                  value={note}
                  onChange={setNote}
                />
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-4 lg:sticky lg:top-20">
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">
                  {a.common.status}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 ">
                <SelectInput
                  label={a.common.status}
                  value={status}
                  onChange={setStatus}
                  options={RETURN_STATUSES.map((s) => ({
                    value: s,
                    label: a.returns.statuses[s],
                  }))}
                />
                <Alert>
                  <Info />
                  <AlertDescription className="text-xs">
                    {a.returns.restockHint}
                  </AlertDescription>
                </Alert>
                <Button type="submit" size="lg" className="h-10 w-full">
                  {saveLabel}
                </Button>
              </CardContent>
            </Card>

            {order && (
              <Card>
                <CardHeader className="border-b pb-4">
                  <CardTitle className="text-sm font-semibold">
                    {a.returns.order}{" "}
                    <span className="font-mono">#{order.number}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5  text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {customer?.name ?? a.customers.unknown}
                    </span>
                    <StatusBadge tone={orderStatusTone[order.status]}>
                      {a.orders.statuses[order.status]}
                    </StatusBadge>
                  </div>
                  {customer?.phone && (
                    <div className="text-muted-foreground" dir="ltr">
                      {customer.phone}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{formatDate(order.createdAt, locale)}</span>
                    <span className="font-bold text-foreground tabular-nums">
                      {price(orderTotal(order))}
                    </span>
                  </div>
                  {can("orders") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      nativeButton={false}
                      render={
                        <Link
                          href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(order.id)}`}
                        />
                      }
                    >
                      <ExternalLink
                        data-icon="inline-start"
                        className="rtl:-scale-x-100"
                      />
                      {a.orders.viewDetails}
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </form>

      {request && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onConfirm={() => {
            returns.remove(request.id);
            logActivity({
              module: "returns",
              action: "delete",
              target: order ? `#${order.number}` : request.slug,
              targetId: request.id,
            });
            toast.success(a.common.deleted);
            router.push(href("/admin/returns/"));
          }}
        />
      )}
    </>
  );
}
