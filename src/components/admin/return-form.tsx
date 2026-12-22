"use client";

import {
  ArrowRight,
  Boxes,
  Check,
  ExternalLink,
  History,
  MessageCircle,
  Phone,
  ShoppingBag,
  Store,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { ColorDot } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { ExchangePair } from "@/components/admin/exchange-pair";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  PageHeader,
  QuantityStepper,
  StatusBadge,
} from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { productImage, type ProductColor } from "@/data/products";
import { useGoBack } from "@/lib/admin/use-go-back";
import {
  describeActivity,
  formatDate,
  formatDateTime,
  useAdminI18n,
} from "@/lib/admin/i18n";
import {
  logActivity,
  useActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { activityTone, orderStatusTone } from "@/lib/admin/tones";
import {
  newId,
  orderPairs,
  orderTotal,
  salePairs,
  saleTotal,
  type ReturnReason,
  type ReturnRequest,
  type ReturnStatus,
} from "@/lib/admin/types";
import { colorName, colorsOf } from "@/lib/colors";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/**
 * Takes a completed return's pairs back off the shelf, for when the return is
 * deleted: only a completed return ever put them there.
 */
export function useUndoReturnStock() {
  const { products } = useSeller();
  const { applyStock } = useStock();
  return (request: ReturnRequest, note: string) => {
    if (request.status !== "completed") return;
    const product = products.find((p) => p.slug === request.slug);
    if (!product || !product.sizes.includes(request.size)) return;
    applyStock([
      {
        product,
        size: request.size,
        color: request.color?.id,
        delta: -(request.qty ?? 1),
        reason: "correction",
        note,
      },
    ]);
  };
}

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

/** Where the returned pairs were bought: an order, or an in-store (POS) sale. */
type Source = "order" | "sale";

/** A line the customer can bring back, from an order or a sale. */
type Line = {
  slug: string;
  name: string;
  size: number;
  color?: ProductColor;
  qty: number;
  /** Unit price paid (IQD). */
  price: number;
};

/** Which order line a return is about: product, size and (when it has one) color. */
const itemKeyOf = (item: {
  slug: string;
  size: number;
  color?: { id: string };
}) => `${item.slug}|${item.size}|${item.color?.id ?? ""}`;

function Thumb({ src }: { src: string }) {
  return (
    <span className="relative block size-7 shrink-0 overflow-hidden rounded-md border bg-card">
      <Image
        src={src}
        alt=""
        fill
        sizes="28px"
        className="object-cover"
      />
    </span>
  );
}

/** Create or edit a return request on its own page. */
export function ReturnForm({
  request,
  initialOrderId,
  initialSaleId,
}: {
  request?: ReturnRequest | null;
  /** Preselects the order when opened from an order's page. */
  initialOrderId?: string;
  /** Preselects the sale when opened from a sale's page. */
  initialSaleId?: string;
}) {
  const router = useRouter();
  const noteId = useId();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const goBack = useGoBack(href("/admin/returns/"));
  const { can, me } = useSession();
  const returns = useReturns();
  const undoReturnStock = useUndoReturnStock();
  const { items: orders, hydrated: ordersReady } = useOrders();
  const salesStore = useSales();
  const sales = salesStore.items;
  const { items: customers } = useCustomers();
  const { items: activity } = useActivity();
  const { products } = useSeller();
  const { applyStock } = useStock();

  const isEditing = Boolean(request);

  const customerById = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );
  const productBySlug = useMemo(
    () => new Map(products.map((p) => [p.slug, p])),
    [products],
  );

  const linesOf = (src: Source, id: string): Line[] =>
    src === "order"
      ? (orders.find((o) => o.id === id)?.items ?? [])
      : (sales
          .find((x) => x.id === id)
          ?.items.map((i) => ({ ...i, price: i.unitPrice })) ?? []);
  const firstItemOf = (src: Source, id: string) => linesOf(src, id)[0];

  const startSource: Source = request
    ? request.orderId
      ? "order"
      : "sale"
    : initialSaleId && sales.some((x) => x.id === initialSaleId)
      ? "sale"
      : "order";
  const startOrderId =
    request?.orderId ??
    (initialOrderId && orders.some((o) => o.id === initialOrderId)
      ? initialOrderId
      : "");
  const startSaleId =
    request?.saleId ??
    (initialSaleId && sales.some((x) => x.id === initialSaleId)
      ? initialSaleId
      : "");
  const startDocId = startSource === "order" ? startOrderId : startSaleId;

  const [source, setSource] = useState<Source>(startSource);
  const [orderId, setOrderId] = useState(startOrderId);
  const [saleId, setSaleId] = useState(startSaleId);
  const [itemKey, setItemKey] = useState(() => {
    if (request) return itemKeyOf(request);
    const first = startDocId ? firstItemOf(startSource, startDocId) : undefined;
    return first ? itemKeyOf(first) : "";
  });
  const [reason, setReason] = useState<ReturnReason>(request?.reason ?? "size");
  /** Pairs coming back from the chosen order line. */
  const [qty, setQty] = useState(
    () =>
      request?.qty ??
      (startDocId ? (firstItemOf(startSource, startDocId)?.qty ?? 1) : 1),
  );
  const [refund, setRefund] = useState(() => {
    if (request) return request.refund;
    const first = startDocId ? firstItemOf(startSource, startDocId) : undefined;
    return first ? first.price * (first.qty ?? 1) : 0;
  });
  /** In-store returns: the product, size and color picked by search. */
  const startPick = request && !request.orderId && !request.saleId;
  const [pickSlug, setPickSlug] = useState(startPick ? request.slug : "");
  const [pickSize, setPickSize] = useState<number | "">(
    startPick ? request.size : "",
  );
  const [pickColorId, setPickColorId] = useState(
    startPick ? (request.color?.id ?? "") : "",
  );
  const [note, setNote] = useState(request?.note ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);

  const isSale = source === "sale";
  const order = isSale ? undefined : orders.find((o) => o.id === orderId);
  const sale = isSale ? sales.find((x) => x.id === saleId) : undefined;
  const customer = order ? customerById.get(order.customerId) : undefined;
  /** "#1042" for an order, "#S-1042" for a sale. */
  const docLabel = order ? `#${order.number}` : sale ? `#S-${sale.number}` : "";
  const lines: Line[] = order
    ? order.items
    : sale
      ? sale.items.map((i) => ({ ...i, price: i.unitPrice }))
      : [];
  /** A saved sale return already took its pairs off the sale, so they stay as they are. */
  const saleLocked = Boolean(request?.saleId);
  /** An in-store return picked straight from the catalogue, with no order or sale. */
  const productMode = isSale && !saleLocked;
  const pickedProduct = pickSlug ? productBySlug.get(pickSlug) : undefined;
  const pickedColors = pickedProduct ? colorsOf(pickedProduct) : [];
  const pickedColor =
    pickedColors.find((c) => c.id === pickColorId) ??
    (startPick && request.slug === pickSlug ? request.color : undefined) ??
    pickedColors[0];
  const pickedLine: Line | undefined =
    pickedProduct && pickSize !== ""
      ? {
          slug: pickedProduct.slug,
          name: pickedProduct.name,
          size: pickSize,
          color: pickedColor,
          qty: 99,
          price: pickedProduct.price,
        }
      : undefined;
  const effectiveKey = productMode
    ? pickedLine
      ? itemKeyOf(pickedLine)
      : ""
    : itemKey;
  const [slug] = effectiveKey.split("|");
  const product = productMode ? pickedProduct : productBySlug.get(slug);

  // Fall back cleanly when editing a request whose order line was later modified.
  const matchedLine = lines.find((i) => itemKeyOf(i) === itemKey);
  const item: Line | undefined = productMode
    ? pickedLine
    : ((saleLocked ? undefined : matchedLine) ??
      (request && slug === request.slug
        ? {
            slug: request.slug,
            name: product?.name ?? request.slug,
            size: request.size,
            color: request.color,
            qty: request.qty ?? 1,
            price:
              sale?.adjustments?.find((adj) => adj.id === request.id)?.item
                .unitPrice ??
              (request.refund || product?.price || 0) / (request.qty ?? 1),
          }
        : undefined));

  const productOptions = useMemo<ComboOption[]>(
    () =>
      products.map((p) => ({
        value: p.slug,
        label: p.name,
        description: `${p.code} · ${p.price > 0 ? price(p.price) : a.products.askPrice}`,
        keywords: `${p.code} ${p.colorway[locale]} ${p.brand}`,
        icon: <Thumb src={productImage(p)} />,
        group: p.gender,
      })),
    [products, price, a, locale],
  );

  const requestOrderId = request?.orderId;
  const eligibleOrders = useMemo(
    () =>
      [...orders]
        .filter((o) => o.status !== "cancelled" || o.id === requestOrderId)
        .sort((x, y) => y.number - x.number),
    [orders, requestOrderId],
  );

  const orderOptions = useMemo<ComboOption[]>(
    () =>
      eligibleOrders.map((o) => {
        const c = customerById.get(o.customerId);
        const first = o.items[0];
        const firstProd = first ? productBySlug.get(first.slug) : undefined;
        const pairs = orderPairs(o);
        return {
          value: o.id,
          label: `#${o.number} · ${c?.name ?? a.customers.unknown}`,
          description: `${formatDate(o.createdAt, locale)} · ${pairs} ${pairs === 1 ? a.common.pair : a.common.pairs} · ${price(orderTotal(o))} · ${a.orders.statuses[o.status]}`,
          keywords: `${o.number} ${c?.phone ?? ""} ${c?.city ?? ""} ${o.items
            .map((i) => `${i.name} ${productBySlug.get(i.slug)?.code ?? ""}`)
            .join(" ")}`,
          icon: first ? (
            <Thumb src={productImage(firstProd ?? { slug: first.slug })} />
          ) : undefined,
        };
      }),
    [eligibleOrders, customerById, productBySlug, a, locale, price],
  );

  const requestSaleId = request?.saleId;
  const eligibleSales = useMemo(
    () =>
      [...sales]
        .filter(
          (x) =>
            (x.status === "completed" && x.items.length > 0) ||
            x.id === requestSaleId,
        )
        .sort((x, y) => y.number - x.number),
    [sales, requestSaleId],
  );

  const saleOptions = useMemo<ComboOption[]>(
    () =>
      eligibleSales.map((x) => {
        const first = x.items[0];
        const pairs = salePairs(x);
        return {
          value: x.id,
          label: `#S-${x.number} · ${x.customerName || a.sale.walkIn}`,
          description: `${formatDate(x.createdAt, locale)} · ${pairs} ${pairs === 1 ? a.common.pair : a.common.pairs} · ${price(saleTotal(x))}`,
          keywords: `${x.number} ${x.customerPhone ?? ""} ${x.items
            .map((i) => `${i.name} ${i.code}`)
            .join(" ")}`,
          icon: first ? (
            <Thumb
              src={productImage(
                productBySlug.get(first.slug) ?? { slug: first.slug },
              )}
            />
          ) : undefined,
        };
      }),
    [eligibleSales, productBySlug, a, locale, price],
  );

  // Recent delivered orders for 1-tap selection when opening New Request without a preselected order.
  const recentOrders = useMemo(() => {
    const delivered = eligibleOrders.filter((o) => o.status === "delivered");
    return (delivered.length > 0 ? delivered : eligibleOrders).slice(0, 4);
  }, [eligibleOrders]);

  // Quick picks shown before an order or sale is chosen.
  const recentCards = recentOrders.map((o) => ({
    id: o.id,
    label: `#${o.number}`,
    name: customerById.get(o.customerId)?.name ?? a.customers.unknown,
    first: o.items[0],
    createdAt: o.createdAt,
    pairs: orderPairs(o),
    total: orderTotal(o),
  }));

  // Other return requests already logged on this order or sale, keyed by line.
  const otherRequestsByLine = new Map<string, ReturnRequest[]>();
  if (order || sale) {
    for (const r of returns.items) {
      const sameDoc = sale ? r.saleId === sale.id : r.orderId === order!.id;
      if (!sameDoc || r.id === request?.id) continue;
      const k = itemKeyOf(r);
      const list = otherRequestsByLine.get(k) ?? [];
      otherRequestsByLine.set(k, [...list, r]);
    }
  }

  // Activity history for an existing request.
  const requestHistory = request
    ? activity.filter(
        (e) => e.module === "returns" && e.targetId === request.id,
      )
    : [];

  // Track unsaved edits when modifying an existing request.
  const isDirty = request
    ? orderId !== request.orderId ||
      saleId !== (request.saleId ?? "") ||
      effectiveKey !== itemKeyOf(request) ||
      request.type !== "return" ||
      reason !== request.reason ||
      request.status !== "completed" ||
      note.trim() !== request.note.trim() ||
      refund !== request.refund ||
      qty !== (request.qty ?? 1)
    : false;

  const clearOrder = () => {
    setOrderId("");
    setSaleId("");
    setItemKey("");
    setPickSlug("");
    setPickSize("");
    setPickColorId("");
    setQty(1);
    setRefund(0);
  };

  const pickOrder = (id: string) => {
    setOrderId(id);
    const first = firstItemOf("order", id);
    setItemKey(first ? itemKeyOf(first) : "");
    setQty(first?.qty ?? 1);
    if (first) setRefund(first.price * (first.qty ?? 1));
  };

  const pickSale = (id: string) => {
    setSaleId(id);
    const first = firstItemOf("sale", id);
    setItemKey(first ? itemKeyOf(first) : "");
    setQty(first?.qty ?? 1);
    if (first) setRefund(first.price * (first.qty ?? 1));
  };

  const pickProduct = (nextSlug: string | null) => {
    const p = nextSlug ? productBySlug.get(nextSlug) : undefined;
    setPickSlug(p?.slug ?? "");
    setPickColorId(p ? (colorsOf(p)[0]?.id ?? "") : "");
    if (!p || (typeof pickSize === "number" && !p.sizes.includes(pickSize))) {
      setPickSize("");
    }
    setRefund(p ? p.price * qty : 0);
  };

  const changeSource = (next: Source) => {
    if (next === source) return;
    setSource(next);
    clearOrder();
  };

  const pickItem = (key: string) => {
    if (saleLocked) return;
    setItemKey(key);
    const it = lines.find((i) => itemKeyOf(i) === key);
    setQty(it?.qty ?? 1);
    if (it) setRefund(it.price * (it.qty ?? 1));
  };

  // Orders render from demo data first and load the saved ones a moment later,
  // so re-apply the default (whole order line = max quantity) once they're in.
  const [defaultsApplied, setDefaultsApplied] = useState(false);
  if (!request && ordersReady && !defaultsApplied) {
    setDefaultsApplied(true);
    if (initialSaleId && sales.some((x) => x.id === initialSaleId)) {
      setSource("sale");
      pickSale(initialSaleId);
    } else if (initialOrderId && orders.some((o) => o.id === initialOrderId)) {
      pickOrder(initialOrderId);
    }
  }

  // An order line keeps its pairs after a return, so subtract the ones already
  // returned from it (a sale's line already shrank, and an order edit's returns left it).
  const returnedFromLine =
    order && !productMode
      ? (otherRequestsByLine.get(effectiveKey) ?? [])
          .filter((r) => r.status !== "rejected" && !r.offOrder)
          .reduce((sum, r) => sum + (r.qty ?? 1), 0)
      : 0;
  const leftOnLine = Math.max(0, (item?.qty ?? 1) - returnedFromLine);
  // At most the pairs still on the line; the refund follows while it's the full price.
  const maxQty = productMode ? 99 : Math.max(1, leftOnLine);
  // Picking a line pre-fills its full quantity; trim it to what's left to return.
  if (order && !request && leftOnLine > 0 && qty > leftOnLine) {
    const unit = item?.price;
    setQty(leftOnLine);
    if (unit !== undefined && refund === unit * qty) setRefund(unit * leftOnLine);
  }
  const changeQty = (next: number) => {
    const q = Math.min(maxQty, Math.max(1, Math.round(next) || 1));
    const unit = item?.price ?? pickedProduct?.price;
    if (unit !== undefined && refund === unit * qty) setRefund(unit * q);
    setQty(q);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if ((!order && !sale && !productMode) || !item) {
      toast.error(
        productMode
          ? a.returns.needProduct
          : isSale
            ? a.returns.needSale
            : a.returns.needOrder,
      );
      return;
    }
    if (order && qty > leftOnLine) {
      toast.error(
        leftOnLine === 0
          ? a.returns.allReturned
          : a.returns.onlyLeftToReturn.replace("{n}", String(leftOnLine)),
      );
      return;
    }
    const data = {
      orderId: order ? orderId : "",
      saleId: sale?.id,
      type: "return" as const,
      slug: item.slug,
      size: item.size,
      color: item.color,
      qty,
      newSize: undefined,
      newColor: undefined,
      newSlug: undefined,
      newName: undefined,
      newPrice: undefined,
      priceDiff: undefined,
      reason,
      // A return is settled as soon as it's saved.
      status: "completed" as const,
      refund,
      note: note.trim(),
    };
    const target = docLabel ? `${docLabel} · ${item.name}` : item.name;
    const id = request?.id ?? newId("ret");

    if (request) {
      returns.update(request.id, data);
      logActivity({
        module: "returns",
        action: "update",
        target,
        targetId: request.id,
      });
    } else {
      returns.create({ id, createdAt: new Date().toISOString(), ...data });
      logActivity({
        module: "returns",
        action: "create",
        target,
        targetId: id,
      });
    }

    // A sale return also comes off the sale itself, recorded in its history
    // the same way as a return made from the sale's own page.
    if (sale) {
      if (!request) {
        const index = sale.items.findIndex((i) => itemKeyOf(i) === itemKey);
        const line = sale.items[index];
        if (line) {
          const rest =
            line.qty <= qty
              ? sale.items.filter((_, i) => i !== index)
              : sale.items.map((x, i) =>
                  i === index ? { ...x, qty: x.qty - qty } : x,
                );
          const allReturned = rest.length === 0;
          salesStore.update(sale.id, {
            items: allReturned ? sale.items : rest,
            status: allReturned ? "voided" : sale.status,
            adjustments: [
              ...(sale.adjustments ?? []),
              {
                id,
                type: "return",
                createdAt: new Date().toISOString(),
                staffName: me?.name ?? "Admin",
                item: { ...line, qty },
                refund,
                reason,
              },
            ],
          });
          logActivity({
            module: "sale",
            action: "update",
            target: `#S-${sale.number} · ${a.sale.returned}: ${line.name} ×${qty} (${a.returns.reasons[reason]})`,
            targetId: sale.id,
          });
        }
      } else {
        salesStore.update(sale.id, {
          adjustments: (sale.adjustments ?? []).map((adj) =>
            adj.id === request.id ? { ...adj, refund, reason } : adj,
          ),
        });
      }
    }

    // Settling a request puts the returned pair back on the shelf.
    // Only the pairs not already put back move now (all of them for a new return).
    const alreadyIn =
      request?.status === "completed" && itemKeyOf(request) === effectiveKey
        ? (request.qty ?? 1)
        : 0;
    if (qty !== alreadyIn && product) {
      const stockNote = docLabel || a.returns.walkInReturn;
      applyStock([
        {
          product,
          size: item.size,
          color: item.color?.id,
          delta: qty - alreadyIn,
          reason: "return",
          note: stockNote,
        },
      ]);
    }

    toast.success(request ? a.common.saved : a.common.created);
    router.push(href("/admin/returns/"));
  };

  const saveLabel = request ? a.common.save : a.returns.createRequest;
  const phone = customer?.phone ?? sale?.customerPhone;
  const whatsapp = phone?.replace(/\D/g, "").replace(/^0/, "964");
  const stockAlreadyMoved = request?.status === "completed";

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <BackLink fallback={href("/admin/returns/")}>{a.returns.backToReturns}</BackLink>
          <PageHeader
            title={
              request
                ? docLabel
                  ? `${a.returns.edit} · ${docLabel}`
                  : a.returns.edit
                : a.returns.add
            }
            subtitle={
              request
                ? `${a.returns.loggedOn.replace("{date}", formatDateTime(request.createdAt, locale))} — ${a.returns.editSubtitle}`
                : a.returns.newSubtitle
            }
            actions={
              <>
                {isDirty && (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  >
                    {a.returns.unsavedChanges}
                  </Badge>
                )}
                {request && can("returns", "delete") && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 data-icon="inline-start" />
                    {a.common.delete}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  nativeButton={false}
                  render={<Link href={href("/admin/returns/")} onClick={goBack} />}
                >
                  {a.common.cancel}
                </Button>
                <Button type="submit" disabled={isEditing && !isDirty}>{saveLabel}</Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Main column: 1. Order & Item, 2. Request Details */}
          <div className="space-y-6 lg:col-span-8">
            {/* Step 1: Order & Item coming back */}
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary tabular-nums">
                    1
                  </span>
                  {productMode
                    ? a.returns.productAndItem
                    : isSale
                      ? a.returns.saleAndItem
                      : a.returns.orderAndItem}
                </CardTitle>
                <CardDescription className="text-xs">
                  {productMode
                    ? a.returns.productHint
                    : isSale
                      ? a.returns.saleHint
                      : a.returns.orderHint}
                </CardDescription>
                {order && (
                  <CardAction>
                    <StatusBadge tone={orderStatusTone[order.status]}>
                      {a.orders.statuses[order.status]}
                    </StatusBadge>
                  </CardAction>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Where the pairs were bought: an order, or an in-store sale */}
                {!isEditing && (
                  <div
                    role="radiogroup"
                    aria-label={a.returns.source}
                    className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/40 p-1"
                  >
                    {(["order", "sale"] as const).map((src) => {
                      const active = source === src;
                      const Icon = src === "order" ? ShoppingBag : Store;
                      return (
                        <button
                          key={src}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => changeSource(src)}
                          className={cn(
                            "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-all",
                            active
                              ? "border border-foreground/25 bg-muted text-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <Icon className="size-3.5" />
                          {a.returns.sources[src]}
                        </button>
                      );
                    })}
                  </div>
                )}

                {productMode ? (
                  <div className="space-y-4">
                    <Field label={a.returns.product} required>
                      <ComboboxField
                        value={pickSlug || null}
                        onValueChange={pickProduct}
                        options={productOptions}
                        placeholder={a.returns.searchProduct}
                        emptyText={a.returns.noProductMatch}
                        invalid={triedSubmit && !pickedProduct}
                        aria-label={a.returns.product}
                      />
                    </Field>

                    {pickedProduct && pickedColors.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-sm font-medium">
                          {a.colors.color}
                          <span className="ms-0.5 text-muted-foreground">
                            *
                          </span>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label={a.colors.color}
                          className="flex flex-wrap gap-1.5"
                        >
                          {pickedColors.map((c) => {
                            const active = c.id === pickedColor?.id;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => setPickColorId(c.id)}
                                className={cn(
                                  "inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-all",
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "bg-background hover:border-foreground/30 hover:bg-muted/60",
                                )}
                              >
                                <ColorDot color={c} className="size-3.5" />
                                {colorName(c, locale)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {pickedProduct && (
                      <div className="space-y-2">
                        <div className="text-sm font-medium">
                          {a.returns.size}
                          <span className="ms-0.5 text-muted-foreground">
                            *
                          </span>
                        </div>
                        <div
                          role="radiogroup"
                          aria-label={a.returns.size}
                          className={cn(
                            "grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7",
                            triedSubmit &&
                              pickSize === "" &&
                              "rounded-xl border border-foreground/50 p-1.5",
                          )}
                        >
                          {pickedProduct.sizes.map((sz) => {
                            const active = pickSize === sz;
                            return (
                              <button
                                key={sz}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => setPickSize(sz)}
                                className={cn(
                                  "cursor-pointer rounded-lg border px-2 py-2 text-xs font-bold tabular-nums transition-all",
                                  active
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "bg-card hover:border-primary/50 hover:bg-muted/50",
                                )}
                              >
                                EU {fmtSize(sz)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {isSale ? (
                      <Field label={a.returns.sale} required>
                        <ComboboxField
                          value={saleId || null}
                          onValueChange={(v) =>
                            v ? pickSale(v) : clearOrder()
                          }
                          options={saleOptions}
                          placeholder={a.returns.searchSale}
                          emptyText={a.returns.noSaleMatch}
                          invalid={triedSubmit && !sale}
                          disabled={saleLocked}
                          aria-label={a.returns.sale}
                        />
                      </Field>
                    ) : (
                      <Field label={a.returns.order} required>
                        <ComboboxField
                          value={orderId || null}
                          onValueChange={(v) =>
                            v ? pickOrder(v) : clearOrder()
                          }
                          options={orderOptions}
                          placeholder={a.returns.searchOrder}
                          emptyText={a.returns.noOrderMatch}
                          invalid={triedSubmit && !order}
                          aria-label={a.returns.order}
                        />
                      </Field>
                    )}

                    {!order && !sale ? (
                      <div className="space-y-3">
                        {!isEditing && recentCards.length > 0 && (
                          <div className="space-y-2">
                            <div className="text-xs font-medium text-muted-foreground">
                              {a.returns.recentOrders}
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {recentCards.map((o) => {
                                const first = o.first;
                                const firstProd = first
                                  ? productBySlug.get(first.slug)
                                  : undefined;
                                const pairs = o.pairs;
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => pickOrder(o.id)}
                                    className="flex cursor-pointer items-center gap-2.5 rounded-xl border bg-card p-2.5 text-start transition-colors hover:border-primary/40 hover:bg-muted/50"
                                  >
                                    <span className="relative size-10 shrink-0 overflow-hidden rounded-lg border bg-background">
                                      {first ? (
                                        <Image
                                          src={productImage(
                                            firstProd ?? { slug: first.slug },
                                          )}
                                          alt=""
                                          fill
                                          sizes="40px"
                                          className="object-cover"
                                        />
                                      ) : (
                                        <ShoppingBag className="m-auto size-4 text-muted-foreground" />
                                      )}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="flex items-center gap-1.5 text-xs font-bold">
                                        <span className="font-mono">
                                          {o.label}
                                        </span>
                                        <span className="truncate font-semibold">
                                          · {o.name}
                                        </span>
                                      </span>
                                      <span className="block truncate text-[11px] text-muted-foreground tabular-nums">
                                        {formatDate(o.createdAt, locale)} ·{" "}
                                        {pairs}{" "}
                                        {pairs === 1
                                          ? a.common.pair
                                          : a.common.pairs}{" "}
                                        · {price(o.total)}
                                      </span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-2.5 rounded-xl border border-dashed bg-card px-4 py-3 text-xs text-muted-foreground">
                          <ShoppingBag className="size-4 shrink-0" />
                          <span>
                            {isSale
                              ? a.returns.pickSalePrompt
                              : a.returns.pickOrderPrompt}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <fieldset className="space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <legend className="text-sm font-medium">
                            {a.returns.product}
                            <span className="ms-0.5 text-muted-foreground">
                              *
                            </span>
                          </legend>
                          <span className="text-[11px] text-muted-foreground">
                            {a.returns.whichItemHint}
                          </span>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {lines.map((it, idx) => {
                            const key = itemKeyOf(it);
                            const active = key === itemKey;
                            const p = productBySlug.get(it.slug);
                            const existing = otherRequestsByLine.get(key) ?? [];
                            return (
                              <button
                                key={`${key}-${idx}`}
                                type="button"
                                onClick={() => pickItem(key)}
                                aria-pressed={active}
                                disabled={saleLocked}
                                className={cn(
                                  "relative flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-start transition-all disabled:cursor-default",
                                  active
                                    ? "border-primary bg-card"
                                    : "bg-card hover:border-foreground/25 hover:bg-muted/40",
                                )}
                              >
                                <span className="relative size-13 shrink-0 overflow-hidden rounded-lg border bg-background">
                                  <Image
                                    src={productImage(p ?? { slug: it.slug })}
                                    alt=""
                                    fill
                                    sizes="52px"
                                    className="object-cover"
                                  />
                                </span>
                                <span className="min-w-0 flex-1 space-y-1.5">
                                  <span className="flex items-start justify-between gap-2">
                                    <span className="min-w-0">
                                      <span className="block truncate text-xs font-bold text-foreground">
                                        {it.name}
                                      </span>
                                      {p?.code && (
                                        <span
                                          className="block font-mono text-[10px] text-muted-foreground"
                                          dir="ltr"
                                        >
                                          {p.code}
                                        </span>
                                      )}
                                    </span>
                                    <span
                                      aria-hidden
                                      className={cn(
                                        "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                        active
                                          ? "border-primary bg-primary text-primary-foreground"
                                          : "border-muted-foreground/30 bg-background",
                                      )}
                                    >
                                      {active && (
                                        <Check
                                          className="size-3"
                                          strokeWidth={3}
                                        />
                                      )}
                                    </span>
                                  </span>

                                  <span className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {it.color && (
                                      <Badge
                                        variant="outline"
                                        className="h-5 gap-1 bg-background px-1.5 font-medium"
                                      >
                                        <ColorDot
                                          color={it.color}
                                          className="size-2.5"
                                        />
                                        {colorName(it.color, locale)}
                                      </Badge>
                                    )}
                                    <Badge
                                      variant="secondary"
                                      className="h-5 px-1.5 font-semibold tabular-nums"
                                    >
                                      EU {fmtSize(it.size)}
                                    </Badge>
                                    <span className="text-muted-foreground tabular-nums">
                                      ×{it.qty} · {price(it.price)}
                                    </span>
                                  </span>

                                  {existing.length > 0 && (
                                    <span className="flex flex-wrap items-center gap-1 pt-0.5">
                                      {existing.map((ex) => (
                                        <Badge
                                          key={ex.id}
                                          variant="outline"
                                          className="h-5 px-1.5 text-[10px]"
                                        >
                                          {a.returns.alreadyLogged}
                                        </Badge>
                                      ))}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {saleLocked && (
                          <p className="text-[11px] text-muted-foreground">
                            {a.returns.saleLocked}
                          </p>
                        )}
                      </fieldset>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            {/* Step 2: What happens to the returned item */}
            <Card className={cn(!item && "opacity-75")}>
              <CardHeader className="border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary tabular-nums">
                    2
                  </span>
                  {a.returns.requestDetails}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* The pair coming back */}
                {item && (
                  <ExchangePair
                    exchange={false}
                    from={{
                      slug: item.slug,
                      name: item.name,
                      image: product?.image,
                      size: item.size,
                      color: item.color,
                      price: item.price,
                    }}
                  />
                )}

                {/* Quantity & refund */}
                <div className="space-y-3 rounded-xl border bg-card p-4">
                  <div className="grid max-w-md gap-3 sm:grid-cols-2">
                    <QuantityStepper
                      label={a.returns.qty}
                      value={qty}
                      onChange={changeQty}
                      min={1}
                      max={maxQty}
                      disabled={!item || saleLocked}
                    />
                    <MoneyInput
                      label={a.returns.refund}
                      value={refund}
                      onChange={setRefund}
                      disabled={!item}
                    />
                  </div>
                  {item && (
                    <div className="flex   flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="xs"
                        variant={
                          refund === item.price * qty ? "default" : "outline"
                        }
                        onClick={() => setRefund(item.price * qty)}
                      >
                        {a.returns.fullItemPrice.replace(
                          "{amount}",
                          price(item.price * qty),
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant={refund === 0 ? "default" : "outline"}
                        onClick={() => setRefund(0)}
                      >
                        {a.returns.noRefund}
                      </Button>
                    </div>
                  )}
                  {order && order.discount > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      {a.returns.orderHadDiscount.replace(
                        "{amount}",
                        price(order.discount),
                      )}
                    </p>
                  )}
                </div>

                {/* One-tap Reason Pills */}
                <ChoicePills
                  label={a.returns.reason}
                  value={reason}
                  onChange={setReason}
                  options={RETURN_REASONS.map((r) => ({
                    value: r,
                    label: a.returns.reasons[r],
                  }))}
                />

                {/* Notes with descriptive placeholder */}
                <Field
                  label={`${a.common.notes} (${a.common.optional})`}
                  htmlFor={noteId}
                >
                  <Textarea
                    id={noteId}
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={a.returns.notePlaceholder}
                    className="resize-none"
                  />
                </Field>
              </CardContent>
            </Card>
          </div>

          {/* Sticky sidebar: Settlement Summary + Order & Customer + Request History */}
          <div className="space-y-6 lg:sticky lg:top-20 lg:col-span-4">
            {/* Live Settlement Card */}
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="text-sm font-semibold">
                  {a.returns.settlement}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Live Financial & Stock Preview */}
                <div className="space-y-3 rounded-xl border bg-card p-3.5 text-xs">
                  <>
                    {/* Money breakdown */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-muted-foreground">
                        <span>{a.returns.paidPrice}</span>
                        <span className="font-medium text-foreground tabular-nums">
                          {item ? price(item.price * qty) : "—"}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "mt-1 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 font-semibold",
                          "border bg-card text-foreground",
                        )}
                      >
                        <span>{a.returns.customerGetsBack}</span>
                        <span className="tabular-nums">{price(refund)}</span>
                      </div>
                    </div>

                    {/* Stock impact breakdown */}
                    {item && (
                      <>
                        <Separator />
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                              <Boxes className="size-3.5 text-muted-foreground" />
                              {a.returns.stockImpact}
                            </span>
                            <span
                              className={cn(
                                "text-[10px] font-medium",
                                stockAlreadyMoved
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-primary",
                              )}
                            >
                              {stockAlreadyMoved
                                ? a.returns.stockAlreadyApplied
                                : a.returns.stockOnComplete}
                            </span>
                          </div>

                          <ul className="space-y-1.5">
                            <li className="flex items-center justify-between gap-2 rounded-md bg-background px-2.5 py-1.5">
                              <span className="min-w-0 truncate">
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  +{qty}
                                </span>{" "}
                                {item.name} · EU {fmtSize(item.size)}
                              </span>
                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                {a.returns.backToShelf}
                              </span>
                            </li>
                          </ul>
                        </div>
                      </>
                    )}
                  </>
                </div>

                <Button
                  type="submit"
                  size="lg"
                  className="h-10 w-full"
                  disabled={isEditing && !isDirty}
                >
                  {saveLabel}
                </Button>
              </CardContent>
            </Card>

            {/* Order & Customer Context Card */}
            {order && (
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <span>
                      {a.returns.order}{" "}
                      <span className="font-mono">#{order.number}</span>
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-normal"
                    >
                      {a.orders.channels[order.channel]}
                    </Badge>
                  </CardTitle>
                  <CardAction>
                    <StatusBadge tone={orderStatusTone[order.status]}>
                      {a.orders.statuses[order.status]}
                    </StatusBadge>
                  </CardAction>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      {customer && can("customers") ? (
                        <Link
                          href={`${href("/admin/customers/view/")}?id=${encodeURIComponent(customer.id)}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {customer.name}
                        </Link>
                      ) : (
                        (customer?.name ?? a.customers.unknown)
                      )}
                      {customer?.vip && (
                        <StatusBadge tone="info">{a.customers.vip}</StatusBadge>
                      )}
                    </div>
                    {customer?.city && (
                      <div className="text-muted-foreground">
                        {[customer.city, customer.address]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                  </div>

                  {customer?.phone && order && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        nativeButton={false}
                        render={
                          <a
                            href={`tel:${customer.phone.replace(/\s+/g, "")}`}
                          />
                        }
                      >
                        <Phone data-icon="inline-start" />
                        <span dir="ltr">{customer.phone}</span>
                      </Button>
                      {whatsapp && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          nativeButton={false}
                          render={
                            <a
                              href={`https://wa.me/${whatsapp}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          }
                        >
                          <MessageCircle data-icon="inline-start" />
                          WhatsApp
                        </Button>
                      )}
                    </div>
                  )}

                  <Separator />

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

            {/* Sale & Customer Context Card */}
            {sale && (
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <span>
                      {a.returns.sale}{" "}
                      <span className="font-mono">#S-{sale.number}</span>
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[10px] font-normal"
                    >
                      {a.returns.sources.sale}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="text-sm font-bold">
                    {sale.customerName || a.sale.walkIn}
                  </div>

                  {phone && (
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        nativeButton={false}
                        render={<a href={`tel:${phone.replace(/\s+/g, "")}`} />}
                      >
                        <Phone data-icon="inline-start" />
                        <span dir="ltr">{phone}</span>
                      </Button>
                      {whatsapp && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          nativeButton={false}
                          render={
                            <a
                              href={`https://wa.me/${whatsapp}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          }
                        >
                          <MessageCircle data-icon="inline-start" />
                          WhatsApp
                        </Button>
                      )}
                    </div>
                  )}

                  <Separator />

                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>
                      {formatDate(sale.createdAt, locale)} · {sale.staffName}
                    </span>
                    <span className="font-bold text-foreground tabular-nums">
                      {price(saleTotal(sale))}
                    </span>
                  </div>

                  {can("sale") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      nativeButton={false}
                      render={
                        <Link
                          href={`${href("/admin/sale/edit/")}?id=${encodeURIComponent(sale.id)}`}
                        />
                      }
                    >
                      <ExternalLink
                        data-icon="inline-start"
                        className="rtl:-scale-x-100"
                      />
                      {a.returns.viewSale}
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Request Activity Log (Edit mode) */}
            {request && can("activity") && requestHistory.length > 0 && (
              <Card>
                <CardHeader className="border-b pb-3">
                  <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                    <History className="size-4 text-muted-foreground" />
                    {a.returns.history}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-0 py-0">
                  <ol className="divide-y">
                    {requestHistory.map((e) => {
                      const detail = describeActivity(e, a);
                      return (
                        <li
                          key={e.id}
                          className="space-y-1 px-4 py-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone={activityTone[e.action]}>
                              {a.activity.actions[e.action]}
                            </StatusBadge>
                            {detail && typeof detail !== "string" && (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                {detail.from}
                                <ArrowRight className="size-3 rtl:rotate-180" />
                                <span className="font-semibold text-foreground">
                                  {detail.to}
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {e.staffName} ·{" "}
                            <span dir="ltr">
                              {formatDateTime(e.createdAt, locale)}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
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
          body={request.status === "completed" ? a.returns.deleteUndoBody : undefined}
          onConfirm={() => {
            undoReturnStock(request, `${a.common.delete}: ${docLabel || request.slug}`);
            returns.remove(request.id);
            logActivity({
              module: "returns",
              action: "delete",
              target: docLabel || request.slug,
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
