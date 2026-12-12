"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  ImagePlus,
  Info,
  Pencil,
  Play,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { ColorTag } from "@/components/admin/color-picker";
import { ConfirmDialog, PageHeader, StatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getProduct,
  isLifestylePhoto,
  isNewArrival,
  PRODUCT_GALLERY_SIZE,
  productGallerySlots,
  productImage,
  type Product,
  type ProductColor,
} from "@/data/products";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  logActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import {
  orderStatusTone,
  returnStatusTone,
  saleStatusTone,
} from "@/lib/admin/tones";
import { colorName, colorsOf } from "@/lib/colors";
import { discountPercent, formatNumber } from "@/lib/format";
import { localeMeta, locales, type Locale } from "@/lib/i18n/config";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const isSoldOut = (p: Product) =>
  p.stock === 0 || (p.soldOutSizes?.length ?? 0) >= p.sizes.length;

export function ProductDetailView({ product }: { product: Product }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { deleteProduct } = useSeller();
  const { labelOf } = useCategories();
  const { nameOf } = useBrands();
  const { qtyOf, totalOf, movements } = useStock();
  const { items: orders } = useOrders();
  const { items: sales } = useSales();
  const { items: customers } = useCustomers();
  const { items: returns } = useReturns();

  // Always five slots: the main photo, then the 4 child photos (null = empty slot).
  const slots = useMemo<(string | null)[]>(
    () => productGallerySlots(product).map((slot) => slot.src),
    [product],
  );
  const filledSlots = slots.flatMap((src, i) => (src ? [i] : []));
  const [activePhoto, setActivePhoto] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyLocale, setCopyLocale] = useState<Locale>(locale);
  const [activeTab, setActiveTab] = useState<string>("info");
  /** EU size picked in Specifications; the color chips then show that size's pairs. */
  const [specSize, setSpecSize] = useState<number | null>(null);

  const safePhotoIdx = slots[activePhoto] ? activePhoto : 0;
  const activeSrc = slots[safePhotoIdx] ?? productImage(product);
  const editHref = `${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`;

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");
  const hasStorefrontPage = Boolean(getProduct(product.slug));

  const brandName = nameOf(product.brand);
  const categoryName = labelOf(product.category, locale);
  const soldOut = isSoldOut(product);
  const onSale = Boolean(
    product.compareAt && product.compareAt > product.price && product.price > 0,
  );
  const discount = onSale
    ? discountPercent(product.price, product.compareAt!)
    : null;
  const savings = onSale ? product.compareAt! - product.price : 0;
  const isNew = isNewArrival(product);
  const photoStyle = isLifestylePhoto(product) ? "lifestyle" : "studio";

  const totalPairs = totalOf(product);
  const stockValue = product.price > 0 ? totalPairs * product.price : 0;
  const colors = colorsOf(product);
  /** "EU 42", or "EU 42 · Black" for a pair of a given color. */
  const variant = (size: number, color?: ProductColor) =>
    `EU ${fmtSize(size)}${color ? ` · ${colorName(color, locale)}` : ""}`;

  const customerById = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers],
  );
  const orderById = useMemo(
    () => new Map(orders.map((o) => [o.id, o])),
    [orders],
  );

  const orderLines = useMemo(() => {
    return orders
      .flatMap((order) =>
        order.items
          .filter((item) => item.slug === product.slug)
          .map((item, idx) => ({ key: `${order.id}-${idx}`, order, item })),
      )
      .sort((x, y) => y.order.createdAt.localeCompare(x.order.createdAt));
  }, [orders, product.slug]);

  const saleLines = useMemo(() => {
    return sales
      .flatMap((sale) =>
        sale.items
          .filter((item) => item.slug === product.slug)
          .map((item, idx) => ({ key: `${sale.id}-${idx}`, sale, item })),
      )
      .sort((x, y) => y.sale.createdAt.localeCompare(x.sale.createdAt));
  }, [sales, product.slug]);

  const productMovements = useMemo(
    () => movements.filter((m) => m.slug === product.slug),
    [movements, product.slug],
  );

  const productReturns = useMemo(
    () =>
      returns
        .filter((r) => r.slug === product.slug)
        .sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    [returns, product.slug],
  );

  const tabs = [
    { id: "info", label: a.products.infoTab, icon: Info, count: null },
    {
      id: "orders",
      label: a.products.ordersHistory,
      icon: ShoppingBag,
      count: orderLines.length,
    },
    {
      id: "sales",
      label: a.products.salesHistory,
      icon: ReceiptText,
      count: saleLines.length,
    },
    {
      id: "stock",
      label: a.products.stockHistory,
      icon: Boxes,
      count: productMovements.length,
    },
    {
      id: "returns",
      label: a.products.returnsHistory,
      icon: ArrowLeftRight,
      count: productReturns.length,
    },
  ];

  const copyValue = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(a.common.copied);
    } catch {
      toast.error(a.common.copy);
    }
  };

  // Steps through the filled slots only, wrapping around.
  const stepPhoto = (delta: number) => {
    const at = Math.max(0, filledSlots.indexOf(safePhotoIdx));
    setActivePhoto(
      filledSlots[(at + delta + filledSlots.length) % filledSlots.length],
    );
  };

  return (
    <>
      <div className="space-y-2">
        <Link
          href={href("/admin/products/")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" />
          {a.products.backToProducts}
        </Link>

        <PageHeader
          title={product.name}
          subtitle={a.products.viewSubtitle}
          actions={
            <>
              {hasStorefrontPage && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      href={href(`/product/${product.slug}/`)}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                >
                  <ExternalLink
                    data-icon="inline-start"
                    className="rtl:-scale-x-100"
                  />
                  {a.products.openStorefront}
                </Button>
              )}
              {canEdit && (
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      href={`${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`}
                    />
                  }
                >
                  <Pencil data-icon="inline-start" />
                  {a.products.edit}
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

        {/* Quick identity & status strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void copyValue(product.code)}
            title={a.common.copy}
            className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 font-mono text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
          >
            <span>{product.code}</span>
            <Copy className="size-3 text-muted-foreground" />
          </button>

          {soldOut ? (
            <StatusBadge tone="neutral">{a.products.soldOut}</StatusBadge>
          ) : product.price <= 0 ? (
            <StatusBadge tone="warning">{a.products.unpriced}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{a.products.inStock}</StatusBadge>
          )}

          {product.featured && (
            <Badge variant="secondary" className="gap-1">
              <Star className="size-3 fill-amber-500 text-amber-500" />
              {a.products.featured}
            </Badge>
          )}

          {isNew && (
            <Badge variant="outline" className="gap-1 border-primary/30">
              <Sparkles className="size-3" />
              {a.products.newArrival}
            </Badge>
          )}

          {discount !== null && (
            <Badge className="bg-destructive text-white tabular-nums">
              -{discount}%
            </Badge>
          )}
        </div>
      </div>

      {/* Tabs: product info first, then its activity history */}
      <div className="overflow-x-auto scrollbar-none border-b">
        <Tabs
          value={activeTab}
          onValueChange={(v) => typeof v === "string" && setActiveTab(v)}
        >
          <TabsList variant="line" className="h-10! gap-1 p-0">
            {tabs.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="group/tab h-full flex-none gap-1.5 px-2.5 text-xs sm:text-sm"
              >
                <tab.icon className="size-3.5" />
                {tab.label}
                {tab.count !== null && (
                  <Badge
                    variant="secondary"
                    className="h-5 px-1.5 text-[10px] tabular-nums group-data-active/tab:bg-primary group-data-active/tab:text-primary-foreground"
                  >
                    {tab.count}
                  </Badge>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Info tab: gallery, specifications & localized copy */}
      {activeTab === "info" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Gallery */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="overflow-hidden">
              <CardHeader className="border-b pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold">
                    {a.products.gallery}
                  </CardTitle>
                  <Badge
                    variant="secondary"
                    className="tabular-nums text-[11px]"
                  >
                    {filledSlots.length} / {PRODUCT_GALLERY_SIZE}{" "}
                    {a.products.photosCount}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setLightboxOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setLightboxOpen(true);
                    }
                  }}
                  className="group relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-lg border bg-muted/40 cursor-zoom-in lg:max-w-none"
                >
                  <Image
                    src={activeSrc}
                    alt={`${product.name} (${safePhotoIdx + 1})`}
                    fill
                    sizes="(max-width: 1024px) 320px, 360px"
                    className="object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <Badge
                    className={cn(
                      "absolute top-3 start-3 text-[10px]",
                      safePhotoIdx === 0
                        ? "bg-primary text-primary-foreground"
                        : "bg-background/85 text-foreground backdrop-blur",
                    )}
                  >
                    {safePhotoIdx === 0
                      ? a.products.mainImage
                      : `${a.products.childImage} ${safePhotoIdx}`}
                  </Badge>
                  <span className="absolute bottom-3 end-3 inline-flex items-center gap-1 rounded-md bg-background/85 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-xs backdrop-blur opacity-90 group-hover:opacity-100">
                    <ZoomIn className="size-3.5" />
                    {a.products.clickToZoom}
                  </span>
                </div>

                {/* Main photo + 4 child photos, always five slots */}
                <div className="grid grid-cols-5 gap-2">
                  {slots.map((src, idx) => {
                    const label =
                      idx === 0
                        ? a.products.mainImage
                        : `${a.products.childImage} ${idx}`;
                    if (!src) {
                      const placeholder = (
                        <>
                          <ImagePlus className="size-4" />
                          <span className="text-[9px] font-medium leading-tight">
                            {idx}
                          </span>
                        </>
                      );
                      const slotClass =
                        "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-muted/20 text-muted-foreground/60";
                      return canEdit ? (
                        <Link
                          key={idx}
                          href={editHref}
                          title={`${a.products.addImage} · ${label}`}
                          aria-label={`${a.products.addImage} · ${label}`}
                          className={cn(
                            slotClass,
                            "transition-colors hover:border-foreground/40 hover:text-foreground",
                          )}
                        >
                          {placeholder}
                        </Link>
                      ) : (
                        <div
                          key={idx}
                          className={slotClass}
                          title={`${label} · ${a.products.noImage}`}
                        >
                          {placeholder}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePhoto(idx)}
                        className={cn(
                          "relative aspect-square overflow-hidden rounded-lg border bg-muted/40 transition-all cursor-pointer",
                          idx === safePhotoIdx
                            ? "border-primary ring-2 ring-primary/30"
                            : "border-border opacity-75 hover:opacity-100",
                        )}
                        aria-label={label}
                        aria-pressed={idx === safePhotoIdx}
                      >
                        <Image
                          src={src}
                          alt=""
                          fill
                          sizes="96px"
                          className="object-contain p-1"
                        />
                        {idx === 0 && (
                          <span className="absolute inset-x-0 bottom-0 bg-primary py-px text-center text-[8px] font-bold uppercase tracking-wide text-primary-foreground">
                            {a.products.main}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {a.products.galleryHint}
                </p>

                {product.videoUrl && (
                  <Button
                    variant="outline"
                    className="w-full"
                    nativeButton={false}
                    render={
                      <a
                        href={product.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                  >
                    <Play data-icon="inline-start" />
                    {a.products.watchVideo}
                    <ExternalLink
                      data-icon="inline-end"
                      className="ms-auto rtl:-scale-x-100"
                    />
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Specifications (incl. price) & Localized Copy */}
          <div className="lg:col-span-8 space-y-6">
            {/* Full Specifications Card */}
            <Card>
              <CardHeader className="border-b pb-3">
                <CardTitle className="text-sm font-semibold">
                  {a.products.specifications}
                </CardTitle>
              </CardHeader>
              <CardContent className="">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                  <SpecRow
                    label={a.products.price}
                    value={
                      <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5 gap-y-0.5">
                        <span className="text-base font-extrabold tabular-nums">
                          {product.price > 0
                            ? price(product.price)
                            : a.products.askPrice}
                        </span>
                        {onSale && (
                          <span className="text-muted-foreground line-through tabular-nums">
                            {price(product.compareAt!)}
                          </span>
                        )}
                        {discount !== null && (
                          <Badge className="h-4.5 bg-destructive px-1.5 text-[10px] text-white tabular-nums">
                            -{discount}%
                          </Badge>
                        )}
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.stockValue}
                    value={
                      <span className="font-semibold tabular-nums">
                        {product.price > 0 ? price(stockValue) : "—"}
                      </span>
                    }
                  />
                  {onSale && (
                    <SpecRow
                      label={a.products.savings}
                      value={
                        <span className="font-medium text-success tabular-nums">
                          {price(savings)}
                        </span>
                      }
                    />
                  )}
                  <SpecRow label={a.products.brand} value={brandName} strong />
                  <SpecRow
                    label={a.products.category}
                    value={categoryName}
                    strong
                  />
                  <SpecRow
                    label={a.products.gender}
                    value={a.products.genders[product.gender]}
                  />
                  <SpecRow
                    label={a.products.code}
                    value={<span className="font-mono">{product.code}</span>}
                  />
                  <SpecRow
                    label={a.products.slug}
                    value={
                      <span
                        className="font-mono text-[11px] text-muted-foreground break-all"
                        dir="ltr"
                      >
                        {product.slug}
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.rating}
                    value={
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Star className="size-3.5 fill-amber-500 text-amber-500" />
                        <span className="font-bold">
                          {product.rating.toFixed(1)}
                        </span>
                        <span className="text-muted-foreground">
                          ({formatNumber(product.reviews)} {a.products.reviews})
                        </span>
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.popularity}
                    value={
                      <span className="tabular-nums font-semibold">
                        {product.popularity} / 100
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.addedAt}
                    value={formatDate(product.addedAt, locale)}
                  />
                  <SpecRow
                    label={a.products.photoType}
                    value={a.products.photoTypes[photoStyle]}
                  />
                  <SpecRow
                    label={a.products.featured}
                    value={product.featured ? a.common.yes : a.common.no}
                  />
                  {colors.length > 0 && (
                    <div className="sm:col-span-2 flex flex-col gap-1.5 pt-1">
                      <dt className="text-muted-foreground">
                        {a.colors.title}
                        <span className="ms-1.5 tabular-nums">
                          ({colors.length})
                        </span>
                        {specSize !== null && (
                          <span className="ms-1.5 font-semibold text-foreground tabular-nums">
                            · EU {fmtSize(specSize)}
                          </span>
                        )}
                      </dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {colors.map((c) => {
                          const pairs =
                            specSize !== null
                              ? qtyOf(product, specSize, c.id)
                              : totalOf(product, c.id);
                          return (
                            <span
                              key={c.id}
                              className={cn(
                                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium",
                                pairs === 0 &&
                                  "border-dashed text-muted-foreground",
                              )}
                            >
                              <ColorTag color={c} />
                              <span className="text-[10px] font-normal text-muted-foreground tabular-nums">
                                {pairs} {a.common.pairs}
                              </span>
                            </span>
                          );
                        })}
                      </dd>
                    </div>
                  )}
                  <div className="sm:col-span-2 flex flex-col gap-1.5 pt-1">
                    <dt className="text-muted-foreground">
                      {colors.length > 0 ? a.colors.bySize : a.products.sizes}
                      <span className="ms-1.5 tabular-nums">
                        ({formatNumber(totalPairs)} {a.common.pairs})
                      </span>
                    </dt>
                    <dd className="flex flex-wrap gap-1">
                      {product.sizes.map((size) => {
                        const qty = qtyOf(product, size);
                        const selected = specSize === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() => setSpecSize(selected ? null : size)}
                            aria-pressed={selected}
                            title={`EU ${fmtSize(size)} · ${qty} ${a.common.pairs}`}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-1 rounded-md border px-1.5 py-0.5 tabular-nums transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground font-semibold"
                                : qty === 0
                                  ? "border-dashed text-muted-foreground line-through hover:border-foreground/40"
                                  : "bg-muted/40 font-semibold hover:border-foreground/40",
                            )}
                          >
                            {fmtSize(size)}
                            {qty > 0 && (
                              <span
                                className={cn(
                                  "text-[10px] font-normal",
                                  selected
                                    ? "text-primary-foreground/80"
                                    : "text-muted-foreground",
                                )}
                              >
                                ×{qty}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            {/* Localized Descriptions & Colorways (EN / KU / AR) */}
            <Card>
              <CardHeader className="border-b pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      {a.products.localizedCopy}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {a.products.colorway} &amp; {a.products.description}
                    </CardDescription>
                  </div>
                  <Tabs
                    value={copyLocale}
                    onValueChange={(v) =>
                      typeof v === "string" && setCopyLocale(v as Locale)
                    }
                  >
                    <TabsList className="h-8">
                      {locales.map((loc) => (
                        <TabsTrigger
                          key={loc}
                          value={loc}
                          className="px-2.5 text-xs"
                        >
                          {localeMeta[loc].label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                </div>
              </CardHeader>
              <CardContent
                className="pt-4 space-y-3"
                dir={localeMeta[copyLocale].dir}
              >
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground mb-1">
                    {a.products.colorway}
                  </div>
                  <div className="text-sm font-semibold text-foreground">
                    {product.colorway[copyLocale] || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-muted-foreground mb-1">
                    {a.products.description}
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                    {product.description[copyLocale] || "—"}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Activity tabs: orders, in-store sales, stock log and returns */}
      {activeTab !== "info" && (
        <Card className="gap-0 overflow-hidden py-0">
          <div>
            {activeTab === "orders" &&
              (orderLines.length === 0 ? (
                <ActivityEmpty
                  icon={ShoppingBag}
                  text={a.products.noActivity}
                />
              ) : (
                <ul className="divide-y">
                  {orderLines.slice(0, 20).map(({ key, order, item }) => {
                    const customer = customerById.get(order.customerId);
                    return (
                      <ActivityRow
                        key={key}
                        icon={ShoppingBag}
                        href={
                          can("orders")
                            ? `${href("/admin/orders/view/")}?id=${encodeURIComponent(order.id)}`
                            : undefined
                        }
                        title={
                          <>
                            <span className="font-mono">#{order.number}</span>
                            <span className="truncate font-medium text-muted-foreground">
                              {customer?.name ?? a.customers.unknown}
                            </span>
                          </>
                        }
                        meta={[
                          formatDate(order.createdAt, locale),
                          variant(item.size, item.color),
                          `×${item.qty}`,
                        ]}
                        amount={price(item.price * item.qty)}
                        status={
                          <StatusBadge tone={orderStatusTone[order.status]}>
                            {a.orders.statuses[order.status]}
                          </StatusBadge>
                        }
                      />
                    );
                  })}
                </ul>
              ))}

            {activeTab === "sales" &&
              (saleLines.length === 0 ? (
                <ActivityEmpty
                  icon={ReceiptText}
                  text={a.products.noActivity}
                />
              ) : (
                <ul className="divide-y">
                  {saleLines.slice(0, 20).map(({ key, sale, item }) => (
                    <ActivityRow
                      key={key}
                      icon={ReceiptText}
                      title={
                        <>
                          <span className="font-mono">#S-{sale.number}</span>
                          {item.unitPrice !== item.catalogPrice && (
                            <Badge variant="outline" className="text-[10px]">
                              {a.sale.priceModified}
                            </Badge>
                          )}
                        </>
                      }
                      meta={[
                        formatDate(sale.createdAt, locale),
                        variant(item.size, item.color),
                        `×${item.qty} · ${price(item.unitPrice)}`,
                      ]}
                      amount={price(item.unitPrice * item.qty)}
                      status={
                        <StatusBadge tone={saleStatusTone[sale.status]}>
                          {a.sale.statuses[sale.status]}
                        </StatusBadge>
                      }
                    />
                  ))}
                </ul>
              ))}

            {activeTab === "stock" &&
              (productMovements.length === 0 ? (
                <ActivityEmpty icon={Boxes} text={a.products.noActivity} />
              ) : (
                <ul className="divide-y">
                  {productMovements.slice(0, 20).map((m) => (
                    <ActivityRow
                      key={m.id}
                      icon={Boxes}
                      title={<span>{a.stock.reasons[m.reason]}</span>}
                      meta={[
                        formatDate(m.createdAt, locale),
                        variant(m.size, m.color),
                        m.note || null,
                      ]}
                      amount={
                        <span
                          dir="ltr"
                          className={
                            m.delta > 0 ? "text-success" : "text-destructive"
                          }
                        >
                          {m.delta > 0 ? `+${m.delta}` : m.delta}
                        </span>
                      }
                    />
                  ))}
                </ul>
              ))}

            {activeTab === "returns" &&
              (productReturns.length === 0 ? (
                <ActivityEmpty
                  icon={ArrowLeftRight}
                  text={a.products.noActivity}
                />
              ) : (
                <ul className="divide-y">
                  {productReturns.map((r) => {
                    const order = orderById.get(r.orderId);
                    return (
                      <ActivityRow
                        key={r.id}
                        icon={ArrowLeftRight}
                        title={
                          <>
                            <span>{a.returns.types[r.type]}</span>
                            {order && (
                              <span className="font-mono text-muted-foreground">
                                #{order.number}
                              </span>
                            )}
                          </>
                        }
                        meta={[
                          formatDate(r.createdAt, locale),
                          `${variant(r.size, r.color)}${r.newSize != null ? ` → ${variant(r.newSize, r.newColor ?? r.color)}` : ""}`,
                          a.returns.reasons[r.reason],
                        ]}
                        status={
                          <StatusBadge tone={returnStatusTone[r.status]}>
                            {a.returns.statuses[r.status]}
                          </StatusBadge>
                        }
                      />
                    );
                  })}
                </ul>
              ))}
          </div>
        </Card>
      )}

      {/* Lightbox Image Dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="border-b px-4 py-3 pe-12">
            <DialogTitle className="text-sm font-semibold">
              {product.name} · {filledSlots.indexOf(safePhotoIdx) + 1} /{" "}
              {filledSlots.length}
            </DialogTitle>
          </DialogHeader>
          <div className="relative aspect-square max-h-[72vh] w-full bg-muted/40">
            <Image
              src={activeSrc}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 100vw, 720px"
              className="object-contain p-4"
            />
            {filledSlots.length > 1 && (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  onClick={() => stepPhoto(-1)}
                  aria-label={a.table.previousPage}
                  className="absolute start-3 top-1/2 -translate-y-1/2 shadow-md"
                >
                  <ChevronLeft className="rtl:rotate-180" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  onClick={() => stepPhoto(1)}
                  aria-label={a.table.nextPage}
                  className="absolute end-3 top-1/2 -translate-y-1/2 shadow-md"
                >
                  <ChevronRight className="rtl:rotate-180" />
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        onConfirm={() => {
          deleteProduct(product.slug);
          logActivity({
            module: "products",
            action: "delete",
            target: product.name,
            targetId: product.slug,
          });
          toast.success(a.common.deleted);
          router.push(href("/admin/products/"));
        }}
      />
    </>
  );
}

function SpecRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd
        className={cn(
          "text-end",
          strong ? "font-semibold text-foreground" : "text-foreground",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function ActivityEmpty({
  icon: Icon,
  text,
}: {
  icon: LucideIcon;
  text: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-4.5" />
      </span>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

/** One line of the activity list: what happened, when and for which size, and its amount/status. */
function ActivityRow({
  icon: Icon,
  title,
  meta,
  amount,
  status,
  href,
}: {
  icon: LucideIcon;
  title: React.ReactNode;
  meta: (string | null | undefined)[];
  amount?: React.ReactNode;
  status?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 text-xs font-bold">
          {title}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
          {meta.filter(Boolean).join(" · ")}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {amount != null && (
          <span className="text-xs font-bold tabular-nums">{amount}</span>
        )}
        {status}
      </div>
      {href && (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      )}
    </>
  );
  return (
    <li>
      {href ? (
        <Link
          href={href}
          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3">{body}</div>
      )}
    </li>
  );
}
