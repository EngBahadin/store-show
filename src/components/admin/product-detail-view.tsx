"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  ImagePlus,
  MapPin,
  Pencil,
  Play,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  ZoomIn,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { branchLabel } from "@/components/admin/sale-history";
import {
  ConfirmDialog,
  PageHeader,
  Panel,
  StatCard,
  StatusBadge,
} from "@/components/admin/ui";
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
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  brands,
  getProduct,
  isLifestylePhoto,
  isNewArrival,
  productImage,
  resolveProductImageSrc,
  type Product,
} from "@/data/products";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  DEFAULT_BRANCH_ID,
  LOW_STOCK,
  logActivity,
  useCustomers,
  useOrders,
  useReturns,
  useSales,
  useSession,
  useStock,
} from "@/lib/admin/stores";
import { orderStatusTone, returnStatusTone, saleStatusTone } from "@/lib/admin/tones";
import { discountPercent, formatNumber } from "@/lib/format";
import { localeMeta, locales, type Locale } from "@/lib/i18n/config";
import { site } from "@/lib/site";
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
  const { qtyOf, qtyOfBranch, totalOf, totalOfBranch, movements } = useStock();
  const { items: orders } = useOrders();
  const { items: sales } = useSales();
  const { items: customers } = useCustomers();
  const { items: returns } = useReturns();

  // Always five slots: the main photo, then the 4 child photos (null = empty slot).
  const slots = useMemo<(string | null)[]>(() => {
    const extras = (product.images ?? []).filter((img) => img && img.trim()).slice(0, 4);
    return [
      productImage(product),
      ...Array.from({ length: 4 }, (_, i) => (extras[i] ? resolveProductImageSrc(extras[i]) : null)),
    ];
  }, [product]);
  const filledSlots = slots.flatMap((src, i) => (src ? [i] : []));
  const [activePhoto, setActivePhoto] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyLocale, setCopyLocale] = useState<Locale>(locale);
  const [activityTab, setActivityTab] = useState<string>("orders");

  const safePhotoIdx = slots[activePhoto] ? activePhoto : 0;
  const activeSrc = slots[safePhotoIdx] ?? productImage(product);
  const editHref = `${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`;

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");
  const canViewStock = can("stock");
  const hasStorefrontPage = Boolean(getProduct(product.slug));

  const brandName = brands.find((b) => b.id === product.brand)?.name ?? product.brand;
  const categoryName = labelOf(product.category, locale);
  const soldOut = isSoldOut(product);
  const onSale = Boolean(product.compareAt && product.compareAt > product.price && product.price > 0);
  const discount = onSale ? discountPercent(product.price, product.compareAt!) : null;
  const savings = onSale ? product.compareAt! - product.price : 0;
  const isNew = isNewArrival(product);
  const photoStyle = isLifestylePhoto(product) ? "lifestyle" : "studio";

  const totalPairs = totalOf(product);
  const availableSizes = product.sizes.filter((s) => qtyOf(product, s) > 0);
  const soldOutSizesCount = product.sizes.length - availableSizes.length;
  const stockValue = product.price > 0 ? totalPairs * product.price : 0;

  const branchSummary = site.branches
    .map((b) => `${b.name[locale]}: ${formatNumber(totalOfBranch(product, b.id))}`)
    .join(" · ");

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

  const metrics = useMemo(() => {
    let ordersPairs = 0;
    let ordersRev = 0;
    for (const { order, item } of orderLines) {
      if (order.status === "cancelled") continue;
      ordersPairs += item.qty;
      ordersRev += item.price * item.qty;
    }

    let posPairs = 0;
    let posRev = 0;
    for (const { sale, item } of saleLines) {
      if (sale.status === "voided") continue;
      posPairs += item.qty;
      posRev += item.unitPrice * item.qty;
    }

    return {
      ordersPairs,
      posPairs,
      totalSold: ordersPairs + posPairs,
      totalRevenue: ordersRev + posRev,
    };
  }, [orderLines, saleLines]);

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
    setActivePhoto(filledSlots[(at + delta + filledSlots.length) % filledSlots.length]);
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
                  <ExternalLink data-icon="inline-start" className="rtl:-scale-x-100" />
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

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label={a.products.totalUnits}
          value={
            <span>
              {formatNumber(totalPairs)}{" "}
              <span className="text-xs font-medium text-muted-foreground">{a.common.pairs}</span>
            </span>
          }
          hint={branchSummary}
        />
        <StatCard
          label={a.products.availableSizes}
          value={`${availableSizes.length} / ${product.sizes.length}`}
          hint={
            soldOutSizesCount === 0
              ? a.products.allSizesAvailable
              : `${soldOutSizesCount} ${a.stock.outSizes.toLowerCase()}`
          }
        />
        <StatCard
          label={a.products.unitsSold}
          value={
            <span>
              {formatNumber(metrics.totalSold)}{" "}
              <span className="text-xs font-medium text-muted-foreground">{a.common.pairs}</span>
            </span>
          }
          hint={`${a.products.ordersHistory}: ${formatNumber(metrics.ordersPairs)} · ${a.products.salesHistory}: ${formatNumber(metrics.posPairs)}`}
        />
        <StatCard
          label={a.products.totalRevenue}
          value={price(metrics.totalRevenue)}
          hint={`${a.products.stockValue}: ${product.price > 0 ? price(stockValue) : "—"}`}
        />
      </div>

      {/* Main Details Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Gallery */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="border-b pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">{a.products.gallery}</CardTitle>
                <Badge variant="secondary" className="tabular-nums text-[11px]">
                  {filledSlots.length} / 5 {a.products.photosCount}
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
                className="group relative aspect-square w-full overflow-hidden rounded-xl border bg-muted/40 cursor-zoom-in"
              >
                <Image
                  src={activeSrc}
                  alt={`${product.name} (${safePhotoIdx + 1})`}
                  fill
                  sizes="(max-width: 1024px) 100vw, 480px"
                  className="object-contain p-4 transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <Badge
                  className={cn(
                    "absolute top-3 start-3 text-[10px]",
                    safePhotoIdx === 0
                      ? "bg-primary text-primary-foreground"
                      : "bg-background/85 text-foreground backdrop-blur",
                  )}
                >
                  {safePhotoIdx === 0 ? a.products.mainImage : `${a.products.childImage} ${safePhotoIdx}`}
                </Badge>
                <span className="absolute bottom-3 end-3 inline-flex items-center gap-1 rounded-md bg-background/85 px-2 py-1 text-[11px] font-medium text-muted-foreground shadow-xs backdrop-blur opacity-90 group-hover:opacity-100">
                  <ZoomIn className="size-3.5" />
                  {a.products.clickToZoom}
                </span>
              </div>

              {/* Main photo + 4 child photos, always five slots */}
              <div className="grid grid-cols-5 gap-2">
                {slots.map((src, idx) => {
                  const label = idx === 0 ? a.products.mainImage : `${a.products.childImage} ${idx}`;
                  if (!src) {
                    const placeholder = (
                      <>
                        <ImagePlus className="size-4" />
                        <span className="text-[9px] font-medium leading-tight">{idx}</span>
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
                        className={cn(slotClass, "transition-colors hover:border-foreground/40 hover:text-foreground")}
                      >
                        {placeholder}
                      </Link>
                    ) : (
                      <div key={idx} className={slotClass} title={`${label} · ${a.products.noImage}`}>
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
                      <Image src={src} alt="" fill sizes="96px" className="object-contain p-1" />
                      {idx === 0 && (
                        <span className="absolute inset-x-0 bottom-0 bg-primary py-px text-center text-[8px] font-bold uppercase tracking-wide text-primary-foreground">
                          {a.products.main}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">{a.products.galleryHint}</p>

              {product.videoUrl && (
                <Button
                  variant="outline"
                  className="w-full"
                  nativeButton={false}
                  render={
                    <a href={product.videoUrl} target="_blank" rel="noopener noreferrer" />
                  }
                >
                  <Play data-icon="inline-start" />
                  {a.products.watchVideo}
                  <ExternalLink data-icon="inline-end" className="ms-auto rtl:-scale-x-100" />
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Pricing, Full Specifications & Localized Copy */}
        <div className="lg:col-span-7 space-y-6">
          {/* Pricing Card */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-sm font-semibold">{a.products.pricingCard}</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight">
                      {product.price > 0 ? price(product.price) : a.products.askPrice}
                    </span>
                    {onSale && (
                      <span className="text-sm text-muted-foreground line-through tabular-nums">
                        {price(product.compareAt!)}
                      </span>
                    )}
                    {discount !== null && (
                      <Badge className="bg-destructive text-white tabular-nums">
                        -{discount}%
                      </Badge>
                    )}
                  </div>
                  {onSale && (
                    <p className="text-xs text-success font-medium tabular-nums">
                      {a.products.savings}: {price(savings)}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border bg-muted/40 px-3.5 py-2 text-end">
                  <div className="text-[11px] text-muted-foreground">{a.products.stockValue}</div>
                  <div className="text-sm font-bold tabular-nums">
                    {product.price > 0 ? price(stockValue) : "—"}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Full Specifications Card */}
          <Card>
            <CardHeader className="border-b pb-3">
              <CardTitle className="text-sm font-semibold">{a.products.specifications}</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                <SpecRow label={a.products.brand} value={brandName} strong />
                <SpecRow label={a.products.category} value={categoryName} strong />
                <SpecRow
                  label={a.products.gender}
                  value={a.products.genders[product.gender]}
                />
                <SpecRow
                  label={a.products.colorway}
                  value={product.colorway[locale] || "—"}
                />
                <SpecRow
                  label={a.products.code}
                  value={<span className="font-mono">{product.code}</span>}
                />
                <SpecRow
                  label={a.products.slug}
                  value={
                    <span className="font-mono text-[11px] text-muted-foreground break-all" dir="ltr">
                      {product.slug}
                    </span>
                  }
                />
                <SpecRow
                  label={a.products.rating}
                  value={
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Star className="size-3.5 fill-amber-500 text-amber-500" />
                      <span className="font-bold">{product.rating.toFixed(1)}</span>
                      <span className="text-muted-foreground">
                        ({formatNumber(product.reviews)} {a.products.reviews})
                      </span>
                    </span>
                  }
                />
                <SpecRow
                  label={a.products.popularity}
                  value={<span className="tabular-nums font-semibold">{product.popularity} / 100</span>}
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
                <SpecRow
                  label={a.products.imagesTitle}
                  value={`${filledSlots.length} / 5 ${a.products.photosCount}`}
                />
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
                  onValueChange={(v) => typeof v === "string" && setCopyLocale(v as Locale)}
                >
                  <TabsList className="h-8">
                    {locales.map((loc) => (
                      <TabsTrigger key={loc} value={loc} className="px-2.5 text-xs">
                        {localeMeta[loc].label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-3" dir={localeMeta[copyLocale].dir}>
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

      {/* Stock Matrix by Size & Branch */}
      <Panel
        title={a.products.stockByBranch}
        description={branchSummary}
        action={
          canViewStock && (
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<Link href={href("/admin/stock/")} />}
            >
              <Boxes data-icon="inline-start" />
              {a.products.manageStock}
            </Button>
          )
        }
      >
        <Table className="text-xs">
          <TableHeader className="bg-muted/40">
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-4 font-semibold">{a.products.sizes}</TableHead>
              {site.branches.map((branch) => (
                <TableHead key={branch.id} className="px-4 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3 text-muted-foreground" />
                    {branch.name[locale]}
                  </span>
                </TableHead>
              ))}
              <TableHead className="px-4 font-semibold">{a.common.total}</TableHead>
              <TableHead className="px-4 font-semibold">{a.common.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {product.sizes.map((size) => {
              const total = qtyOf(product, size);
              const state = total === 0 ? "out" : total <= LOW_STOCK ? "low" : "ok";
              return (
                <TableRow key={size}>
                  <TableCell className="px-4 font-bold tabular-nums">
                    EU {fmtSize(size)}
                  </TableCell>
                  {site.branches.map((branch) => {
                    const q = qtyOfBranch(product, size, branch.id);
                    return (
                      <TableCell key={branch.id} className="px-4 tabular-nums">
                        <span
                          className={cn(
                            "font-semibold",
                            q === 0
                              ? "text-muted-foreground/50"
                              : q <= LOW_STOCK
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-foreground",
                          )}
                        >
                          {formatNumber(q)}
                        </span>
                      </TableCell>
                    );
                  })}
                  <TableCell className="px-4 font-extrabold tabular-nums">
                    {formatNumber(total)}
                  </TableCell>
                  <TableCell className="px-4">
                    {state === "out" ? (
                      <StatusBadge tone="neutral">{a.stock.out}</StatusBadge>
                    ) : state === "low" ? (
                      <StatusBadge tone="warning">{a.stock.low}</StatusBadge>
                    ) : (
                      <StatusBadge tone="success">{a.products.inStock}</StatusBadge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="px-4 font-bold">{a.common.total}</TableCell>
              {site.branches.map((branch) => (
                <TableCell key={branch.id} className="px-4 font-bold tabular-nums">
                  {formatNumber(totalOfBranch(product, branch.id))}
                </TableCell>
              ))}
              <TableCell className="px-4 font-extrabold tabular-nums">
                {formatNumber(totalPairs)}
              </TableCell>
              <TableCell className="px-4 text-muted-foreground">
                {availableSizes.length}/{product.sizes.length} {a.products.sizesLeft}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </Panel>

      {/* Activity History Tabs (Orders, POS Sales, Stock Log, Returns) */}
      <Tabs
        value={activityTab}
        onValueChange={(v) => typeof v === "string" && setActivityTab(v)}
        className="gap-4"
      >
        <div className="overflow-x-auto scrollbar-none pb-1">
          <TabsList className="h-10 p-1">
            <TabsTrigger value="orders" className="px-3 gap-1.5">
              <ShoppingBag className="size-3.5" />
              <span>{a.products.ordersHistory}</span>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                {orderLines.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="sales" className="px-3 gap-1.5">
              <ReceiptText className="size-3.5" />
              <span>{a.products.salesHistory}</span>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                {saleLines.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="stock" className="px-3 gap-1.5">
              <Boxes className="size-3.5" />
              <span>{a.products.stockHistory}</span>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                {productMovements.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="returns" className="px-3 gap-1.5">
              <ArrowLeftRight className="size-3.5" />
              <span>{a.products.returnsHistory}</span>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
                {productReturns.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="orders">
          <Panel>
            {orderLines.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {a.products.noActivity}
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4">{a.orders.order}</TableHead>
                    <TableHead className="px-4">{a.orders.customer}</TableHead>
                    <TableHead className="px-4">{a.orders.size}</TableHead>
                    <TableHead className="px-4">{a.orders.qty}</TableHead>
                    <TableHead className="px-4">{a.orders.total}</TableHead>
                    <TableHead className="px-4">{a.common.status}</TableHead>
                    <TableHead className="px-4 text-end">
                      <span className="sr-only">{a.orders.viewOrder}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orderLines.slice(0, 20).map(({ key, order, item }) => {
                    const customer = customerById.get(order.customerId);
                    return (
                      <TableRow key={key}>
                        <TableCell className="px-4">
                          <div className="font-mono font-bold">#{order.number}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {formatDate(order.createdAt, locale)}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 font-medium">
                          {customer?.name ?? a.customers.unknown}
                        </TableCell>
                        <TableCell className="px-4 tabular-nums">EU {fmtSize(item.size)}</TableCell>
                        <TableCell className="px-4 tabular-nums font-semibold">
                          ×{item.qty}
                        </TableCell>
                        <TableCell className="px-4 tabular-nums font-bold">
                          {price(item.price * item.qty)}
                        </TableCell>
                        <TableCell className="px-4">
                          <StatusBadge tone={orderStatusTone[order.status]}>
                            {a.orders.statuses[order.status]}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-4 text-end">
                          {can("orders") && (
                            <Button
                              size="xs"
                              variant="ghost"
                              nativeButton={false}
                              render={
                                <Link
                                  href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(order.id)}`}
                                />
                              }
                            >
                              <Eye className="size-3.5" />
                              {a.orders.viewOrder}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="sales">
          <Panel>
            {saleLines.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {a.products.noActivity}
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4">{a.sale.saleNumber}</TableHead>
                    <TableHead className="px-4">{a.sale.branch}</TableHead>
                    <TableHead className="px-4">{a.sale.size}</TableHead>
                    <TableHead className="px-4">{a.sale.qty}</TableHead>
                    <TableHead className="px-4">{a.sale.unitPrice}</TableHead>
                    <TableHead className="px-4">{a.common.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {saleLines.slice(0, 20).map(({ key, sale, item }) => (
                    <TableRow key={key}>
                      <TableCell className="px-4">
                        <div className="font-mono font-bold">#S-{sale.number}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {formatDate(sale.createdAt, locale)}
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        {branchLabel(sale.branchId, sale.branchName, locale)}
                      </TableCell>
                      <TableCell className="px-4 tabular-nums">EU {fmtSize(item.size)}</TableCell>
                      <TableCell className="px-4 tabular-nums font-semibold">
                        ×{item.qty}
                      </TableCell>
                      <TableCell className="px-4 tabular-nums font-bold">
                        <span>{price(item.unitPrice)}</span>
                        {item.unitPrice !== item.catalogPrice && (
                          <Badge variant="outline" className="ms-1.5 text-[10px]">
                            {a.sale.priceModified}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="px-4">
                        <StatusBadge tone={saleStatusTone[sale.status]}>
                          {a.sale.statuses[sale.status]}
                        </StatusBadge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="stock">
          <Panel>
            {productMovements.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {a.products.noActivity}
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4">{a.common.date}</TableHead>
                    <TableHead className="px-4">{a.stock.branch}</TableHead>
                    <TableHead className="px-4">{a.stock.size}</TableHead>
                    <TableHead className="px-4">{a.stock.change}</TableHead>
                    <TableHead className="px-4">{a.stock.reason}</TableHead>
                    <TableHead className="px-4">{a.common.notes}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productMovements.slice(0, 20).map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="px-4 text-muted-foreground whitespace-nowrap">
                        {formatDate(m.createdAt, locale)}
                      </TableCell>
                      <TableCell className="px-4">
                        {branchLabel(m.branchId ?? DEFAULT_BRANCH_ID, m.branchId ?? "", locale)}
                      </TableCell>
                      <TableCell className="px-4 tabular-nums">EU {fmtSize(m.size)}</TableCell>
                      <TableCell className="px-4">
                        <span
                          dir="ltr"
                          className={cn(
                            "font-bold tabular-nums",
                            m.delta > 0 ? "text-success" : "text-destructive",
                          )}
                        >
                          {m.delta > 0 ? `+${m.delta}` : m.delta}
                        </span>
                      </TableCell>
                      <TableCell className="px-4">{a.stock.reasons[m.reason]}</TableCell>
                      <TableCell className="px-4 text-muted-foreground">
                        {m.note || "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="returns">
          <Panel>
            {productReturns.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                {a.products.noActivity}
              </div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="bg-muted/40">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="px-4">{a.common.date}</TableHead>
                    <TableHead className="px-4">{a.returns.type}</TableHead>
                    <TableHead className="px-4">{a.returns.order}</TableHead>
                    <TableHead className="px-4">{a.returns.size}</TableHead>
                    <TableHead className="px-4">{a.returns.reason}</TableHead>
                    <TableHead className="px-4">{a.common.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productReturns.map((r) => {
                    const order = orderById.get(r.orderId);
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="px-4 text-muted-foreground whitespace-nowrap">
                          {formatDate(r.createdAt, locale)}
                        </TableCell>
                        <TableCell className="px-4 font-semibold">
                          {a.returns.types[r.type]}
                        </TableCell>
                        <TableCell className="px-4 font-mono">
                          {order ? `#${order.number}` : "—"}
                        </TableCell>
                        <TableCell className="px-4 tabular-nums">
                          EU {fmtSize(r.size)}
                          {r.newSize != null && ` → EU ${fmtSize(r.newSize)}`}
                        </TableCell>
                        <TableCell className="px-4">{a.returns.reasons[r.reason]}</TableCell>
                        <TableCell className="px-4">
                          <StatusBadge tone={returnStatusTone[r.status]}>
                            {a.returns.statuses[r.status]}
                          </StatusBadge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </Panel>
        </TabsContent>
      </Tabs>

      {/* Lightbox Image Dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="border-b px-4 py-3 pe-12">
            <DialogTitle className="text-sm font-semibold">
              {product.name} · {filledSlots.indexOf(safePhotoIdx) + 1} / {filledSlots.length}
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
          logActivity({ module: "products", action: "delete", target: product.name, targetId: product.slug });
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
      <dd className={cn("text-end", strong ? "font-semibold text-foreground" : "text-foreground")}>
        {value}
      </dd>
    </div>
  );
}
