"use client";

import {
  BadgePercent,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  Landmark,
  Minus,
  Plus,
  RotateCcw,
  ShoppingCart,
  Tag,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BackButton } from "@/components/admin/back-link";
import { ColorDot } from "@/components/admin/color-picker";
import { ComboboxField, type ComboOption } from "@/components/admin/combobox";
import { CouponCodeInput } from "@/components/admin/discount-parts";
import { QuickCustomerDialog } from "@/components/admin/quick-create";
import { SaleReceiptSheet } from "@/components/admin/sale-history";
import { ConfirmDialog, Field, LabelAddButton, LoadingRows, NoAccess, PageHeader } from "@/components/admin/ui";
import { MoneyControl, MoneyInput } from "@/components/admin/money-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupText } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { productImage, type ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { usePosCart, type CartLine } from "@/lib/admin/pos-cart";
import { logActivity, useCustomers, useSales, useSession, useStock } from "@/lib/admin/stores";
import {
  BANK_PROVIDERS,
  BANK_PROVIDER_LABELS,
  newId,
  saleCatalogSubtotal,
  salePairs,
  saleSubtotal,
  type BankProvider,
  type Customer,
  type Sale,
  type SaleItem,
} from "@/lib/admin/types";
import { colorName, colorsOf, hasColors } from "@/lib/colors";
import { toLatinDigits } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const onlyDigits = (input: string) => toLatinDigits(input).replace(/\D/g, "");

export default function SaleCartPage() {
  const router = useRouter();
  const { a, href, locale, price, currency, size: fmtSize } = useAdminI18n();
  const { can, me } = useSession();
  const { products, hydrated: productsHydrated } = useSeller();
  const { items: customers } = useCustomers();
  const sales = useSales();
  const { qtyOf, applyStock, hydrated: stockHydrated } = useStock();
  const cart = usePosCart();

  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerQuery, setCustomerQuery] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank">("cash");
  const [bankProvider, setBankProvider] = useState<BankProvider | null>(null);
  const [bankPopoverOpen, setBankPopoverOpen] = useState(false);
  const bankCardRef = useRef<HTMLDivElement>(null);
  const [discount, setDiscount] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<Sale | null>(null);

  // Coupon discounts price the cart only while their code is typed in.
  const [coupon, setCoupon] = useState("");
  const { setCoupon: priceCartWith } = cart;
  const cartReady = cart.hydrated;
  useEffect(() => {
    if (!cartReady) return;
    priceCartWith(coupon);
  }, [cartReady, coupon, priceCartWith]);
  // Leaving the cart page drops the code, so lines go back to their usual price.
  useEffect(() => () => priceCartWith(null), [priceCartWith]);

  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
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

  if (!can("sale", "create")) return <NoAccess />;
  if (!cart.hydrated || !productsHydrated || !stockHydrated || !sales.hydrated) return <LoadingRows />;

  const lines = cart.lines;
  const saleHref = href("/admin/sale/");
  const selectedCustomer = customerId ? customers.find((c) => c.id === customerId) : undefined;

  /**
   * Pairs a variant can take. A product stocked in colors counts each color on
   * its own; any other product shares the size's pairs between every color in
   * the cart, so lines other than `skip` take their share first.
   */
  const availableFor = (slug: string, size: number, colorId: string | undefined, skip: string[]) => {
    const p = productBySlug.get(slug);
    if (!p) return 0;
    if (hasColors(p)) return qtyOf(p, size, colorId);
    const taken = lines.reduce(
      (sum, l) => sum + (l.slug === slug && l.size === size && !skip.includes(l.key) ? l.qty : 0),
      0,
    );
    return Math.max(0, qtyOf(p, size) - taken);
  };
  const stockOf = (line: CartLine) => availableFor(line.slug, line.size, line.color?.id, [line.key]);
  /** "EU 42" or "EU 42 · Black", for messages about a line. */
  const variantText = (size: number, color?: ProductColor) =>
    `EU ${fmtSize(size)}${color ? ` · ${colorName(color, locale)}` : ""}`;

  const changeQty = (line: CartLine, next: number) => {
    const max = stockOf(line);
    if (next > max) {
      toast.warning(a.sale.maxStockWarning.replace("{count}", String(max)), {
        id: `max-${line.key}`,
        description: `${line.name} · ${variantText(line.size, line.color)}`,
      });
      next = max;
    }
    if (next === line.qty) return;
    cart.setQty(line.key, Math.max(1, next));
  };

  /** Moves a line to another size and/or color of the same product. */
  const changeVariant = (line: CartLine, size: number, color: ProductColor | undefined) => {
    const target = lines.find(
      (l) => l.key !== line.key && l.slug === line.slug && l.size === size && l.color?.id === color?.id,
    );
    const max = availableFor(line.slug, size, color?.id, [line.key, ...(target ? [target.key] : [])]);
    if (max <= 0) return void toast.error(a.sale.outOfStockError);
    cart.setVariant(line.key, size, color, max);
  };

  const catalogSubtotal = saleCatalogSubtotal({ items: lines });
  const subtotal = saleSubtotal({ items: lines });
  const priceDiff = subtotal - catalogSubtotal;
  const total = Math.max(0, subtotal - discount);
  const pairs = salePairs({ items: lines });

  const completeSale = () => {
    if (lines.length === 0) return void toast.error(a.sale.emptyCartError);
    // An emptied price field reads as 0: never sell a pair for nothing by accident.
    const unpriced = lines.find((l) => l.unitPrice <= 0);
    if (unpriced) return void toast.error(`${a.sale.zeroPriceError} ${unpriced.name} (EU ${fmtSize(unpriced.size)})`);
    if (discount > subtotal) return void toast.error(a.sale.discountTooHigh);
    if (paymentMethod === "bank" && !bankProvider) {
      setBankPopoverOpen(true);
      return void toast.error(a.sale.needBank);
    }
    for (const line of lines) {
      const product = productBySlug.get(line.slug);
      if (!product || line.qty > stockOf(line)) {
        return void toast.error(`${a.sale.outOfStockError}: ${line.name} (${variantText(line.size, line.color)})`);
      }
      const productColors = colorsOf(product);
      if ((line.color && !productColors.some((color) => color.id === line.color?.id)) ||
        (!line.color && productColors.length > 0)) {
        return void toast.error(`${a.colors.needColor}: ${line.name} (EU ${fmtSize(line.size)})`);
      }
    }

    const number = Math.max(1000, ...sales.items.map((s) => s.number)) + 1;
    const items: SaleItem[] = lines.map((l) => ({
      slug: l.slug,
      code: l.code,
      name: l.name,
      image: l.image,
      size: l.size,
      ...(l.color ? { color: l.color } : {}),
      qty: l.qty,
      catalogPrice: l.catalogPrice,
      unitPrice: l.unitPrice,
      ...(l.discountId
        ? { discountId: l.discountId, discountName: l.discountName, listPrice: l.listPrice }
        : {}),
    }));
    const sale: Sale = {
      id: newId("sale"),
      number,
      staffId: me?.id ?? "stf-001",
      staffName: me?.name ?? "Admin",
      customerId: selectedCustomer?.id,
      customerName: selectedCustomer?.name ?? "",
      customerPhone: selectedCustomer?.phone,
      paymentMethod,
      ...(paymentMethod === "bank" && bankProvider ? { bankProvider } : {}),
      items,
      discount,
      status: "completed",
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };

    sales.create(sale);
    logActivity({ module: "sale", action: "create", target: `#S-${number}`, targetId: sale.id });
    applyStock(
      items.flatMap((item) => {
        const product = productBySlug.get(item.slug);
        return product
          ? [
              {
                product,
                size: item.size,
                color: item.color?.id,
                delta: -item.qty,
                reason: "sale" as const,
                note: `#S-${number}`,
              },
            ]
          : [];
      }),
    );

    cart.clear();
    setCoupon("");
    setBankPopoverOpen(false);
    setReceipt(sale);
    toast.success(`${a.sale.saleCompleted} (#S-${number})`);
  };

  const backButton = <BackButton fallback={saleHref}>{a.sale.backToProducts}</BackButton>;

  return (
    <>
      <PageHeader title={a.sale.cartTitle} actions={backButton} />

      {lines.length === 0 ? (
        <Empty className="border bg-card py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShoppingCart />
            </EmptyMedia>
            <EmptyTitle>{a.sale.cartEmpty}</EmptyTitle>
            <EmptyDescription>{a.sale.cartEmptyHint}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{backButton}</EmptyContent>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Lines, as a grid of cards */}
          <div className="space-y-3 lg:col-span-7 xl:col-span-8">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="size-4 text-primary" />
                <span className="text-sm font-semibold">{a.sale.items}</span>
                <Badge variant="secondary" className="tabular-nums">
                  {pairs} {pairs === 1 ? a.common.pair : a.common.pairs}
                </Badge>
              </div>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={() => setConfirmClear(true)}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
              >
                {a.sale.clearCart}
              </Button>
            </div>

            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {lines.map((line) => {
                const product = productBySlug.get(line.slug);
                const max = stockOf(line);
                const isCustom = line.unitPrice !== line.catalogPrice;
                const unitDiff = line.unitPrice - line.catalogPrice;
                const tracked = product ? hasColors(product) : false;
                const sizeOptions = (product?.sizes ?? [line.size]).map((s) => {
                  const avail = product ? qtyOf(product, s, tracked ? line.color?.id : undefined) : 0;
                  return { value: s, label: `EU ${fmtSize(s)} (${avail})`, disabled: avail <= 0 && s !== line.size };
                });
                // Every pair needs one of the product's own colors, each with its own pairs.
                const colors = product ? colorsOf(product) : line.color ? [line.color] : [];
                const colorOptions = colors.map((c) => {
                  const avail = qtyOf(product!, line.size, c.id);
                  return {
                    value: c.id,
                    label: `${colorName(c, locale)} (${avail})`,
                    color: c,
                    disabled: avail <= 0 && c.id !== line.color?.id,
                  };
                });

                return (
                  <li key={line.key} className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
                    {/* Product + remove */}
                    <div className="flex items-start gap-3">
                      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-card">
                        <Image
                          src={productImage({ slug: line.slug, image: line.image })}
                          alt=""
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">{line.name}</div>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-mono" dir="ltr">
                            {line.code}
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {max} {a.sale.stockLeft}
                          </span>
                        </div>
                        {line.discountName && (
                          <Badge
                            variant="outline"
                            className="mt-1 h-4 border-foreground/25 bg-card px-1.5 text-[9px] text-foreground"
                          >
                            <BadgePercent className="size-2.5" />
                            {line.discountName}
                          </Badge>
                        )}
                      </div>
                      <div className="text-end">
                        <div className="text-sm font-extrabold tabular-nums whitespace-nowrap">
                          {price(line.unitPrice * line.qty)}
                        </div>
                        {line.qty > 1 && (
                          <div className="text-[10px] text-muted-foreground tabular-nums whitespace-nowrap">
                            {line.qty} × {price(line.unitPrice)}
                          </div>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => cart.remove(line.key)}
                        aria-label={a.common.delete}
                        className="-me-1 text-destructive hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/20"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>

                    {/* Color · size · quantity · custom price */}
                    <div className="grid grid-cols-2 items-end gap-2">
                      {colors.length > 0 && (
                        <label className="col-span-2 space-y-1">
                          <span className="text-[11px] text-muted-foreground">{a.colors.color}</span>
                          <Select
                            items={colorOptions.map((o) => ({ value: o.value, label: o.label }))}
                            value={line.color?.id ?? null}
                            onValueChange={(v) => {
                              const next = colors.find((c) => c.id === v);
                              if (next) changeVariant(line, line.size, next);
                            }}
                          >
                            <SelectTrigger
                              size="sm"
                              aria-label={a.colors.color}
                              aria-invalid={!line.color || undefined}
                              className="h-9 w-full bg-background text-xs"
                            >
                              {line.color && <ColorDot color={line.color} />}
                              <SelectValue placeholder={a.colors.pickColor} className="flex-1" />
                            </SelectTrigger>
                            <SelectContent>
                              {colorOptions.map((o) => (
                                <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                                  <ColorDot color={o.color} />
                                  {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </label>
                      )}
                      <label className="space-y-1">
                        <span className="text-[11px] text-muted-foreground">{a.sale.size}</span>
                        <Select
                          items={sizeOptions.map((o) => ({ value: o.value, label: o.label }))}
                          value={line.size}
                          onValueChange={(v) => v != null && changeVariant(line, Number(v), line.color)}
                        >
                          <SelectTrigger size="sm" aria-label={a.sale.size} className="h-9 w-full bg-background text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {sizeOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>

                      <div className="space-y-1">
                        <span className="text-[11px] text-muted-foreground">{a.sale.qty}</span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            disabled={line.qty <= 1}
                            onClick={() => changeQty(line, line.qty - 1)}
                            aria-label="−"
                            className="size-9 bg-background"
                          >
                            <Minus className="size-3.5" />
                          </Button>
                          <Input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            aria-label={a.sale.qty}
                            value={String(line.qty)}
                            onChange={(e) => {
                              const d = onlyDigits(e.target.value);
                              changeQty(line, d ? parseInt(d, 10) : 1);
                            }}
                            className="h-9 w-12 bg-background px-1 text-center text-sm font-bold tabular-nums"
                          />
                          {/* Stays clickable at the limit so the cashier is told why it won't go higher. */}
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            onClick={() => changeQty(line, line.qty + 1)}
                            aria-label="+"
                            className={cn("size-9 bg-background", line.qty >= max && "opacity-50")}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="col-span-2 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="flex items-center gap-1.5 text-muted-foreground">
                            {a.sale.customPrice}
                            {isCustom && (
                              <Badge
                                variant="outline"
                                className="h-4 border-amber-500/40 bg-amber-500/10 px-1 text-[9px] text-amber-700 dark:text-amber-400"
                              >
                                <Tag className="size-2.5" />
                                <span dir="ltr">
                                  {unitDiff > 0 ? `+${price(unitDiff)}` : `−${price(Math.abs(unitDiff))}`}
                                </span>
                              </Badge>
                            )}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            {line.listPrice != null && line.listPrice > line.catalogPrice && (
                              <span className="me-1 line-through">{price(line.listPrice)}</span>
                            )}
                            {a.sale.catalogPrice}: {price(line.catalogPrice)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <InputGroup className="h-9 flex-1 bg-background">
                            <MoneyControl
                              aria-label={a.sale.unitPrice}
                              value={line.unitPrice}
                              onChange={(value) => cart.setPrice(line.key, value)}
                              className={cn(
                                "text-start text-sm font-semibold tabular-nums",
                                isCustom && "text-amber-700 dark:text-amber-400",
                              )}
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText className="text-[10px]">{currency}</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                          {isCustom && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              title={a.sale.resetPrice}
                              aria-label={a.sale.resetPrice}
                              onClick={() => cart.setPrice(line.key, line.catalogPrice)}
                              className="size-9 shrink-0 bg-background"
                            >
                              <RotateCcw className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Checkout: customer (optional), payment, totals */}
          <Card className="gap-0 border py-0 lg:sticky lg:top-18 lg:col-span-5 xl:col-span-4">
            <CardContent className="space-y-4 p-4">
              <Field
                label={a.sale.customerOptional}
                action={
                  can("customers", "create") && (
                    <LabelAddButton label={a.customers.add} onClick={() => setCustomerQuery("")} />
                  )
                }
              >
                {selectedCustomer ? (
                  <div className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2">
                    <UserRound className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate text-sm font-semibold">{selectedCustomer.name}</div>
                      <div className="truncate text-[11px] text-muted-foreground" dir="ltr">
                        {selectedCustomer.phone}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => setCustomerId(null)}
                      aria-label={a.sale.removeCustomer}
                      title={a.sale.removeCustomer}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <ComboboxField
                    value={null}
                    onValueChange={(v) => v && setCustomerId(v)}
                    options={customerOptions}
                    placeholder={`${a.sale.walkIn} — ${a.orders.searchCustomer}`}
                    emptyText={a.orders.noCustomerMatch}
                    onCreate={can("customers", "create") ? setCustomerQuery : undefined}
                    createLabel={a.customers.add}
                    aria-label={a.sale.customer}
                  />
                )}
              </Field>

              <Field label={a.sale.paymentMethod}>
                <RadioGroup
                  value={paymentMethod}
                  onValueChange={(v) => {
                    const next = v === "bank" ? "bank" : "cash";
                    setPaymentMethod(next);
                    setBankPopoverOpen(next === "bank");
                  }}
                  className="grid grid-cols-2 gap-2"
                >
                  <div
                    onClick={() => {
                      setPaymentMethod("cash");
                      setBankPopoverOpen(false);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors",
                      paymentMethod === "cash"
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
                      if (paymentMethod !== "bank") {
                        setPaymentMethod("bank");
                        setBankPopoverOpen(true);
                      } else {
                        setBankPopoverOpen((prev) => !prev);
                      }
                    }}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors",
                      paymentMethod === "bank"
                        ? "border-primary bg-primary/5 text-foreground"
                        : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <RadioGroupItem
                      value="bank"
                      aria-label={a.sale.payments.bank}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (paymentMethod === "bank") {
                          setBankPopoverOpen((prev) => !prev);
                        }
                      }}
                    />
                    <Landmark className="size-4 shrink-0" />
                    <span className="truncate">{a.sale.payments.bank}</span>
                    {paymentMethod === "bank" && bankProvider && (
                      <Badge variant="secondary" className="ms-auto h-5 px-1.5 text-[10px] font-bold">
                        {BANK_PROVIDER_LABELS[bankProvider]}
                      </Badge>
                    )}
                    <ChevronDown
                      className={cn(
                        "size-3.5 shrink-0 opacity-60",
                        !(paymentMethod === "bank" && bankProvider) && "ms-auto",
                      )}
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
                              setPaymentMethod("bank");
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

              <CouponCodeInput channel="pos" value={coupon} onChange={setCoupon} />

              <MoneyInput
                label={a.sale.discount}
                value={discount}
                onChange={(v) => setDiscount(Math.max(0, Math.min(v, subtotal)))}
              />

              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={`${a.common.notes} (${a.common.optional})`}
                className="h-9 text-sm"
              />

              <div className="space-y-1.5 rounded-lg border bg-card p-3.5 text-xs">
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
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{a.sale.discount}</span>
                    <span className="font-semibold tabular-nums text-foreground">− {price(discount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t pt-2 text-base font-extrabold">
                  <span>{a.sale.total}</span>
                  <span className="tabular-nums">{price(total)}</span>
                </div>
              </div>

              <Button type="button" size="lg" onClick={completeSale} className="h-11 w-full text-sm font-bold">
                <CheckCircle2 data-icon="inline-start" />
                {a.sale.completeSale} · {price(total)}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {customerQuery !== null && (
        <QuickCustomerDialog
          initialQuery={customerQuery}
          onClose={() => setCustomerQuery(null)}
          onCreated={(customer: Customer) => setCustomerId(customer.id)}
        />
      )}

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title={a.sale.clearCartConfirm}
        confirmLabel={a.sale.clearCart}
        onConfirm={cart.clear}
      />

      <SaleReceiptSheet
        sale={receipt}
        open={receipt !== null}
        onOpenChange={(open) => {
          if (open) return;
          setReceipt(null);
          router.push(saleHref);
        }}
        primaryActionLabel={a.sale.newSaleAction}
      />
    </>
  );
}
