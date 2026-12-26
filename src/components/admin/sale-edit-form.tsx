"use client";

import {
  ArrowLeftRight,
  Ban,
  Banknote,
  Check,
  ChevronDown,
  Info,
  Landmark,
  RotateCcw,
  Undo2,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { ColorTag } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { ExchangeLines, ExchangePair, PriceDiffRow } from "@/components/admin/exchange-pair";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  FormDialog,
  QuantityStepper,
  PageHeader,
  StatusBadge,
  TextArea,
} from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { productImage } from "@/data/products";
import { useGoBack } from "@/lib/admin/use-go-back";
import { useDirty } from "@/lib/admin/use-dirty";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  logActivity,
  useCustomers,
  useReturns,
  useSales,
  useSession,
  useStock,
  type StockChange,
} from "@/lib/admin/stores";
import { saleStatusTone } from "@/lib/admin/tones";
import {
  BANK_PROVIDERS,
  BANK_PROVIDER_LABELS,
  newId,
  saleCatalogSubtotal,
  saleSubtotal,
  saleTotal,
  type BankProvider,
  type PaymentMethod,
  type ReturnReason,
  type Sale,
  type SaleAdjustment,
  type SaleItem,
} from "@/lib/admin/types";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const RETURN_REASONS: ReturnReason[] = ["size", "defect", "changed-mind", "wrong-item", "other"];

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

/** Puts every pair a sale sold back on the shelf (voiding or deleting it). */
export function useRestockSale() {
  const { products } = useSeller();
  const { applyStock } = useStock();
  return (sale: Sale, note: string) =>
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
                note,
              },
            ]
          : [];
      }),
    );
}

/** Voids a completed sale and puts every pair it sold back on the shelf. */
export function useVoidSale() {
  const { a } = useAdminI18n();
  const sales = useSales();
  const restock = useRestockSale();

  return (sale: Sale) => {
    if (sale.status === "voided") return;
    sales.update(sale.id, { status: "voided" });
    logActivity({ module: "sale", action: "void", target: `#S-${sale.number}`, targetId: sale.id });
    restock(sale, `Void #S-${sale.number}`);
    toast.success(a.sale.voidedDone);
  };
}

type CustomerPick = { id?: string; name: string; phone?: string };

/**
 * Edits a recorded sale on its own page. Quantities and unit prices are fixed:
 * taking an item off the sale opens a return popup (quantity + reason) so its
 * pairs go back on the shelf, and the whole sale can be voided. Customer,
 * payment, discount and note stay editable.
 */
export function SaleEditForm({ sale }: { sale: Sale }) {
  const router = useRouter();
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const historyHref = useSaleHistoryHref();
  const goBack = useGoBack(historyHref);
  const { me } = useSession();
  const sales = useSales();
  const returns = useReturns();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { applyStock } = useStock();
  const voidSale = useVoidSale();

  const [customer, setCustomer] = useState<CustomerPick | null>(
    sale.customerName ? { id: sale.customerId, name: sale.customerName, phone: sale.customerPhone } : null,
  );
  const [payment, setPayment] = useState<PaymentMethod>(sale.paymentMethod);
  const [bankProvider, setBankProvider] = useState<BankProvider>(sale.bankProvider ?? "fib");
  const [bankPopoverOpen, setBankPopoverOpen] = useState(false);
  const bankCardRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<SaleItem[]>(sale.items);
  const [discount, setDiscount] = useState(sale.discount);
  const [note, setNote] = useState(sale.note);
  /** Returns made on this page, not saved yet. */
  const [pending, setPending] = useState<SaleAdjustment[]>([]);
  const [returningIndex, setReturningIndex] = useState<number | null>(null);
  const [confirmVoid, setConfirmVoid] = useState(false);

  // Save stays off until something is changed.
  const { dirty } = useDirty({ customer, payment, bankProvider, items, discount, note, pending });

  const isCompleted = sale.status === "completed";
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const before = useMemo(() => qtyByVariant(sale.items), [sale.items]);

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

  /** Takes `pairs` off line `index`: the whole line, or part of it. */
  const takeOff = (list: SaleItem[], index: number, pairs: number) => {
    const line = list[index];
    return line.qty <= pairs
      ? list.filter((_, i) => i !== index)
      : list.map((x, i) => (i === index ? { ...x, qty: x.qty - pairs } : x));
  };

  const doReturn = (index: number, pairs: number, reason: ReturnReason) => {
    const line = items[index];
    if (!line) return;
    const returnedItem: SaleItem = { ...line, qty: pairs };
    setItems(takeOff(items, index, pairs));
    setPending((prev) => [
      ...prev,
      {
        id: newId("sadj"),
        type: "return",
        createdAt: new Date().toISOString(),
        staffName: me?.name ?? "Admin",
        item: returnedItem,
        refund: returnedItem.unitPrice * pairs,
        reason,
      },
    ]);
    toast.success(a.sale.returnedPending);
  };

  const resetChanges = () => {
    setItems(sale.items);
    setPending([]);
  };

  const catalogSubtotal = saleCatalogSubtotal({ items });
  const subtotal = saleSubtotal({ items });
  const priceDiff = subtotal - catalogSubtotal;
  const total = items.length === 0 ? 0 : Math.max(0, subtotal - discount);
  const originalTotal = saleTotal(sale);
  const balance = originalTotal - total; // > 0: refund the customer; < 0: collect

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const after = qtyByVariant(items);
    const allReturned = items.length === 0;

    // Every variant whose pairs decreased puts those returned pairs back on the shelf.
    const changes: StockChange[] = [];
    if (isCompleted) {
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        const delta = (before.get(key) ?? 0) - (after.get(key) ?? 0);
        if (delta <= 0) continue;
        const item = (items.find((x) => variantKey(x) === key) ?? sale.items.find((x) => variantKey(x) === key))!;
        const product = productBySlug.get(item.slug);
        if (!product) continue; // A deleted product has no shelf to go back to.
        const matchingReasons = [
          ...new Set(
            pending
              .filter((adj) => variantKey(adj.item) === key && adj.reason)
              .map((adj) => a.returns.reasons[adj.reason!]),
          ),
        ];
        const reasonSuffix = matchingReasons.length > 0 ? ` · ${matchingReasons.join(", ")}` : "";
        changes.push({
          product,
          size: item.size,
          color: item.color?.id,
          delta,
          reason: "return",
          note: `${a.sale.returnItem} #S-${sale.number}${reasonSuffix}`,
        });
      }
    }

    const next: Sale = {
      ...sale,
      status: allReturned ? "voided" : sale.status,
      customerId: customer?.id,
      customerName: customer?.name ?? "",
      customerPhone: customer?.phone,
      paymentMethod: payment,
      bankProvider: payment === "bank" ? bankProvider : undefined,
      items: allReturned ? sale.items : items,
      discount,
      note: note.trim(),
      adjustments: [...(sale.adjustments ?? []), ...pending],
    };
    sales.update(sale.id, next);
    if (changes.length > 0) applyStock(changes);
    logActivity({
      module: "sale",
      action: allReturned && isCompleted ? "void" : "update",
      target: `#S-${sale.number}`,
      targetId: sale.id,
    });
    // Each return also goes on the Returns page, under the same id as its adjustment.
    for (const adj of pending) {
      if (adj.type !== "return") continue;
      returns.create({
        id: adj.id,
        orderId: "",
        saleId: sale.id,
        type: "return",
        slug: adj.item.slug,
        size: adj.item.size,
        color: adj.item.color,
        qty: adj.item.qty,
        reason: adj.reason ?? "other",
        status: "completed",
        refund: adj.refund,
        note: "",
        createdAt: adj.createdAt,
      });
    }
    for (const adj of pending) {
      const label = adj.type === "return" ? a.sale.returned : a.sale.exchanged;
      const reasonText = adj.reason ? ` (${a.returns.reasons[adj.reason]})` : "";
      logActivity({
        module: "sale",
        action: "update",
        target: `#S-${sale.number} · ${label}: ${adj.item.name} ×${adj.item.qty}${reasonText}`,
        targetId: sale.id,
      });
    }
    toast.success(a.sale.editSaved);
    router.push(historyHref);
  };

  const returningLine = returningIndex !== null ? items[returningIndex] : undefined;

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <BackLink fallback={historyHref}>{a.sale.backToHistory}</BackLink>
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
                  >
                    <Ban data-icon="inline-start" />
                    {a.sale.voidAll}
                  </Button>
                )}
                <Button type="button" variant="outline" nativeButton={false} render={<Link href={historyHref} onClick={goBack} />}>
                  {a.common.cancel}
                </Button>
                <Button type="submit" disabled={!dirty}>{a.common.save}</Button>
              </>
            }
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Items: fixed quantities & prices; return any line with quantity and reason. */}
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
                {items.length === 0 ? (
                  <p className="p-4 text-xs text-muted-foreground">{a.sale.allItemsReturned}</p>
                ) : (
                  <ul className="divide-y">
                    {items.map((item, index) => {
                      const modified = item.unitPrice !== item.catalogPrice;
                      const product = productBySlug.get(item.slug);
                      return (
                        <li
                          key={`${variantKey(item)}-${index}`}
                          className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap"
                        >
                          <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-card">
                            <Image
                              src={productImage({ slug: item.slug, image: item.image })}
                              alt=""
                              fill
                              sizes="56px"
                              className="object-cover"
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
                              <Badge
                                variant="outline"
                                className="h-5 px-1.5 tabular-nums text-muted-foreground"
                              >
                                {a.sale.qty} {item.qty}
                              </Badge>
                            </div>
                            {!product && (
                              <div className="text-[10px] text-muted-foreground">{a.sale.productGone}</div>
                            )}
                          </div>

                          <div className="whitespace-nowrap text-end tabular-nums">
                            <div className="text-sm font-bold">{price(item.unitPrice * item.qty)}</div>
                            {item.qty > 1 ? (
                              <div className="text-[11px] text-muted-foreground">
                                {item.qty} × {price(item.unitPrice)}
                              </div>
                            ) : modified ? (
                              <div className="text-[10px] text-muted-foreground line-through">
                                {price(item.catalogPrice * item.qty)}
                              </div>
                            ) : null}
                          </div>

                          {isCompleted && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setReturningIndex(index)}
                            >
                              <Undo2 data-icon="inline-start" />
                              {a.sale.returnItem}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <AdjustmentsCard saved={sale.adjustments ?? []} pending={pending} />
          </div>

          <div className="space-y-6">
            <Card>
              <CardContent className="space-y-5">
                <Field label={a.sale.customerOptional}>
                  {customer ? (
                    <div className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2">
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

                <Field label={a.sale.paymentMethod}>
                  <RadioGroup
                    value={payment}
                    onValueChange={(v) => {
                      const next = v === "bank" ? "bank" : "cash";
                      setPayment(next);
                      setBankPopoverOpen(next === "bank");
                    }}
                    className="grid grid-cols-2 gap-2"
                  >
                    <div
                      onClick={() => {
                        setPayment("cash");
                        setBankPopoverOpen(false);
                      }}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors",
                        payment === "cash"
                          ? "border-primary bg-primary/5 text-foreground"
                          : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <RadioGroupItem
                        value="cash"
                        aria-label={a.sale.payments.cash}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Banknote className="size-4 shrink-0" />
                      <span className="truncate">{a.sale.payments.cash}</span>
                    </div>

                    <div
                      ref={bankCardRef}
                      onClick={() => {
                        if (payment !== "bank") {
                          setPayment("bank");
                          setBankPopoverOpen(true);
                        } else {
                          setBankPopoverOpen((prev) => !prev);
                        }
                      }}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors",
                        payment === "bank"
                          ? "border-primary bg-primary/5 text-foreground"
                          : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <RadioGroupItem
                        value="bank"
                        aria-label={a.sale.payments.bank}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (payment === "bank") {
                            setBankPopoverOpen((prev) => !prev);
                          }
                        }}
                      />
                      <Landmark className="size-4 shrink-0" />
                      <span className="truncate">{a.sale.payments.bank}</span>
                      {payment === "bank" && (
                        <Badge variant="secondary" className="ms-auto h-5 px-1.5 text-[10px] font-bold">
                          {BANK_PROVIDER_LABELS[bankProvider]}
                        </Badge>
                      )}
                      <ChevronDown
                        className={cn("size-3.5 shrink-0 opacity-60", payment !== "bank" && "ms-auto")}
                      />
                    </div>
                  </RadioGroup>

                  <Popover
                    open={bankPopoverOpen}
                    onOpenChange={(open, details) => {
                      if (
                        !open &&
                        details.reason === "outside-press" &&
                        details.event.target instanceof Node &&
                        bankCardRef.current?.contains(details.event.target)
                      ) {
                        return;
                      }
                      setBankPopoverOpen(open);
                    }}
                  >
                    <PopoverContent
                      anchor={bankCardRef}
                      align="end"
                      sideOffset={6}
                      className="w-60 gap-2 p-2.5"
                    >
                      <PopoverHeader className="px-1">
                        <PopoverTitle className="text-xs font-semibold text-muted-foreground">
                          {a.sale.selectBank}
                        </PopoverTitle>
                      </PopoverHeader>
                      <div className="grid grid-cols-2 gap-1.5">
                        {BANK_PROVIDERS.map((provider) => {
                          const selected = bankProvider === provider;
                          return (
                            <button
                              key={provider}
                              type="button"
                              onClick={() => {
                                setPayment("bank");
                                setBankProvider(provider);
                                setBankPopoverOpen(false);
                              }}
                              className={cn(
                                "flex cursor-pointer items-center justify-between gap-1.5 rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "bg-card text-foreground hover:bg-muted",
                              )}
                            >
                              <span>{BANK_PROVIDER_LABELS[provider]}</span>
                              {selected && <Check className="size-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                </Field>

                <MoneyInput label={a.sale.discount} value={discount} onChange={setDiscount} />
                <TextArea label={a.common.notes} value={note} onChange={setNote} />
              </CardContent>
            </Card>

            <div className="space-y-1.5 rounded-lg border bg-card p-3.5 text-xs">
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
              {discount > 0 && items.length > 0 && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{a.sale.discount}</span>
                  <span className="font-semibold tabular-nums text-foreground">− {price(discount)}</span>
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
                      "flex items-center justify-between rounded-md border bg-card px-2 py-1.5 font-semibold",
                      balance > 0
                        ? "text-foreground"
                        : "border-emerald-500/30 text-emerald-700 dark:text-emerald-400",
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
      {returningIndex !== null && returningLine && (
        <ReturnDialog
          key={`return-${returningIndex}`}
          line={returningLine}
          onClose={() => setReturningIndex(null)}
          onConfirm={(pairs, reason) => {
            doReturn(returningIndex, pairs, reason);
            setReturningIndex(null);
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

/** Return part or all of a line with a chosen quantity and reason. */
function ReturnDialog({
  line,
  onClose,
  onConfirm,
}: {
  line: SaleItem;
  onClose: () => void;
  onConfirm: (pairs: number, reason: ReturnReason) => void;
}) {
  const { a, price } = useAdminI18n();
  // Starts at every pair on the line; − / + adjust within 1..line.qty.
  const [pairs, setPairs] = useState(line.qty);
  const [reason, setReason] = useState<ReturnReason>("size");

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={a.sale.returnTitle}
      submitLabel={a.sale.returnItem}
      onSubmit={() => onConfirm(pairs, reason)}
    >
      <ExchangePair
        exchange={false}
        from={{ ...line, qty: pairs, price: line.unitPrice }}
      />

      <p className="text-xs text-muted-foreground">{a.sale.returnHint}</p>

      <QuantityStepper
        label={a.stock.qty}
        value={pairs}
        onChange={setPairs}
        min={1}
        max={line.qty}
      />

      <ChoicePills
        label={a.returns.reason}
        value={reason}
        onChange={setReason}
        options={RETURN_REASONS.map((r) => ({
          value: r,
          label: a.returns.reasons[r],
        }))}
      />

      <div className="flex items-center justify-between rounded-lg border bg-card p-3 text-sm font-semibold">
        <span>{a.sale.refund}</span>
        <span className="tabular-nums">{price(line.unitPrice * pairs)}</span>
      </div>
    </FormDialog>
  );
}

/** What was returned (or previously exchanged) on this sale; unsaved entries are marked. */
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
              adj.type === "return" ? "border bg-card text-foreground" : "border border-sky-500/30 bg-card text-sky-700 dark:text-sky-400",
            )}
          >
            {adj.type === "return" ? <Undo2 className="size-3.5" /> : <ArrowLeftRight className="size-3.5" />}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold">{adj.type === "return" ? a.sale.returned : a.sale.exchanged}</span>
              {adj.reason && (
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-medium">
                  {a.returns.reasons[adj.reason]}
                </Badge>
              )}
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
            <div className="whitespace-nowrap font-semibold tabular-nums text-foreground">− {price(adj.refund)}</div>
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
