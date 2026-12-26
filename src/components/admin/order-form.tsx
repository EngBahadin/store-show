"use client";

import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Eye,
  Landmark,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { ColorDot } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { CouponCodeInput } from "@/components/admin/discount-parts";
import { OrderLocationPicker } from "@/components/admin/order-map";
import { deleteOrders } from "@/components/admin/order-status";
import {
  QuickCustomerDialog,
  QuickProductDialog,
} from "@/components/admin/quick-create";
import {
  ConfirmDialog,
  FormDialog,
  LabelAddButton,
  PageHeader,
  StatusBadge,
  TextArea,
} from "@/components/admin/ui";
import { MoneyControl, MoneyInput } from "@/components/admin/money-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GENDERS, productImage, type Product, type ProductColor } from "@/data/products";
import { useGoBack } from "@/lib/admin/use-go-back";
import { useDirty } from "@/lib/admin/use-dirty";
import { RETURN_REASONS } from "@/lib/admin/analytics";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_MAP_CENTER,
  locationForCustomer,
  resolveOrderLocation,
} from "@/lib/admin/locations";
import {
  logActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import {
  BANK_PROVIDER_LABELS,
  BANK_PROVIDERS,
  newId,
  type BankProvider,
  type Customer,
  type Order,
  type OrderItem,
  type OrderLocation,
  type ReturnReason,
} from "@/lib/admin/types";
import { colorName, colorsOf } from "@/lib/colors";
import { formatNumber, toLatinDigits } from "@/lib/format";
import { liveDiscounts, quote, useDiscountPricing } from "@/lib/store/discounts";
import { getStoreSettings } from "@/lib/store/store-settings";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

type Line = {
  key: string;
  /** Empty until a product is picked. */
  slug: string;
  name: string;
  size: number | null;
  /** Only for products stocked in colors. */
  color?: ProductColor;
  qty: number;
  price: number;
  /** Set while the price comes from a discount; typing a price by hand clears it. */
  discountId?: string;
  discountName?: string;
  listPrice?: number;
};

/** One variant of the order that the edit takes pairs away from. */
type ReturnRow = {
  key: string;
  slug: string;
  name: string;
  size: number;
  color?: ProductColor;
  qty: number;
  price: number;
  reason: ReturnReason;
};

const variantKey = (i: { slug: string; size: number; color?: ProductColor }) =>
  `${i.slug}|${i.size}|${i.color?.id ?? ""}`;

/** Pairs the edited items hold fewer of than the saved order: removed lines and lowered quantities. */
function reducedItems(before: OrderItem[], after: OrderItem[]): ReturnRow[] {
  const kept = new Map<string, number>();
  for (const i of after) kept.set(variantKey(i), (kept.get(variantKey(i)) ?? 0) + i.qty);
  const rows = new Map<string, ReturnRow>();
  for (const i of before) {
    const key = variantKey(i);
    const row = rows.get(key);
    if (row) row.qty += i.qty;
    else
      rows.set(key, {
        key,
        slug: i.slug,
        name: i.name,
        size: i.size,
        color: i.color,
        qty: i.qty,
        price: i.price,
        reason: "size",
      });
  }
  return [...rows.values()]
    .map((r) => ({ ...r, qty: r.qty - (kept.get(r.key) ?? 0) }))
    .filter((r) => r.qty > 0);
}

/** Pairs the edited items hold more of than the saved order (or all of them, for a new order). */
function addedItems(before: OrderItem[], after: OrderItem[]): ReturnRow[] {
  const had = new Map<string, number>();
  for (const i of before) had.set(variantKey(i), (had.get(variantKey(i)) ?? 0) + i.qty);
  const rows = new Map<string, ReturnRow>();
  for (const i of after) {
    const key = variantKey(i);
    const row = rows.get(key);
    if (row) row.qty += i.qty;
    else
      rows.set(key, { key, slug: i.slug, name: i.name, size: i.size, color: i.color, qty: i.qty, price: i.price, reason: "size" });
  }
  return [...rows.values()]
    .map((r) => ({ ...r, qty: r.qty - (had.get(r.key) ?? 0) }))
    .filter((r) => r.qty > 0);
}

const blankLine = (): Line => ({
  key: newId("ln"),
  slug: "",
  name: "",
  size: null,
  qty: 1,
  price: 0,
});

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

/**
 * Add or edit an order on its own page. Step one is the customer and the
 * items; submitting opens step two, the payment dialog, whose confirm button
 * saves the order. New orders always start as "pending" and take their pairs
 * out of stock.
 */
export function OrderForm({ order }: { order?: Order | null }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const orders = useOrders();
  const returns = useReturns();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, totalOf, applyStock } = useStock();
  /** A line's price for a product and size: the catalogue price less any discount running on panel orders. */
  const priceFields = (product: Product, size: number | null) => {
    const q = quoteOf(product, size ?? undefined);
    return {
      price: q.price,
      discountId: q.discount?.id,
      discountName: q.discount?.name,
      listPrice: q.discount ? q.base : undefined,
    };
  };

  const initialCustomer = customers.find((c) => c.id === order?.customerId);

  const [customerId, setCustomerId] = useState(order?.customerId ?? "");
  // Coupon discounts count only while their code is typed in.
  const [coupon, setCoupon] = useState("");
  const { quoteOf } = useDiscountPricing("orders", coupon);
  const [lines, setLines] = useState<Line[]>(() =>
    order
      ? order.items.map((it, i) => ({ ...it, key: `ln-${i}` }))
      : [blankLine()],
  );
  const [deliveryFee, setDeliveryFee] = useState(
    () => order?.deliveryFee ?? getStoreSettings().deliveryFee,
  );
  const [discount, setDiscount] = useState(order?.discount ?? 0);
  const [note, setNote] = useState(order?.note ?? "");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank">(
    order?.paymentMethod === "bank" ? "bank" : "cash",
  );
  const [bankProvider, setBankProvider] = useState<BankProvider | null>(
    order?.bankProvider ?? null,
  );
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
  const [productQuery, setProductQuery] = useState<{
    lineKey: string;
    query: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [triedSubmit, setTriedSubmit] = useState(false);
  const [viewingCustomer, setViewingCustomer] = useState(false);
  /** Step two: the items checked out, the payment dialog is open. */
  const [paying, setPaying] = useState<OrderItem[] | null>(null);
  /** Editing only: pairs taken off the order, each needing a return reason before payment. */
  const [returning, setReturning] = useState<{
    items: OrderItem[];
    rows: ReturnRow[];
  } | null>(null);

  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty({
    customerId,
    coupon,
    lines,
    deliveryFee,
    discount,
    note,
    paymentMethod,
    bankProvider,
    location,
  });

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const productBySlug = useMemo(
    () => new Map(products.map((p) => [p.slug, p])),
    [products],
  );

  const customerOptions = useMemo<ComboOption[]>(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.name,
        description: [c.phone, c.city].filter(Boolean).join(" · "),
        keywords: `${c.phone} ${c.city} ${c.address}`,
        icon: (
          <span className="flex size-6 items-center justify-center rounded-full border bg-card text-[10px] font-bold">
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
          group: p.gender,
        };
      }),
    [products, totalOf, price, a, locale],
  );

  const genderFacet = useMemo(
    () => ({
      label: a.products.gender,
      options: GENDERS.map((g) => ({ value: g, label: a.products.genders[g] })),
    }),
    [a],
  );

  const pickCustomer = (nextId: string, picked?: Customer) => {
    setCustomerId(nextId);
    if (!order && !pinTouched) {
      const next = picked ?? customers.find((c) => c.id === nextId);
      if (next) setLocation(locationForCustomer(next));
    }
  };

  /**
   * A new coupon code can bring in (or drop) a coupon discount: re-price lines
   * still at the automatic price, keeping any price typed by hand.
   */
  const changeCoupon = (next: string) => {
    setCoupon(next);
    const live = liveDiscounts("orders", undefined, next);
    setLines((prev) =>
        prev.map((l) => {
          const product = productBySlug.get(l.slug);
          if (!product || l.price !== quoteOf(product, l.size ?? undefined).price) return l;
          const q = quote(product, l.size ?? undefined, live);
          return {
            ...l,
            price: q.price,
            discountId: q.discount?.id,
            discountName: q.discount?.name,
            listPrice: q.discount ? q.base : undefined,
          };
        }),
      );
  };

  const syncFromCustomer = () => {
    if (!selectedCustomer) return;
    setLocation(locationForCustomer(selectedCustomer));
    setPinTouched(true);
    toast.success(a.orders.locationFound);
  };

  const patchLine = (key: string, changes: Partial<Line>) =>
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...changes } : l)),
    );

  const pickProduct = (key: string, product: Product) => {
    // Start on the first color, then the first size of it, that still has pairs.
    const colors = colorsOf(product);
    const color =
      colors.find((c) => totalOf(product, c.id) > 0) ?? colors[0];
    const size =
      product.sizes.find((s) => qtyOf(product, s, color?.id) > 0) ??
      product.sizes[0] ??
      null;
    patchLine(key, {
      slug: product.slug,
      name: product.name,
      ...priceFields(product, size),
      size,
      color,
    });
  };

  /** Every line must name one of its product's own colors. */
  const missingColor = (l: Line) => {
    const product = productBySlug.get(l.slug);
    return Boolean(product && !colorsOf(product).some((c) => c.id === l.color?.id));
  };

  const subtotal = lines.reduce(
    (sum, l) => sum + (l.slug ? l.price * l.qty : 0),
    0,
  );
  const total = Math.max(0, subtotal + deliveryFee - discount);
  const pairs = lines.reduce((sum, l) => sum + (l.slug ? l.qty : 0), 0);

  const viewHref = (id: string) =>
    `${href("/admin/orders/view/")}?id=${encodeURIComponent(id)}`;

  /** Step one: check the customer and items, then move on to payment. */
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    if (!customerId) {
      toast.error(a.orders.needCustomer);
      return;
    }
    const items: OrderItem[] = lines
      .filter((l) => l.slug && l.size != null && l.qty > 0)
      .map((l) => ({
        slug: l.slug,
        name: l.name,
        size: l.size!,
        ...(l.color ? { color: l.color } : {}),
        qty: l.qty,
        price: l.price,
        ...(l.discountId
          ? { discountId: l.discountId, discountName: l.discountName, listPrice: l.listPrice }
          : {}),
      }));
    if (items.length === 0 || lines.some((l) => l.slug && l.size == null)) {
      toast.error(a.orders.needItems);
      return;
    }
    if (lines.some((l) => l.slug && missingColor(l))) {
      toast.error(a.colors.needColor);
      return;
    }
    // Pairs this save takes off the shelf: all of a new order, or only what an edit adds.
    // A cancelled order holds no stock, so editing it takes none.
    if (order?.status !== "cancelled") {
      for (const row of addedItems(order?.items ?? [], items)) {
        const product = productBySlug.get(row.slug);
        if (product && product.sizes.includes(row.size) && row.qty > qtyOf(product, row.size, row.color?.id)) {
          toast.error(`${a.sale.outOfStockError}: ${row.name} (EU ${row.size})`);
          return;
        }
      }
    }
    // Fewer pairs than before: ask why each one comes back before payment.
    const rows = order ? reducedItems(order.items, items) : [];
    if (rows.length > 0) {
      setReturning({ items, rows });
      return;
    }
    if (order) save(items);
    else setPaying(items);
  };

  /** Logs the pairs taken off an edited order as completed returns and puts them back in stock. */
  const saveReturns = (target: Order, returnRows: ReturnRow[]) => {
    if (returnRows.length === 0) return;
    // A cancelled order's pairs are already back on the shelf.
    const restock = target.status !== "cancelled";
    for (const row of returnRows) {
      for (let n = 0; n < row.qty; n++) {
        const id = newId("ret");
        returns.create({
          id,
          createdAt: new Date().toISOString(),
          orderId: target.id,
          type: "return",
          slug: row.slug,
          size: row.size,
          color: row.color,
          reason: row.reason,
          status: "completed",
          offOrder: true,
          refund: row.price,
          note: "",
        });
        logActivity({
          module: "returns",
          action: "create",
          target: `#${target.number} · ${row.name}`,
          targetId: id,
        });
      }
    }
    if (!restock) return;
    applyStock(
      returnRows.flatMap((row) => {
        const product = productBySlug.get(row.slug);
        return product && product.sizes.includes(row.size)
          ? [
              {
                product,
                size: row.size,
                color: row.color?.id,
                delta: row.qty,
                reason: "return" as const,
                note: `#${target.number}`,
              },
            ]
          : [];
      }),
    );
  };

  /** Step two: the payment is confirmed, save the order. */
  const save = (items: OrderItem[], returnRows: ReturnRow[] = []) => {
    if (paymentMethod === "bank" && !bankProvider) {
      toast.error(a.sale.needBank);
      return;
    }
    const data = {
      customerId,
      items,
      deliveryFee,
      discount,
      note: note.trim(),
      paymentMethod,
      bankProvider: paymentMethod === "bank" ? (bankProvider ?? undefined) : undefined,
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
      saveReturns(order, returnRows);
      if (order.status !== "cancelled") {
        applyStock(
          addedItems(order.items, items).flatMap((row) => {
            const product = productBySlug.get(row.slug);
            return product && product.sizes.includes(row.size)
              ? [
                  {
                    product,
                    size: row.size,
                    color: row.color?.id,
                    delta: -row.qty,
                    reason: "sale" as const,
                    note: `#${order.number}`,
                  },
                ]
              : [];
          }),
        );
      }
      logActivity({
        module: "orders",
        action: "update",
        target: `#${order.number}`,
        targetId: order.id,
      });
      toast.success(a.common.saved);
      router.push(viewHref(order.id));
      return;
    }

    const id = newId("ord");
    const number = Math.max(1000, ...orders.items.map((o) => o.number)) + 1;
    orders.create({
      id,
      number,
      createdAt: new Date().toISOString(),
      channel: "whatsapp",
      status: "pending",
      ...data,
    });
    applyStock(
      items.flatMap((item) => {
        const product = productBySlug.get(item.slug);
        return product && product.sizes.includes(item.size)
          ? [
              {
                product,
                size: item.size,
                color: item.color?.id,
                delta: -item.qty,
                reason: "sale" as const,
                note: `#${number}`,
              },
            ]
          : [];
      }),
    );
    logActivity({
      module: "orders",
      action: "create",
      target: `#${number}`,
      targetId: id,
    });
    toast.success(a.common.created);
    router.push(viewHref(id));
  };

  const cancelHref = order ? viewHref(order.id) : href("/admin/orders/");
  const goBack = useGoBack(cancelHref);

  /** Payment method, fees, totals and note: a dialog step for new orders, inline when editing. */
  const paymentFields = (
    <>
      <div className="space-y-2">
        <div className="text-xs font-medium">{a.sale.paymentMethod}</div>
        <RadioGroup
          value={paymentMethod}
          onValueChange={(v) => setPaymentMethod(v === "bank" ? "bank" : "cash")}
          className="grid grid-cols-2 gap-2"
        >
          {(["cash", "bank"] as const).map((method) => {
            const Icon = method === "cash" ? Banknote : Landmark;
            return (
              <label
                key={method}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors",
                  paymentMethod === method
                    ? "border-primary bg-primary/5 text-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <RadioGroupItem value={method} />
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{a.sale.payments[method]}</span>
              </label>
            );
          })}
        </RadioGroup>
        {paymentMethod === "bank" && (
          <RadioGroup
            value={bankProvider ?? ""}
            onValueChange={(v) => {
              const next = BANK_PROVIDERS.find((b) => b === v);
              if (next) setBankProvider(next);
            }}
            aria-label={a.sale.selectBank}
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {BANK_PROVIDERS.map((provider) => (
              <label
                key={provider}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
                  bankProvider === provider
                    ? "border-primary bg-primary/5 text-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                <RadioGroupItem value={provider} />
                <span className="truncate">{BANK_PROVIDER_LABELS[provider]}</span>
              </label>
            ))}
          </RadioGroup>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <MoneyInput
          label={a.orders.deliveryFee}
          value={deliveryFee}
          onChange={setDeliveryFee}
        />
        <MoneyInput
          label={a.orders.discount}
          value={discount}
          onChange={setDiscount}
        />
      </div>
      <div className="space-y-1.5 rounded-lg border bg-card p-3 text-xs">
        <SummaryRow label={a.orders.subtotal} value={price(subtotal)} />
        <SummaryRow label={a.orders.deliveryFee} value={price(deliveryFee)} />
        {discount > 0 && (
          <SummaryRow
            label={a.orders.discount}
            value={`− ${price(discount)}`}
          />
        )}
        <div className="border-t border-border pt-1.5">
          <SummaryRow label={a.orders.total} value={price(total)} strong />
        </div>
      </div>
      <TextArea
        label={`${a.common.notes} (${a.common.optional})`}
        value={note}
        onChange={setNote}
      />
    </>
  );

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <BackLink fallback={href("/admin/orders/")}>{a.orders.backToOrders}</BackLink>
          <PageHeader
            title={order ? `${a.orders.edit} #${order.number}` : a.orders.add}
            subtitle={order ? a.orders.editSubtitle : a.orders.newSubtitle}
            actions={
              <>
                {order && can("returns", "create") && order.status !== "cancelled" && (
                  <Button
                    type="button"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <Link
                        href={`${href("/admin/returns/new/")}?order=${encodeURIComponent(order.id)}`}
                      />
                    }
                  >
                    <ArrowLeftRight data-icon="inline-start" />
                    {a.nav.returns}
                  </Button>
                )}
                {order && can("orders", "delete") && (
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
                  render={<Link href={cancelHref} onClick={goBack} />}
                >
                  {a.common.cancel}
                </Button>
                <Button type="submit" disabled={Boolean(order) && !dirty}>
                  {order ? a.common.save : a.orders.continueToPayment}
                </Button>
              </>
            }
          />
        </div>

        <div className="space-y-6">
          {/* One card: who the order is for, and what's in it */}
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-sm font-semibold">
                {a.orders.customerAndItems}
              </CardTitle>
              <CardAction>
                <Badge variant="secondary" className="tabular-nums">
                  {pairs} {pairs === 1 ? a.common.pair : a.common.pairs}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium">
                    {a.orders.customer}
                    <span className="text-muted-foreground ms-0.5">*</span>
                  </div>
                  {can("orders", "create") && (
                    <LabelAddButton
                      label={a.customers.add}
                      onClick={() => setCustomerQuery("")}
                    />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <ComboboxField
                      value={customerId || null}
                      onValueChange={(v) => v && pickCustomer(v)}
                      options={customerOptions}
                      placeholder={a.orders.searchCustomer}
                      emptyText={a.orders.noCustomerMatch}
                      onCreate={
                        can("orders", "create") ? setCustomerQuery : undefined
                      }
                      createLabel={a.customers.add}
                      invalid={triedSubmit && !customerId}
                      aria-label={a.orders.customer}
                    />
                  </div>
                  {selectedCustomer && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-lg"
                      onClick={() => setViewingCustomer(true)}
                      aria-label={a.customers.view}
                      title={a.customers.view}
                      className="shrink-0"
                    >
                      <Eye />
                    </Button>
                  )}
                </div>
              </div>

              <div className="max-w-xs">
                <CouponCodeInput
                  channel="orders"
                  value={coupon}
                  onChange={changeCoupon}
                />
              </div>

              {order && (
                <div className="space-y-4 rounded-lg border p-4">
                  <div className="text-sm font-semibold">{a.orders.payment}</div>
                  {paymentFields}
                </div>
              )}

              <Separator />

              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-xs font-medium">
                    {a.orders.items}
                    <span className="text-muted-foreground ms-0.5">*</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {a.orders.itemsHint}
                  </span>
                </div>

                <div className="overflow-hidden rounded-lg border">
                  <Table className="text-xs" containerClassName="rounded-none! border-0!">
                    <TableHeader className="bg-card">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-8 px-2 text-center">
                          #
                        </TableHead>
                        <TableHead className="min-w-[220px] px-2">
                          {a.orders.product}
                        </TableHead>
                        <TableHead className="w-36 px-2">
                          {a.colors.color}
                        </TableHead>
                        <TableHead className="w-28 px-2">
                          {a.orders.size}
                        </TableHead>
                        <TableHead className="w-20 px-2">
                          {a.orders.qty}
                        </TableHead>
                        <TableHead className="w-28 px-2">
                          {a.orders.unitPrice}
                        </TableHead>
                        <TableHead className="px-2 text-end">
                          {a.orders.lineTotal}
                        </TableHead>
                        <TableHead className="w-10 px-2">
                          <span className="sr-only">{a.common.actions}</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.length === 0 && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell
                            colSpan={8}
                            className="py-6 text-center text-muted-foreground"
                          >
                            {a.orders.needItems}
                          </TableCell>
                        </TableRow>
                      )}
                      {lines.map((line, index) => {
                        const product = productBySlug.get(line.slug);
                        const options =
                          line.slug && !product
                            ? [
                                {
                                  value: line.slug,
                                  label: line.name,
                                  description: a.orders.removedProduct,
                                },
                                ...productOptions,
                              ]
                            : productOptions;
                        const available =
                          product && line.size != null
                            ? qtyOf(product, line.size, line.color?.id) +
                              (order && order.status !== "cancelled"
                                ? order.items
                                    .filter((i) => variantKey(i) === variantKey({ slug: line.slug, size: line.size!, color: line.color }))
                                    .reduce((sum, i) => sum + i.qty, 0)
                                : 0)
                            : null;
                        // Every pair needs one of the product's own colors, each with its own pairs.
                        const colors = product ? colorsOf(product) : [];
                        const short = available != null && line.qty > available;
                        const sizes =
                          product?.sizes ??
                          (line.size != null ? [line.size] : []);
                        return (
                          <TableRow
                            key={line.key}
                            className="align-top hover:bg-transparent"
                          >
                            <TableCell className="px-2 pt-4 text-center font-bold text-muted-foreground tabular-nums">
                              {index + 1}
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              <ComboboxField
                                value={line.slug || null}
                                onValueChange={(slug) => {
                                  const p = slug
                                    ? productBySlug.get(slug)
                                    : undefined;
                                  if (p) pickProduct(line.key, p);
                                }}
                                options={options}
                                facet={genderFacet}
                                placeholder={a.orders.searchProduct}
                                emptyText={a.orders.noProductMatch}
                                onCreate={
                                  can("products", "create")
                                    ? (query) =>
                                        setProductQuery({
                                          lineKey: line.key,
                                          query,
                                        })
                                    : undefined
                                }
                                createLabel={a.products.add}
                                invalid={
                                  triedSubmit &&
                                  !line.slug &&
                                  lines.length === 1
                                }
                                aria-label={`${a.orders.product} ${index + 1}`}
                              />
                              {short && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="size-3.5 shrink-0" />
                                  {a.orders.lowStockWarning.replace(
                                    "{count}",
                                    String(available),
                                  )}
                                </p>
                              )}
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              {colors.length > 0 && product ? (
                                <Select
                                  items={colors.map((c) => ({
                                    value: c.id,
                                    label: colorName(c, locale),
                                  }))}
                                  value={line.color?.id ?? null}
                                  onValueChange={(v) => {
                                    const color = colors.find((c) => c.id === v);
                                    if (color) patchLine(line.key, { color });
                                  }}
                                >
                                  <SelectTrigger
                                    className="h-9 w-full"
                                    aria-label={a.colors.color}
                                    aria-invalid={
                                      (triedSubmit && !line.color) || undefined
                                    }
                                  >
                                    {line.color && <ColorDot color={line.color} />}
                                    <SelectValue placeholder={a.colors.pickColor} className="flex-1" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {colors.map((c) => (
                                      <SelectItem key={c.id} value={c.id}>
                                        <ColorDot color={c} />
                                        {line.size != null
                                          ? `${colorName(c, locale)} (${qtyOf(product, line.size, c.id)})`
                                          : colorName(c, locale)}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : product ? (
                                <span className="inline-flex h-9 items-center px-1 text-[11px] leading-tight text-amber-700 dark:text-amber-400">
                                  {a.colors.noColorsYet}
                                </span>
                              ) : line.color ? (
                                <span className="inline-flex h-9 items-center gap-1.5 px-1 text-muted-foreground">
                                  <ColorDot color={line.color} />
                                  {colorName(line.color, locale)}
                                </span>
                              ) : (
                                <span className="inline-flex h-9 items-center px-1 text-muted-foreground">
                                  —
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              <Select
                                items={sizes.map((s) => ({
                                  value: s,
                                  label: fmtSize(s),
                                }))}
                                value={line.size}
                                onValueChange={(size) => {
                                  if (size == null) return;
                                  // Another size can have another discount; a price typed by hand stays.
                                  const automatic =
                                    product &&
                                    line.price === quoteOf(product, line.size ?? undefined).price;
                                  patchLine(line.key, {
                                    size: size as number,
                                    ...(automatic ? priceFields(product, size as number) : {}),
                                  });
                                }}
                                disabled={!line.slug}
                              >
                                <SelectTrigger
                                  className="h-9 w-full"
                                  aria-label={a.orders.size}
                                  aria-invalid={
                                    (triedSubmit &&
                                      line.slug &&
                                      line.size == null) ||
                                    undefined
                                  }
                                >
                                  <SelectValue placeholder="—" />
                                </SelectTrigger>
                                <SelectContent>
                                  {sizes.map((s) => (
                                    <SelectItem key={s} value={s}>
                                      {product
                                        ? `${fmtSize(s)} (${qtyOf(product, s, line.color?.id)})`
                                        : fmtSize(s)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              <CellNumber
                                label={a.orders.qty}
                                value={line.qty}
                                min={1}
                                disabled={!line.slug}
                                onChange={(qty) => patchLine(line.key, { qty })}
                              />
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              <InputGroup className="h-9">
                                <MoneyControl
                                  aria-label={a.orders.unitPrice}
                                  value={line.price}
                                  disabled={!line.slug}
                                  onChange={(p) =>
                                    patchLine(line.key, {
                                      price: p,
                                      discountId: undefined,
                                      discountName: undefined,
                                      listPrice: undefined,
                                    })
                                  }
                                />
                              </InputGroup>
                            </TableCell>
                            <TableCell className="px-2 pt-4 text-end font-extrabold tabular-nums whitespace-nowrap">
                              {line.slug ? price(line.price * line.qty) : "—"}
                            </TableCell>
                            <TableCell className="px-2 py-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-lg"
                                onClick={() =>
                                  setLines((prev) =>
                                    prev.filter((l) => l.key !== line.key),
                                  )
                                }
                                aria-label={a.common.delete}
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
                              >
                                <Trash2 />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-dashed"
                  onClick={() => setLines((prev) => [...prev, blankLine()])}
                >
                  <Plus data-icon="inline-start" />
                  {a.orders.addLine}
                </Button>
              </div>
            </CardContent>
          </Card>

          <OrderLocationPicker
            value={location}
            onChange={(next) => {
              setPinTouched(true);
              setLocation(next);
            }}
            customer={selectedCustomer}
            onUseCustomerAddress={
              selectedCustomer ? syncFromCustomer : undefined
            }
          />
        </div>
      </form>

      {/* Dialogs sit outside the form so their own submit never saves the order. */}
      <FormDialog
        open={returning !== null}
        onOpenChange={(open) => !open && setReturning(null)}
        title={a.orders.returnItems}
        submitLabel={a.common.save}
        onSubmit={() => {
          if (!returning) return;
          const { items, rows } = returning;
          setReturning(null);
          save(items, rows);
        }}
      >
        <p className="text-xs text-muted-foreground">{a.orders.returnItemsHint}</p>
        <ul className="space-y-2.5">
          {returning?.rows.map((row) => (
            <li key={row.key} className="space-y-2 rounded-lg border bg-card p-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  EU {fmtSize(row.size)}
                </span>
                {row.color && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                    <ColorDot color={row.color} className="size-2.5" />
                    {colorName(row.color, locale)}
                  </span>
                )}
                <Badge variant="secondary" className="shrink-0 tabular-nums">
                  ×{row.qty}
                </Badge>
              </div>
              <Select
                items={RETURN_REASONS.map((r) => ({ value: r, label: a.returns.reasons[r] }))}
                value={row.reason}
                onValueChange={(v) => {
                  const reason = RETURN_REASONS.find((r) => r === v);
                  if (!reason) return;
                  setReturning((prev) =>
                    prev && {
                      ...prev,
                      rows: prev.rows.map((r) => (r.key === row.key ? { ...r, reason } : r)),
                    },
                  );
                }}
              >
                <SelectTrigger className="h-9 w-full" aria-label={a.returns.reason}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RETURN_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {a.returns.reasons[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </li>
          ))}
        </ul>
      </FormDialog>

      <FormDialog
        open={paying !== null}
        onOpenChange={(open) => !open && setPaying(null)}
        title={a.orders.payment}
        submitLabel={order ? a.common.save : a.orders.confirmOrder}
        onSubmit={() => {
          if (paying) save(paying);
        }}
      >
        <p className="text-xs text-muted-foreground">{a.orders.paymentHint}</p>
        {paymentFields}
      </FormDialog>

      {selectedCustomer && (
        <CustomerInfoDialog
          customer={selectedCustomer}
          open={viewingCustomer}
          onOpenChange={setViewingCustomer}
        />
      )}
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

/** A label-less whole-number input for table cells. */
function CellNumber({
  label,
  value,
  onChange,
  min = 0,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  disabled?: boolean;
}) {
  return (
    <InputGroup className="h-9">
      <InputGroupInput
        type="text"
        inputMode="numeric"
        dir="ltr"
        aria-label={label}
        disabled={disabled}
        value={Number.isFinite(value) ? String(value) : ""}
        onChange={(e) => {
          const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
          onChange(digits === "" ? min : Math.max(min, parseInt(digits, 10)));
        }}
        className="text-start tabular-nums"
      />
    </InputGroup>
  );
}

/** The picked customer's details, opened from the eye button next to the picker. */
function CustomerInfoDialog({
  customer,
  open,
  onOpenChange,
}: {
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { a, locale, href } = useAdminI18n();
  const { items: orders } = useOrders();
  const count = orders.filter((o) => o.customerId === customer.id).length;
  const whatsapp = customer.phone.replace(/\D/g, "").replace(/^0/, "964");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {customer.name}
            {customer.vip && (
              <StatusBadge tone="info">{a.customers.vip}</StatusBadge>
            )}
          </DialogTitle>
          <DialogDescription>{a.customers.view}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-xs">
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
          <dl className="space-y-1.5">
            <InfoRow label={a.common.city} value={customer.city || "—"} />
            <InfoRow label={a.common.address} value={customer.address || "—"} />
            <InfoRow label={a.customers.orders} value={formatNumber(count)} />
            <InfoRow
              label={a.customers.since}
              value={formatDate(customer.createdAt, locale)}
            />
            {customer.note && (
              <InfoRow label={a.common.notes} value={customer.note} />
            )}
          </dl>
          <Button
            variant="outline"
            className="w-full"
            nativeButton={false}
            render={
              <Link
                href={`${href("/admin/customers/view/")}?id=${encodeURIComponent(customer.id)}`}
                target="_blank"
              />
            }
          >
            <Eye data-icon="inline-start" />
            {a.customers.view}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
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
    <div
      className={cn(
        "flex items-center justify-between",
        strong ? "text-sm font-extrabold" : "text-muted-foreground",
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "tabular-nums",
          strong ? "text-foreground" : "font-semibold text-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}
