"use client";

import { Minus, Plus, Trash2, UserRound, X } from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ColorTag } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { ChoicePills, Field, FormDialog, NumberInput, TextArea } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { productImage } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useCustomers, useSales, useStock, type StockChange } from "@/lib/admin/stores";
import {
  saleCatalogSubtotal,
  saleSubtotal,
  type PaymentMethod,
  type Sale,
  type SaleItem,
} from "@/lib/admin/types";
import { toLatinDigits } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";

const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

/** One variant of a product: the unit stock is counted in. */
const variantKey = (item: Pick<SaleItem, "slug" | "size" | "color">) =>
  `${item.slug}|${item.size}|${item.color?.id ?? ""}`;

function qtyByVariant(items: SaleItem[]) {
  const map = new Map<string, number>();
  for (const item of items) map.set(variantKey(item), (map.get(variantKey(item)) ?? 0) + item.qty);
  return map;
}

type CustomerPick = { id?: string; name: string; phone?: string };

/**
 * Edits a recorded sale: customer, payment, quantities, unit prices, discount
 * and note. On a completed sale the stock follows the change — pairs taken out
 * of the sale go back on the shelf and extra pairs are taken from it.
 */
export function SaleEditDialog({
  sale,
  onClose,
  onSaved,
}: {
  sale: Sale;
  onClose: () => void;
  onSaved?: (sale: Sale) => void;
}) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const sales = useSales();
  const { items: customers } = useCustomers();
  const { products } = useSeller();
  const { qtyOf, applyStock } = useStock();

  const [customer, setCustomer] = useState<CustomerPick | null>(
    sale.customerName ? { id: sale.customerId, name: sale.customerName, phone: sale.customerPhone } : null,
  );
  const [payment, setPayment] = useState<PaymentMethod>(sale.paymentMethod);
  const [items, setItems] = useState<SaleItem[]>(sale.items);
  const [discount, setDiscount] = useState(sale.discount);
  const [note, setNote] = useState(sale.note);

  const tracksStock = sale.status === "completed";
  const currency = locale === "en" ? "IQD" : "د.ع";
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

  /** Most pairs a line can hold: what the sale already took plus what is still on the shelf. */
  const maxFor = (index: number) => {
    if (!tracksStock) return Infinity;
    const item = items[index];
    const product = productBySlug.get(item.slug);
    const key = variantKey(item);
    const others = items.reduce((sum, x, i) => sum + (i !== index && variantKey(x) === key ? x.qty : 0), 0);
    const onShelf = product ? qtyOf(product, item.size, item.color?.id) : 0;
    return Math.max(0, (before.get(key) ?? 0) + onShelf - others);
  };

  const setLine = (index: number, changes: Partial<SaleItem>) =>
    setItems((prev) => prev.map((x, i) => (i === index ? { ...x, ...changes } : x)));

  const changeQty = (index: number, next: number) => {
    const max = maxFor(index);
    if (next > max) {
      toast.warning(a.sale.maxStockWarning.replace("{count}", String(max)), { id: `edit-max-${index}` });
      next = max;
    }
    setLine(index, { qty: Math.max(1, next) });
  };

  const catalogSubtotal = saleCatalogSubtotal({ items });
  const subtotal = saleSubtotal({ items });
  const priceDiff = subtotal - catalogSubtotal;
  const total = Math.max(0, subtotal - discount);

  const submit = () => {
    if (items.length === 0) return void toast.error(a.sale.emptyCartError);
    const after = qtyByVariant(items);

    // Stock first: every variant whose pairs changed moves by the difference.
    const changes: StockChange[] = [];
    if (tracksStock) {
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        const delta = (before.get(key) ?? 0) - (after.get(key) ?? 0);
        if (delta === 0) continue;
        const item = (items.find((x) => variantKey(x) === key) ?? sale.items.find((x) => variantKey(x) === key))!;
        const product = productBySlug.get(item.slug);
        if (!product) {
          // A deleted product can give nothing back, and can't sell more.
          if (delta < 0) return void toast.error(`${a.sale.outOfStockError}: ${item.name}`);
          continue;
        }
        if (delta < 0 && qtyOf(product, item.size, item.color?.id) < -delta) {
          return void toast.error(`${a.sale.outOfStockError}: ${item.name} (EU ${fmtSize(item.size)})`);
        }
        changes.push({
          product,
          size: item.size,
          color: item.color?.id,
          delta,
          reason: delta > 0 ? "return" : "sale",
          note: `${a.sale.editSale} #S-${sale.number}`,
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
    };
    sales.update(sale.id, next);
    if (changes.length > 0) applyStock(changes);
    logActivity({ module: "sale", action: "update", target: `#S-${sale.number}`, targetId: sale.id });
    toast.success(a.sale.editSaved);
    onSaved?.(next);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`${a.sale.editSale} #S-${sale.number}`}
      onSubmit={submit}
      wide
    >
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

      <Field label={a.sale.items} hint={tracksStock ? a.sale.editStockHint : a.sale.editVoidedHint}>
        <ul className="divide-y rounded-lg border">
          {items.map((item, index) => {
            const modified = item.unitPrice !== item.catalogPrice;
            return (
              <li
                key={`${variantKey(item)}-${index}`}
                className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap"
              >
                <div className="relative size-12 shrink-0 overflow-hidden rounded-lg border bg-muted">
                  <Image
                    src={productImage({ slug: item.slug, image: item.image })}
                    alt=""
                    fill
                    sizes="48px"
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
                  </div>
                </div>

                {/* Quantity */}
                <div className="flex items-center rounded-lg border" aria-label={a.sale.qty} role="group">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => changeQty(index, item.qty - 1)}
                    disabled={item.qty <= 1}
                    aria-label="−1"
                  >
                    <Minus />
                  </Button>
                  <span className="w-8 text-center text-sm font-semibold tabular-nums">{item.qty}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => changeQty(index, item.qty + 1)}
                    aria-label="+1"
                  >
                    <Plus />
                  </Button>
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
                        setLine(index, { unitPrice: digits === "" ? 0 : parseInt(digits, 10) });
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
                      onClick={() => setLine(index, { unitPrice: item.catalogPrice })}
                      className="mt-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:underline"
                    >
                      {a.sale.catalogPrice}: {price(item.catalogPrice)}
                    </button>
                  )}
                </div>

                <div className="w-24 text-end text-sm font-bold tabular-nums whitespace-nowrap">
                  {price(item.unitPrice * item.qty)}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== index))}
                  disabled={items.length <= 1}
                  aria-label={a.sale.removeItem}
                  title={a.sale.removeItem}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberInput label={a.sale.discount} value={discount} onChange={setDiscount} suffix={currency} />
        <TextArea label={a.common.notes} value={note} onChange={setNote} />
      </div>

      <div className="space-y-1.5 rounded-lg bg-muted/60 p-3.5 text-xs">
        {priceDiff !== 0 && (
          <>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{a.sale.catalogSubtotal}</span>
              <span className="font-medium tabular-nums">{price(catalogSubtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
              <span>{a.sale.priceAdjustment}</span>
              <span className="font-semibold tabular-nums" dir="ltr">
                {priceDiff > 0 ? `+${price(priceDiff)}` : `−${price(Math.abs(priceDiff))}`}
              </span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between text-muted-foreground">
          <span>{a.sale.subtotal}</span>
          <span className="font-semibold text-foreground tabular-nums">{price(subtotal)}</span>
        </div>
        {discount > 0 && (
          <div className="flex items-center justify-between text-destructive">
            <span>{a.sale.discount}</span>
            <span className="font-semibold tabular-nums">− {price(discount)}</span>
          </div>
        )}
        <div className="flex items-center justify-between border-t pt-2 text-base font-extrabold">
          <span>{a.sale.total}</span>
          <span className="tabular-nums">{price(total)}</span>
        </div>
      </div>
    </FormDialog>
  );
}
