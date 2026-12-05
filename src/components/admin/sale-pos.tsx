"use client";

import {
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { SaleReceiptDialog, branchLabel } from "@/components/admin/sale-history";
import { ChoicePills, NumberInput } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { brands, productImage, type Product } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_BRANCH_ID,
  LOW_STOCK,
  logActivity,
  useCustomers,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import {
  newId,
  saleCatalogSubtotal,
  salePairs,
  saleSubtotal,
  type PaymentMethod,
  type Sale,
  type SaleItem,
} from "@/lib/admin/types";
import { toLatinDigits } from "@/lib/format";
import { site } from "@/lib/site";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

type CartLine = SaleItem & { key: string };

const paymentMethods: PaymentMethod[] = ["cash", "card", "transfer"];
const WALK_IN = "__walk_in__";

function onlyDigits(input: string) {
  return toLatinDigits(input).replace(/\D/g, "");
}

function defaultBranchForStaff(staffBranch?: string): string {
  if (!staffBranch) return DEFAULT_BRANCH_ID;
  const lower = staffBranch.toLowerCase();
  const match = site.branches.find(
    (b) =>
      b.id === lower ||
      b.name.en.toLowerCase().includes(lower) ||
      lower.includes(b.id) ||
      b.name.ku.includes(staffBranch) ||
      b.name.ar.includes(staffBranch),
  );
  return match?.id ?? DEFAULT_BRANCH_ID;
}

export function SalePos({
  onSaleCompleted,
}: {
  onSaleCompleted?: (sale: Sale) => void;
}) {
  const { a, locale, price, size: fmtSize } = useAdminI18n();
  const { me } = useSession();
  const { products } = useSeller();
  const { categories, labelOf } = useCategories();
  const { items: customers } = useCustomers();
  const sales = useSales();
  const { qtyOfBranch, totalOfBranch, applyStock } = useStock();

  const [branchId, setBranchId] = useState<string>(() =>
    defaultBranchForStaff(me?.branch),
  );
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [inStockOnly, setInStockOnly] = useState(false);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string>(WALK_IN);
  const [walkInName, setWalkInName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [discount, setDiscount] = useState(0);
  const [note, setNote] = useState("");
  const [completedReceipt, setCompletedReceipt] = useState<Sale | null>(null);

  const productBySlug = useMemo(
    () => new Map(products.map((p) => [p.slug, p])),
    [products],
  );

  // Map "slug:size" -> qty currently in cart
  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      const k = `${line.slug}:${line.size}`;
      map.set(k, (map.get(k) ?? 0) + line.qty);
    }
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (inStockOnly && totalOfBranch(p, branchId) <= 0) return false;
      if (!q) return true;
      const brandName = brands.find((b) => b.id === p.brand)?.name ?? p.brand;
      const catLabel = labelOf(p.category, locale);
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        brandName.toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, inStockOnly, branchId, totalOfBranch, search, labelOf, locale]);

  const handleBranchChange = (nextBranch: string) => {
    setBranchId(nextBranch);
    if (cart.length === 0) return;

    let adjusted = false;
    const nextCart: CartLine[] = [];
    for (const line of cart) {
      const p = productBySlug.get(line.slug);
      const avail = p ? qtyOfBranch(p, line.size, nextBranch) : 0;
      if (avail <= 0) {
        adjusted = true;
        continue;
      }
      if (line.qty > avail) {
        adjusted = true;
        nextCart.push({ ...line, qty: avail });
      } else {
        nextCart.push(line);
      }
    }
    setCart(nextCart);
    if (adjusted) toast.info(a.sale.branchChangedWarning);
  };

  const addToCart = (product: Product, size: number) => {
    const avail = qtyOfBranch(product, size, branchId);
    if (avail <= 0) {
      toast.error(a.sale.outOfStockError);
      return;
    }

    const existing = cart.find((l) => l.slug === product.slug && l.size === size);
    if (existing) {
      if (existing.qty >= avail) {
        toast.warning(a.sale.maxStockWarning.replace("{count}", String(avail)), {
          id: `max-${existing.key}`,
          description: `${product.name} · EU ${fmtSize(size)}`,
        });
        return;
      }
      setCart((prev) =>
        prev.map((l) =>
          l.key === existing.key ? { ...l, qty: Math.min(avail, l.qty + 1) } : l,
        ),
      );
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        key: newId("pos"),
        slug: product.slug,
        code: product.code,
        name: product.name,
        image: product.image,
        size,
        qty: 1,
        catalogPrice: product.price,
        unitPrice: product.price,
      },
    ]);
  };

  // Pressing Enter on an exact product code match immediately adds its first available size!
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exact = products.find((p) => p.code.toLowerCase() === q);
    if (!exact) return;
    e.preventDefault();
    const firstAvailableSize = exact.sizes.find((s) => qtyOfBranch(exact, s, branchId) > 0);
    if (firstAvailableSize != null) {
      addToCart(exact, firstAvailableSize);
      toast.success(`${exact.name} · EU ${fmtSize(firstAvailableSize)}`);
      setSearch("");
    } else {
      toast.error(a.sale.outOfStockError);
    }
  };

  /** Sets a line's quantity, capped at the branch's stock — with a warning when the cap is hit. */
  const updateLineQty = (key: string, nextQty: number) => {
    const line = cart.find((l) => l.key === key);
    if (!line) return;
    const p = productBySlug.get(line.slug);
    const max = p ? qtyOfBranch(p, line.size, branchId) : line.qty;
    if (nextQty > max) {
      toast.warning(a.sale.maxStockWarning.replace("{count}", String(max)), {
        id: `max-${key}`,
        description: `${line.name} · EU ${fmtSize(line.size)}`,
      });
    }
    const clamped = Math.max(1, Math.min(Math.max(1, max), nextQty));
    if (clamped === line.qty) return;
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, qty: clamped } : l)));
  };

  const updateLineSize = (key: string, nextSize: number) => {
    setCart((prev) => {
      const target = prev.find((l) => l.key === key);
      if (!target || target.size === nextSize) return prev;
      const p = productBySlug.get(target.slug);
      const max = p ? qtyOfBranch(p, nextSize, branchId) : 0;
      if (max <= 0) {
        toast.error(a.sale.outOfStockError);
        return prev;
      }

      // If another cart line already has (slug, nextSize), merge quantities up to max branch stock
      const duplicate = prev.find(
        (l) => l.key !== key && l.slug === target.slug && l.size === nextSize,
      );
      if (duplicate) {
        return prev
          .filter((l) => l.key !== key)
          .map((l) =>
            l.key === duplicate.key
              ? { ...l, qty: Math.min(max, l.qty + target.qty) }
              : l,
          );
      }

      return prev.map((l) =>
        l.key === key ? { ...l, size: nextSize, qty: Math.min(max, l.qty) } : l,
      );
    });
  };

  const updateLinePrice = (key: string, unitPrice: number) => {
    setCart((prev) =>
      prev.map((line) =>
        line.key === key ? { ...line, unitPrice: Math.max(0, unitPrice) } : line,
      ),
    );
  };

  const removeLine = (key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key));
  };

  const catalogSubtotal = saleCatalogSubtotal({ items: cart });
  const subtotal = saleSubtotal({ items: cart });
  const priceDiff = subtotal - catalogSubtotal;
  const finalTotal = Math.max(0, subtotal - discount);
  const totalPairs = salePairs({ items: cart });

  const handleCompleteSale = () => {
    if (cart.length === 0) {
      toast.error(a.sale.emptyCartError);
      return;
    }

    // Re-validate branch stock for every line item
    for (const line of cart) {
      const p = productBySlug.get(line.slug);
      const avail = p ? qtyOfBranch(p, line.size, branchId) : 0;
      if (!p || line.qty > avail) {
        toast.error(`${a.sale.outOfStockError}: ${line.name} (EU ${fmtSize(line.size)})`);
        return;
      }
    }

    const number = Math.max(1000, ...sales.items.map((s) => s.number)) + 1;
    const selectedCustomer =
      customerId !== WALK_IN ? customers.find((c) => c.id === customerId) : undefined;
    const branchObj = site.branches.find((b) => b.id === branchId);

    const items: SaleItem[] = cart.map((l) => ({
      slug: l.slug,
      code: l.code,
      name: l.name,
      image: l.image,
      size: l.size,
      qty: l.qty,
      catalogPrice: l.catalogPrice,
      unitPrice: l.unitPrice,
    }));

    const sale: Sale = {
      id: newId("sale"),
      number,
      branchId,
      branchName: branchObj?.name.en ?? branchId,
      staffId: me?.id ?? "stf-001",
      staffName: me?.name ?? "Admin",
      customerId: selectedCustomer?.id,
      customerName: selectedCustomer?.name ?? walkInName.trim(),
      customerPhone: selectedCustomer?.phone,
      paymentMethod,
      items,
      discount,
      status: "completed",
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };

    sales.create(sale);
    logActivity({ module: "sale", action: "create", target: `#S-${number}`, targetId: sale.id });

    // Deduct sold quantities from the selected branch's stock & log movements
    applyStock(
      items.flatMap((item) => {
        const product = productBySlug.get(item.slug);
        return product
          ? [
              {
                product,
                size: item.size,
                branchId,
                delta: -item.qty,
                reason: "sale" as const,
                note: `#S-${number}`,
              },
            ]
          : [];
      }),
    );

    // Reset register for next sale and open receipt
    setCart([]);
    setCustomerId(WALK_IN);
    setWalkInName("");
    setDiscount(0);
    setNote("");
    setCompletedReceipt(sale);
    toast.success(`${a.sale.saleCompleted} (#S-${number})`);
    onSaleCompleted?.(sale);
  };

  return (
    <>
      {/* Two panes, each with its own vertical scroll: the catalogue and the cart. */}
      <div className="grid grid-cols-1 gap-6 xl:h-[calc(100dvh-16.5rem)] xl:min-h-[34rem] xl:grid-cols-12">
        {/* Left: Branch + Search + Product Catalog Picker */}
        <div className="flex min-h-0 flex-col gap-4 xl:col-span-7">
          {/* Branch & Search Bar */}
          <Card className="shrink-0 py-4">
            <CardContent className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                {/* Branch Selector */}
                <div className="sm:w-56 shrink-0">
                  <Select
                    items={site.branches.map((b) => ({
                      value: b.id,
                      label: b.name[locale],
                    }))}
                    value={branchId}
                    onValueChange={(v) => v && handleBranchChange(v)}
                  >
                    <SelectTrigger
                      aria-label={a.sale.branch}
                      className="h-9 w-full bg-background font-semibold"
                    >
                      <MapPin className="size-4 text-primary shrink-0" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {site.branches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name[locale]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Fast Search by Code & Name */}
                <div className="flex-1 min-w-0">
                  <InputGroup className="h-9 bg-background">
                    <InputGroupAddon>
                      <Search />
                    </InputGroupAddon>
                    <InputGroupInput
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                      placeholder={a.sale.searchPlaceholder}
                      aria-label={a.sale.searchPlaceholder}
                    />
                    {search && (
                      <InputGroupAddon align="inline-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setSearch("")}
                          aria-label={a.common.close}
                        >
                          <X className="size-3.5" />
                        </Button>
                      </InputGroupAddon>
                    )}
                  </InputGroup>
                </div>
              </div>

              {/* Category Chips & In-Stock Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={categoryFilter === "all" ? "default" : "outline"}
                    onClick={() => setCategoryFilter("all")}
                  >
                    {a.common.all}
                  </Button>
                  {categories.map((c) => (
                    <Button
                      key={c.id}
                      type="button"
                      size="xs"
                      variant={categoryFilter === c.id ? "default" : "outline"}
                      onClick={() => setCategoryFilter(c.id)}
                    >
                      {c.label[locale]}
                    </Button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="xs"
                  variant={inStockOnly ? "default" : "outline"}
                  onClick={() => setInStockOnly((v) => !v)}
                >
                  {a.sale.inStockOnly}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Product Picker Grid — scrolls on its own */}
          <div
            className="max-h-[65dvh] min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-xl pe-1 xl:max-h-none"
            aria-label={a.sale.productsPane}
            tabIndex={0}
          >
          {filteredProducts.length === 0 ? (
            <Empty className="border bg-card py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>{a.common.noResults}</EmptyTitle>
                <EmptyDescription>{a.common.noResultsHint}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredProducts.map((p) => {
                const branchPairs = totalOfBranch(p, branchId);
                return (
                  <Card key={p.slug} size="sm" className="gap-3 py-3.5">
                    <CardContent className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border bg-muted">
                          <Image
                            src={productImage(p)}
                            alt={p.name}
                            fill
                            sizes="56px"
                            className="object-contain p-1"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <Badge
                              variant="secondary"
                              className="h-4.5 px-1.5 font-mono text-[10px]"
                              dir="ltr"
                            >
                              {p.code}
                            </Badge>
                            <span
                              className={cn(
                                "text-[10px] font-semibold tabular-nums",
                                branchPairs === 0
                                  ? "text-destructive"
                                  : branchPairs <= LOW_STOCK * 2
                                    ? "text-amber-700 dark:text-amber-400"
                                    : "text-success",
                              )}
                            >
                              {branchPairs > 0
                                ? `${branchPairs} ${a.sale.branchStock}`
                                : a.sale.outInBranch}
                            </span>
                          </div>
                          <div className="text-xs font-bold leading-snug truncate">
                            {p.name}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-extrabold tabular-nums">
                              {p.price > 0 ? price(p.price) : a.products.askPrice}
                            </span>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {labelOf(p.category, locale)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Size & Branch Stock Quick-Add Pills */}
                      <div className="space-y-1.5 border-t pt-2.5">
                        <div className="text-[10px] text-muted-foreground">
                          {a.sale.selectSizeHint}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {p.sizes.map((s) => {
                            const branchQty = qtyOfBranch(p, s, branchId);
                            const inCartQty = cartQtyMap.get(`${p.slug}:${s}`) ?? 0;
                            const remaining = Math.max(0, branchQty - inCartQty);
                            const disabled = branchQty === 0;
                            const maxed = branchQty > 0 && remaining === 0;

                            return (
                              <Button
                                key={s}
                                type="button"
                                size="xs"
                                variant={inCartQty > 0 ? "default" : "outline"}
                                disabled={disabled}
                                onClick={() => addToCart(p, s)}
                                className={cn(
                                  "h-7 gap-1 px-2 text-[11px] tabular-nums",
                                  disabled &&
                                    "slash-soldout opacity-45 bg-muted/40 text-muted-foreground",
                                  !disabled &&
                                    inCartQty === 0 &&
                                    branchQty <= LOW_STOCK &&
                                    "border-amber-500/50 bg-amber-500/5",
                                  maxed && "opacity-85",
                                )}
                              >
                                <span className="font-bold">{fmtSize(s)}</span>
                                <span className="opacity-60">·</span>
                                <span>{remaining}</span>
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/* Right: Current Sale Cart / Register — its own scroll, totals pinned below */}
        <div className="flex min-h-0 flex-col xl:col-span-5">
          <Card className="flex max-h-[85dvh] min-h-0 flex-1 flex-col gap-0 overflow-hidden py-0 xl:max-h-none">
            <CardHeader className="shrink-0 border-b py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShoppingCart className="size-4 text-primary shrink-0" />
                  <CardTitle className="text-sm font-semibold truncate">
                    {a.sale.cartTitle}
                  </CardTitle>
                  {totalPairs > 0 && (
                    <Badge variant="secondary" className="tabular-nums">
                      {totalPairs} {totalPairs === 1 ? a.common.pair : a.common.pairs}
                    </Badge>
                  )}
                </div>
                {cart.length > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setCart([])}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    {a.sale.clearCart}
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <MapPin className="size-3" />
                <span>{branchLabel(branchId, branchId, locale)}</span>
              </div>
            </CardHeader>

            <CardContent
              className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
              aria-label={a.sale.cartTitle}
              tabIndex={0}
            >
              {cart.length === 0 ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ShoppingCart />
                    </EmptyMedia>
                    <EmptyTitle>{a.sale.cartEmpty}</EmptyTitle>
                    <EmptyDescription>{a.sale.cartEmptyHint}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <>
                  {/* Line Items */}
                  <div className="space-y-3">
                    {cart.map((line) => {
                      const product = productBySlug.get(line.slug);
                      const maxStock = product
                        ? qtyOfBranch(product, line.size, branchId)
                        : line.qty;
                      const isCustom = line.unitPrice !== line.catalogPrice;
                      const unitDiff = line.unitPrice - line.catalogPrice;
                      const sizeOptions = (product?.sizes ?? [line.size]).map((s) => {
                        const avail = product ? qtyOfBranch(product, s, branchId) : 0;
                        return {
                          value: s,
                          label: `EU ${fmtSize(s)} (${avail})`,
                          disabled: avail <= 0 && s !== line.size,
                        };
                      });

                      return (
                        <div
                          key={line.key}
                          className="rounded-lg border bg-muted/20 p-3 space-y-2.5"
                        >
                          {/* Row 1: Thumb, Name/Code, Remove */}
                          <div className="flex items-start gap-2.5">
                            <div className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-muted">
                              <Image
                                src={productImage({ slug: line.slug, image: line.image })}
                                alt=""
                                fill
                                sizes="40px"
                                className="object-contain p-0.5"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold truncate">{line.name}</div>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                <span className="font-mono" dir="ltr">
                                  {line.code}
                                </span>
                                <span>·</span>
                                <span className="tabular-nums">
                                  {maxStock} {a.sale.stockLeft}
                                </span>
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => removeLine(line.key)}
                              aria-label={a.common.delete}
                              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>

                          {/* Row 2: Size + Quantity Controls */}
                          <div className="grid grid-cols-12 gap-2 items-center">
                            <div className="col-span-6">
                              <Select
                                items={sizeOptions.map((o) => ({
                                  value: o.value,
                                  label: o.label,
                                }))}
                                value={line.size}
                                onValueChange={(v) => v != null && updateLineSize(line.key, Number(v))}
                              >
                                <SelectTrigger
                                  size="sm"
                                  aria-label={a.sale.size}
                                  className="h-8 w-full bg-background text-xs"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {sizeOptions.map((o) => (
                                    <SelectItem
                                      key={o.value}
                                      value={o.value}
                                      disabled={o.disabled}
                                    >
                                      {o.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="col-span-6 flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                disabled={line.qty <= 1}
                                onClick={() => updateLineQty(line.key, line.qty - 1)}
                                aria-label="-"
                                className="h-8 w-8 bg-background"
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
                                  updateLineQty(line.key, d ? parseInt(d, 10) : 1);
                                }}
                                className="h-8 w-12 bg-background text-center text-xs font-bold tabular-nums px-1"
                              />
                              {/* Stays clickable at the limit so the cashier is told why it won't go higher. */}
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                onClick={() => updateLineQty(line.key, line.qty + 1)}
                                aria-label="+"
                                className={cn(
                                  "h-8 w-8 bg-background",
                                  line.qty >= maxStock && "text-muted-foreground opacity-60",
                                )}
                              >
                                <Plus className="size-3.5" />
                              </Button>
                            </div>
                          </div>

                          {/* Row 3: Price & Custom Price Input + Line Total */}
                          <div className="space-y-1.5 border-t pt-2">
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="text-muted-foreground flex items-center gap-1.5">
                                {a.sale.customPrice}
                                {isCustom && (
                                  <Badge
                                    variant="outline"
                                    className="h-4 border-amber-500/40 bg-amber-500/10 px-1 text-[9px] text-amber-700 dark:text-amber-400"
                                  >
                                    <Tag className="size-2.5" />
                                    <span dir="ltr">
                                      {unitDiff > 0
                                        ? `+${price(unitDiff)}`
                                        : `−${price(Math.abs(unitDiff))}`}
                                    </span>
                                  </Badge>
                                )}
                              </span>
                              <span className="text-muted-foreground tabular-nums">
                                {a.sale.catalogPrice}: {price(line.catalogPrice)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <InputGroup className="h-8 flex-1 bg-background">
                                <InputGroupInput
                                  type="text"
                                  inputMode="numeric"
                                  dir="ltr"
                                  aria-label={a.sale.unitPrice}
                                  value={String(line.unitPrice)}
                                  onChange={(e) => {
                                    const d = onlyDigits(e.target.value);
                                    updateLinePrice(line.key, d ? parseInt(d, 10) : 0);
                                  }}
                                  className={cn(
                                    "text-xs font-semibold text-start tabular-nums",
                                    isCustom && "text-amber-700 dark:text-amber-400",
                                  )}
                                />
                                <InputGroupAddon align="inline-end">
                                  <InputGroupText className="text-[10px]">
                                    {locale === "en" ? "IQD" : "د.ع"}
                                  </InputGroupText>
                                </InputGroupAddon>
                              </InputGroup>

                              {isCustom && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon-sm"
                                  title={a.sale.resetPrice}
                                  aria-label={a.sale.resetPrice}
                                  onClick={() => updateLinePrice(line.key, line.catalogPrice)}
                                  className="h-8 w-8 shrink-0 bg-background"
                                >
                                  <RotateCcw className="size-3.5" />
                                </Button>
                              )}

                              <div className="min-w-[82px] text-end text-xs font-extrabold tabular-nums whitespace-nowrap">
                                {price(line.unitPrice * line.qty)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <Separator />

                  {/* Customer, Payment & Discount */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <span className="text-xs font-medium">{a.sale.customer}</span>
                        <Select
                          items={[
                            { value: WALK_IN, label: a.sale.walkIn },
                            ...customers.map((c) => ({
                              value: c.id,
                              label: `${c.name} · ${c.phone}`,
                            })),
                          ]}
                          value={customerId}
                          onValueChange={(v) => v && setCustomerId(v)}
                        >
                          <SelectTrigger className="h-9 w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={WALK_IN}>{a.sale.walkIn}</SelectItem>
                            {customers.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name} · {c.phone}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <NumberInput
                        label={a.sale.discount}
                        value={discount}
                        onChange={setDiscount}
                        suffix={locale === "en" ? "IQD" : "د.ع"}
                      />
                    </div>

                    {customerId === WALK_IN && (
                      <Input
                        value={walkInName}
                        onChange={(e) => setWalkInName(e.target.value)}
                        placeholder={a.sale.customerNamePlaceholder}
                        className="h-8 text-xs"
                      />
                    )}

                    <ChoicePills
                      label={a.sale.paymentMethod}
                      value={paymentMethod}
                      onChange={setPaymentMethod}
                      options={paymentMethods.map((m) => ({
                        value: m,
                        label: a.sale.payments[m],
                      }))}
                    />

                    <Input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder={`${a.common.notes} (${a.common.optional})`}
                      className="h-8 text-xs"
                    />
                  </div>
                </>
              )}
            </CardContent>

            {cart.length > 0 && (
              <div className="shrink-0 space-y-3 border-t bg-card p-4">
                {/* Summary Totals */}
                <div className="rounded-lg bg-muted/60 p-3.5 space-y-1.5 text-xs">
                  {priceDiff !== 0 && (
                    <>
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>{a.sale.catalogSubtotal}</span>
                        <span className="tabular-nums font-medium">
                          {price(catalogSubtotal)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-amber-700 dark:text-amber-400">
                        <span>{a.sale.priceAdjustment}</span>
                        <span className="tabular-nums font-semibold" dir="ltr">
                          {priceDiff > 0
                            ? `+${price(priceDiff)}`
                            : `−${price(Math.abs(priceDiff))}`}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{a.sale.subtotal}</span>
                    <span className="tabular-nums font-semibold text-foreground">
                      {price(subtotal)}
                    </span>
                  </div>
                  {discount > 0 && (
                    <div className="flex items-center justify-between text-destructive">
                      <span>{a.sale.discount}</span>
                      <span className="tabular-nums font-semibold">− {price(discount)}</span>
                    </div>
                  )}
                  <div className="border-t border-border pt-2 flex items-center justify-between text-base font-extrabold">
                    <span>{a.sale.total}</span>
                    <span className="tabular-nums">{price(finalTotal)}</span>
                  </div>
                </div>

                <Button
                  type="button"
                  size="lg"
                  onClick={handleCompleteSale}
                  className="h-11 w-full text-sm font-bold"
                >
                  <CheckCircle2 data-icon="inline-start" />
                  {a.sale.completeSale} · {price(finalTotal)}
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      <SaleReceiptDialog
        sale={completedReceipt}
        open={completedReceipt !== null}
        onOpenChange={(open) => !open && setCompletedReceipt(null)}
        primaryActionLabel={a.sale.newSaleAction}
      />
    </>
  );
}
