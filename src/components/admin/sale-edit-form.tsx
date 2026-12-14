"use client";

import { ArrowLeft, ArrowLeftRight, Ban, Info, Lock, RotateCcw, Undo2, UserRound, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ColorDot, ColorTag } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { ExchangeLines, ExchangePair, PriceDiffRow } from "@/components/admin/exchange-pair";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  FormDialog,
  NumberInput,
  PageHeader,
  StatusBadge,
  TextArea,
} from "@/components/admin/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { productImage, type Product } from "@/data/products";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { saleLineFor } from "@/lib/admin/pos-cart";
import {
  logActivity,
  useCustomers,
  useSales,
  useSession,
  useStock,
  type StockChange,
} from "@/lib/admin/stores";
import { saleStatusTone } from "@/lib/admin/tones";
import {
  newId,
  saleCatalogSubtotal,
  saleSubtotal,
  saleTotal,
  type PaymentMethod,
  type Sale,
  type SaleAdjustment,
  type SaleItem,
} from "@/lib/admin/types";
import { colorName, colorsOf } from "@/lib/colors";
import { toLatinDigits } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

/** One variant of a product: the unit stock is counted in. */
const variantKey = (item: { slug: string; size: number; color?: { id: string } }) =>
  `${item.slug}|${item.size}|${item.color?.id ?? ""}`;

function qtyByVariant(items: SaleItem[]) {
  const map = new Map<string, number>();
  for (const item of items) map.set(variantKey(item), (map.get(variantKey(item)) ?? 0) + item.qty);
  return map;
}

/** Where a sale's history page lives, with the history tab open. */
export function useSaleHistoryHref() {
  const { href } = useAdminI18n();
  return `${href("/admin/sale/")}?tab=history`;
}

/** Voids a completed sale and puts every pair it sold back on the shelf. */
export function useVoidSale() {
  const { a } = useAdminI18n();
  const sales = useSales();
  const { products } = useSeller();
  const { applyStock } = useStock();

  return (sale: Sale) => {
    if (sale.status === "voided") return;
    sales.update(sale.id, { status: "voided" });
    logActivity({ module: "sale", action: "void", target: `#S-${sale.number}`, targetId: sale.id });
    applyStock(
      sale.items.flatMap((item) => {
        const product = products.find((p) => p.slug === item.slug);
        return product
          ? [
              {
                product,
                size: item.size,
                color: item.color?.id,
                delta: item.qty,
                reason: "return" as const,
                note: `Void #S-${sale.number}`,
              },
            ]
          : [];
      }),
    );
    toast.success(a.sale.voidedDone);
  };
}

type CustomerPick = { id?: string; name: string; phone?: string };
type Pending = { mode: "return" | "exchange"; index: number };

/**
 * Edits a recorded sale on its own page. Quantities are fixed: taking an item
 * off the sale is a return (its pairs go back on the shelf), an item can be
 * exchanged for another size or color of the same product, and the whole sale
 * can be voided. Customer, payment, prices, discount and note stay editable.
 */
export function SaleEditForm({ sale }: { sale: Sale }) {
  const router = useRouter();
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const historyHref = useSaleHistoryHref();
  const { me } = useSession();
  const sales = useSales();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, applyStock } = useStock();
  const voidSale = useVoidSale();

  const [customer, setCustomer] = useState<CustomerPick | null>(
    sale.customerName ? { id: sale.customerId, name: sale.customerName, phone: sale.customerPhone } : null,
  );
  const [payment, setPayment] = useState<PaymentMethod>(sale.paymentMethod);
  const [items, setItems] = useState<SaleItem[]>(sale.items);
  const [discount, setDiscount] = useState(sale.discount);
  const [note, setNote] = useState(sale.note);
  /** Returns and exchanges made on this page, not saved yet. */
  const [pending, setPending] = useState<SaleAdjustment[]>([]);
  const [acting, setActing] = useState<Pending | null>(null);
  const [confirmVoid, setConfirmVoid] = useState(false);

  const isCompleted = sale.status === "completed";
  const currency = locale === "en" ? "IQD" : "د.ع";
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const before = useMemo(() => qtyByVariant(sale.items), [sale.items]);
  const now = useMemo(() => qtyByVariant(items), [items]);

  /** Pairs of a variant free to hand out: on the shelf, plus what this page has taken back but not saved. */
  const available = (product: Product, size: number, colorId?: string) => {
    const key = `${product.slug}|${size}|${colorId ?? ""}`;
    return qtyOf(product, size, colorId) + (before.get(key) ?? 0) - (now.get(key) ?? 0);
  };

  const customerOptions = useMemo<ComboOption[]>(
    () =>
      customers.map((c) => ({
        value: c.id,
        label: c.name,
        description: [c.phone, c.city].filter(Boolean).join(" · "),
        keywords: `${c.phone} ${c.city} ${c.address}`,
      })),
    [customers],
  );

  const setPrice = (index: number, unitPrice: number) =>
    setItems((prev) => prev.map((x, i) => (i === index ? { ...x, unitPrice } : x)));

  const record = (type: SaleAdjustment["type"], item: SaleItem, newItem?: SaleItem) =>
    setPending((prev) => [
      ...prev,
      {
        id: newId("sadj"),
        type,
        createdAt: new Date().toISOString(),
        staffName: me?.name ?? "Admin",
        item,
        newItem,
        refund: type === "return" ? item.unitPrice * item.qty : 0,
      },
    ]);

  /** Takes `pairs` off line `index`: the whole line, or part of it. */
  const takeOff = (list: SaleItem[], index: number, pairs: number) => {
    const line = list[index];
    return line.qty <= pairs
      ? list.filter((_, i) => i !== index)
      : list.map((x, i) => (i === index ? { ...x, qty: x.qty - pairs } : x));
  };

  const doReturn = (index: number, pairs: number) => {
    const line = items[index];
    const remaining = items.reduce((sum, x) => sum + x.qty, 0) - pairs;
    if (remaining <= 0) return void toast.error(a.sale.lastItemReturn);
    setItems(takeOff(items, index, pairs));
    record("return", { ...line, qty: pairs });
    toast.success(a.sale.returnedPending);
  };

  const doExchange = (index: number, pairs: number, size: number, colorId?: string, slug?: string) => {
    const line = items[index];
    const product = productBySlug.get(slug ?? line.slug);
    if (!product) return;
    const same = product.slug === line.slug;
    const color = colorsOf(product).find((c) => c.id === colorId) ?? (same ? line.color : undefined);
    // Same product: swapped at the price paid. Another product: at today's register price.
    const out: SaleItem = same ? { ...line, size, color, qty: pairs } : saleLineFor(product, size, pairs, color);
    const next = takeOff(items, index, pairs);
    // The replacement sits where the old line was.
    const at = line.qty <= pairs ? index : index + 1;
    setItems([...next.slice(0, at), out, ...next.slice(at)]);
    record("exchange", { ...line, qty: pairs }, out);
    toast.success(a.sale.exchangedPending);
  };

  const resetChanges = () => {
    setItems(sale.items);
    setPending([]);
  };

  const catalogSubtotal = saleCatalogSubtotal({ items });
  const subtotal = saleSubtotal({ items });
  const priceDiff = subtotal - catalogSubtotal;
  const total = Math.max(0, subtotal - discount);
  const originalTotal = saleTotal(sale);
  const balance = originalTotal - total; // > 0: refund the customer; < 0: collect

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return void toast.error(a.sale.lastItemReturn);
    const after = qtyByVariant(items);

    // Every variant whose pairs changed moves by the difference: returns put
    // pairs back, the out-going side of an exchange takes them.
    const changes: StockChange[] = [];
    if (isCompleted) {
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        const delta = (before.get(key) ?? 0) - (after.get(key) ?? 0);
        if (delta === 0) continue;
        const item = (items.find((x) => variantKey(x) === key) ?? sale.items.find((x) => variantKey(x) === key))!;
        const product = productBySlug.get(item.slug);
        if (!product) continue; // A deleted product has no shelf to go back to.
        if (delta < 0 && qtyOf(product, item.size, item.color?.id) < -delta) {
          return void toast.error(`${a.sale.outOfStockError}: ${item.name} (EU ${fmtSize(item.size)})`);
        }
        changes.push({
          product,
          size: item.size,
          color: item.color?.id,
          delta,
          reason: delta > 0 ? "return" : "sale",
          note: `${delta > 0 ? a.sale.returnItem : a.sale.exchangeItem} #S-${sale.number}`,
        });
      }
    }

    const next: Sale = {
      ...sale,
      customerId: customer?.id,
      customerName: customer?.name ?? "",
      customerPhone: customer?.phone,
      paymentMethod: payment,
      items,
      discount,
      note: note.trim(),
      adjustments: [...(sale.adjustments ?? []), ...pending],
    };
    sales.update(sale.id, next);
    if (changes.length > 0) applyStock(changes);
    logActivity({ module: "sale", action: "update", target: `#S-${sale.number}`, targetId: sale.id });
    for (const adj of pending) {
      const label = adj.type === "return" ? a.sale.returned : a.sale.exchanged;
      logActivity({
        module: "sale",
        action: "update",
        target: `#S-${sale.number} · ${label}: ${adj.item.name} ×${adj.item.qty}`,
        targetId: sale.id,
      });
    }
    toast.success(a.sale.editSaved);
    router.push(historyHref);
  };

  const actingLine = acting ? items[acting.index] : undefined;

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <Link
            href={historyHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5 rtl:rotate-180" />
            {a.sale.backToHistory}
          </Link>
          <PageHeader
            title={`${a.sale.editSale} #S-${sale.number}`}
            subtitle={`${formatDate(sale.createdAt, locale)} · ${a.sale.cashier}: ${sale.staffName}`}
            actions={
              <>
                {isCompleted && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmVoid(true)}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Ban data-icon="inline-start" />
                    {a.sale.voidAll}
                  </Button>
                )}
                <Button type="button" variant="outline" nativeButton={false} render={<Link href={historyHref} />}>
                  {a.common.cancel}
                </Button>
                <Button type="submit">{a.common.save}</Button>
              </>
            }
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Items: fixed quantities; return or exchange each line. */}
            <Card>
              <CardHeader className="border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  {a.sale.items}
                  <StatusBadge tone={saleStatusTone[sale.status]}>{a.sale.statuses[sale.status]}</StatusBadge>
                </CardTitle>
                <CardDescription className="text-xs">
                  {isCompleted ? a.sale.editSubtitle : a.sale.voidedNoChanges}
                </CardDescription>
                {pending.length > 0 && (
                  <CardAction>
                    <Button type="button" variant="ghost" size="sm" onClick={resetChanges}>
                      <RotateCcw data-icon="inline-start" />
                      {a.sale.resetChanges}
                    </Button>
                  </CardAction>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <ul className="divide-y">
                  {items.map((item, index) => {
                    const modified = item.unitPrice !== item.catalogPrice;
                    const product = productBySlug.get(item.slug);
                    return (
                      <li
                        key={`${variantKey(item)}-${index}`}
                        className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap"
                      >
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-muted">
                          <Image
                            src={productImage({ slug: item.slug, image: item.image })}
                            alt=""
                            fill
                            sizes="56px"
                            className="object-contain p-1"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="truncate text-sm font-semibold">{item.name}</div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono text-muted-foreground" dir="ltr">
                              {item.code}
                            </span>
                            {item.color && (
                              <Badge variant="outline" className="h-5 gap-1.5 px-1.5 font-medium">
                                <ColorTag color={item.color} />
                              </Badge>
                            )}
                            <Badge variant="secondary" className="h-5 px-1.5 tabular-nums">
                              EU {fmtSize(item.size)}
                            </Badge>
                            {/* Quantity is read-only: change it with a return or an exchange. */}
                            <Badge
                              variant="outline"
                              className="h-5 gap-1 px-1.5 tabular-nums text-muted-foreground"
                              title={a.sale.qtyLocked}
                            >
                              <Lock className="size-2.5" />
                              {a.sale.qty} {item.qty}
                            </Badge>
                          </div>
                          {!product && (
                            <div className="text-[10px] text-muted-foreground">{a.sale.productGone}</div>
                          )}
                        </div>

                        {/* Unit price */}
                        <div className="w-36">
                          <InputGroup className="h-9">
                            <InputGroupInput
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              aria-label={a.sale.unitPrice}
                              value={String(item.unitPrice)}
                              onChange={(e) => {
                                const digits = toLatinDigits(e.target.value).replace(/\D/g, "");
                                setPrice(index, digits === "" ? 0 : parseInt(digits, 10));
                              }}
                              className="text-start tabular-nums"
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText>{currency}</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                          {modified && (
                            <button
                              type="button"
                              onClick={() => setPrice(index, item.catalogPrice)}
                              className="mt-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:underline"
                            >
                              {a.sale.catalogPrice}: {price(item.catalogPrice)}
                            </button>
                          )}
                        </div>

                        <div className="w-24 whitespace-nowrap text-end text-sm font-bold tabular-nums">
                          {price(item.unitPrice * item.qty)}
                        </div>

                        {isCompleted && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!product}
                              onClick={() => setActing({ mode: "exchange", index })}
                            >
                              <ArrowLeftRight data-icon="inline-start" />
                              {a.sale.exchangeItem}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                item.qty > 1 ? setActing({ mode: "return", index }) : doReturn(index, 1)
                              }
                              className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Undo2 data-icon="inline-start" />
                              {a.sale.returnItem}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>

            <AdjustmentsCard saved={sale.adjustments ?? []} pending={pending} />
          </div>

          <div className="space-y-6">
            <Card>
              <CardContent className="space-y-5">
                <Field label={a.sale.customerOptional}>
                  {customer ? (
                    <div className="flex items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-2">
                      <UserRound className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="truncate text-sm font-semibold">{customer.name}</div>
                        {customer.phone && (
                          <div className="truncate text-[11px] text-muted-foreground" dir="ltr">
                            {customer.phone}
                          </div>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setCustomer(null)}
                        aria-label={a.sale.removeCustomer}
                        title={a.sale.removeCustomer}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <ComboboxField
                      value={null}
                      onValueChange={(v) => {
                        const c = v ? customers.find((x) => x.id === v) : undefined;
                        if (c) setCustomer({ id: c.id, name: c.name, phone: c.phone });
                      }}
                      options={customerOptions}
                      placeholder={`${a.sale.walkIn} — ${a.orders.searchCustomer}`}
                      emptyText={a.orders.noCustomerMatch}
                      aria-label={a.sale.customer}
                    />
                  )}
                </Field>

                <ChoicePills
                  label={a.sale.paymentMethod}
                  value={payment}
                  onChange={setPayment}
                  options={PAYMENT_METHODS.map((m) => ({ value: m, label: a.sale.payments[m] }))}
                />

                <NumberInput label={a.sale.discount} value={discount} onChange={setDiscount} suffix={currency} />
                <TextArea label={a.common.notes} value={note} onChange={setNote} />
              </CardContent>
            </Card>

            <div className="space-y-1.5 rounded-lg bg-muted/60 p-3.5 text-xs">
              {priceDiff !== 0 && (
                <>
                  <SummaryRow label={a.sale.catalogSubtotal} value={price(catalogSubtotal)} muted />
                  <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
                    <span>{a.sale.priceAdjustment}</span>
                    <span className="font-semibold tabular-nums" dir="ltr">
                      {priceDiff > 0 ? `+${price(priceDiff)}` : `−${price(Math.abs(priceDiff))}`}
                    </span>
                  </div>
                </>
              )}
              <SummaryRow label={a.sale.subtotal} value={price(subtotal)} />
              {discount > 0 && (
                <div className="flex items-center justify-between text-destructive">
                  <span>{a.sale.discount}</span>
                  <span className="font-semibold tabular-nums">− {price(discount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t pt-2 text-base font-extrabold">
                <span>{a.sale.newTotal}</span>
                <span className="tabular-nums">{price(total)}</span>
              </div>
              {balance !== 0 && (
                <>
                  <SummaryRow label={a.sale.originalTotal} value={price(originalTotal)} muted />
                  <div
                    className={cn(
                      "flex items-center justify-between rounded-md px-2 py-1.5 font-semibold",
                      balance > 0
                        ? "bg-destructive/10 text-destructive"
                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                    )}
                  >
                    <span>{balance > 0 ? a.sale.refundDue : a.sale.amountDue}</span>
                    <span className="tabular-nums">{price(Math.abs(balance))}</span>
                  </div>
                </>
              )}
            </div>

            {pending.length > 0 && (
              <Alert>
                <Info />
                <AlertDescription className="text-xs">{a.sale.unsavedHint}</AlertDescription>
              </Alert>
            )}
          </div>
        </div>
      </form>

      {/* Dialogs sit outside the form so their own submit never saves the sale. */}
      {acting && actingLine && (
        <AdjustDialog
          key={`${acting.mode}-${acting.index}`}
          mode={acting.mode}
          line={actingLine}
          products={products}
          available={available}
          onClose={() => setActing(null)}
          onConfirm={(pairs, size, colorId, slug) => {
            if (acting.mode === "return") doReturn(acting.index, pairs);
            else if (size !== undefined) doExchange(acting.index, pairs, size, colorId, slug);
            setActing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={confirmVoid}
        onOpenChange={setConfirmVoid}
        title={a.sale.voidConfirmTitle}
        body={a.sale.voidConfirmBody}
        confirmLabel={a.sale.voidAll}
        onConfirm={() => {
          voidSale(sale);
          router.push(historyHref);
        }}
      />
    </>
  );
}

function SummaryRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between text-muted-foreground">
      <span>{label}</span>
      <span className={cn("tabular-nums", muted ? "font-medium" : "font-semibold text-foreground")}>{value}</span>
    </div>
  );
}

/** Return part or all of a line, or swap it for another size / color, or for another product. */
function AdjustDialog({
  mode,
  line,
  products,
  available,
  onClose,
  onConfirm,
}: {
  mode: "return" | "exchange";
  line: SaleItem;
  products: Product[];
  available: (product: Product, size: number, colorId?: string) => number;
  onClose: () => void;
  onConfirm: (pairs: number, size?: number, colorId?: string, slug?: string) => void;
}) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const [pairs, setPairs] = useState(line.qty);
  const [slug, setSlug] = useState(line.slug);
  const product = products.find((p) => p.slug === slug);
  const same = slug === line.slug;
  const colors = product ? colorsOf(product) : [];
  const [colorId, setColorId] = useState<string | undefined>(line.color?.id ?? colors[0]?.id);
  const [size, setSize] = useState<number | null>(null);

  const isReturn = mode === "return";
  const sameVariant = (s: number) => same && s === line.size && (colorId ?? "") === (line.color?.id ?? "");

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

  const pickProduct = (next: string) => {
    const p = products.find((x) => x.slug === next);
    setSlug(next);
    setSize(null);
    setColorId(next === line.slug ? line.color?.id : p ? colorsOf(p)[0]?.id : undefined);
  };

  // The pair going out, priced like doExchange will price it.
  const color = colors.find((c) => c.id === colorId) ?? (same ? line.color : undefined);
  const out: SaleItem | undefined =
    product && size !== null
      ? same
        ? { ...line, size, color, qty: pairs }
        : saleLineFor(product, size, pairs, color)
      : undefined;
  const diff = out ? (out.unitPrice - line.unitPrice) * pairs : 0;

  const submit = () => {
    if (isReturn) return onConfirm(pairs);
    if (size === null) return void toast.error(a.sale.chooseSize);
    onConfirm(pairs, size, colorId, slug);
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={isReturn ? a.sale.returnTitle : a.sale.exchangeTitle}
      submitLabel={isReturn ? a.sale.returnItem : a.sale.exchangeItem}
      onSubmit={submit}
    >
      {/* First the pairs coming back, then (for an exchange) the ones going out. */}
      <ExchangePair
        exchange={!isReturn}
        from={{ ...line, qty: pairs, price: line.unitPrice }}
        to={out ? { ...out, price: out.unitPrice } : undefined}
        diff={diff}
      />

      <p className="text-xs text-muted-foreground">{isReturn ? a.sale.returnHint : a.sale.exchangeHint}</p>

      {line.qty > 1 && (
        <ChoicePills
          label={a.sale.pairsCount}
          value={String(pairs)}
          onChange={(v) => setPairs(Number(v))}
          options={Array.from({ length: line.qty }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
        />
      )}

      {!isReturn && (
        <Field label={a.returns.newProduct}>
          <ComboboxField
            value={slug}
            onValueChange={(v) => v && pickProduct(v)}
            options={productOptions}
            placeholder={a.returns.searchProduct}
            emptyText={a.returns.noProductMatch}
            aria-label={a.returns.newProduct}
          />
        </Field>
      )}

      {!isReturn && product && (
        <>
          {colors.length > 0 && (
            <Field label={a.sale.newColor}>
              <div className="flex flex-wrap gap-1.5">
                {colors.map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    variant={c.id === colorId ? "default" : "outline"}
                    size="sm"
                    onClick={() => {
                      setColorId(c.id);
                      setSize(null);
                    }}
                  >
                    <ColorDot color={c} className="size-3" />
                    {colorName(c, locale)}
                  </Button>
                ))}
              </div>
            </Field>
          )}
          <Field label={a.sale.newSize}>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {product.sizes.map((s) => {
                const left = available(product, s, colorId);
                const disabled = sameVariant(s) || left < pairs;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSize(s)}
                    title={sameVariant(s) ? a.sale.sameVariant : undefined}
                    className={cn(
                      "flex flex-col items-center rounded-lg border px-1 py-1.5 text-xs transition-colors",
                      size === s
                        ? "border-primary bg-primary text-primary-foreground"
                        : "hover:bg-muted",
                      disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
                    )}
                  >
                    <span className="font-semibold tabular-nums">{fmtSize(s)}</span>
                    <span className={cn("text-[10px] tabular-nums", size === s ? "opacity-80" : "text-muted-foreground")}>
                      {Math.max(0, left)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>
        </>
      )}

      {isReturn && (
        <div className="flex items-center justify-between rounded-lg bg-muted/60 p-3 text-sm font-semibold">
          <span>{a.sale.refund}</span>
          <span className="tabular-nums">{price(line.unitPrice * pairs)}</span>
        </div>
      )}
    </FormDialog>
  );
}

/** What was returned or exchanged on this sale; unsaved entries are marked. */
function AdjustmentsCard({ saved, pending }: { saved: SaleAdjustment[]; pending: SaleAdjustment[] }) {
  const { a } = useAdminI18n();
  const all = [...saved.map((x) => ({ ...x, unsaved: false })), ...pending.map((x) => ({ ...x, unsaved: true }))];

  return (
    <Card>
      <CardHeader className="border-b pb-4">
        <CardTitle className="text-sm font-semibold">{a.sale.adjustments}</CardTitle>
      </CardHeader>
      <CardContent className={all.length ? "p-0" : undefined}>
        {all.length === 0 ? (
          <p className="text-xs text-muted-foreground">{a.sale.adjustmentsEmpty}</p>
        ) : (
          <AdjustmentList entries={all} />
        )}
      </CardContent>
    </Card>
  );
}

/** One row per return / exchange; shared with the receipt sheet. */
export function AdjustmentList({ entries }: { entries: (SaleAdjustment & { unsaved?: boolean })[] }) {
  const { a, locale, price } = useAdminI18n();

  return (
    <ul className="divide-y">
      {[...entries].reverse().map((adj) => (
        <li key={adj.id} className="flex items-start gap-3 p-3 text-xs">
          <div
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full",
              adj.type === "return" ? "bg-destructive/10 text-destructive" : "bg-sky-500/10 text-sky-700 dark:text-sky-400",
            )}
          >
            {adj.type === "return" ? <Undo2 className="size-3.5" /> : <ArrowLeftRight className="size-3.5" />}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold">{adj.type === "return" ? a.sale.returned : a.sale.exchanged}</span>
              {adj.unsaved && (
                <Badge variant="outline" className="h-4 border-amber-500/40 bg-amber-500/10 px-1 text-[9px] text-amber-700 dark:text-amber-400">
                  {a.sale.unsaved}
                </Badge>
              )}
            </div>
            <ExchangeLines from={adj.item} to={adj.newItem} />
            <div className="text-[10px] text-muted-foreground">
              {formatDate(adj.createdAt, locale)} · {adj.staffName}
            </div>
          </div>
          {adj.type === "return" && (
            <div className="whitespace-nowrap font-semibold tabular-nums text-destructive">− {price(adj.refund)}</div>
          )}
          {adj.type === "exchange" && adj.newItem && adj.newItem.unitPrice !== adj.item.unitPrice && (
            <PriceDiffRow
              diff={(adj.newItem.unitPrice - adj.item.unitPrice) * adj.item.qty}
              className="shrink-0 px-2 py-1 text-[11px]"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
