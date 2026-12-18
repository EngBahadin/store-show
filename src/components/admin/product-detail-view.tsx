"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  History,
  ImagePlus,
  Info,
  Pencil,
  Play,
  Plus,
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

import { ColorDot, ColorTag } from "@/components/admin/color-picker";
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
  isNewArrival,
  lastUpdated,
  productGallerySlots,
  productImage,
  type Gender,
  type Product,
  type ProductColor,
} from "@/data/products";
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
import {
  orderStatusTone,
  returnStatusTone,
  saleStatusTone,
} from "@/lib/admin/tones";
import type {
  ActivityChange,
  ActivityEntry,
  StockMovement,
} from "@/lib/admin/types";
import { colorName, colorsOf } from "@/lib/colors";
import { discountPercent, formatNumber } from "@/lib/format";
import { localeMeta, locales, type Locale } from "@/lib/i18n/config";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { productPath, variantsOf } from "@/lib/store/variants";
import { cn } from "@/lib/utils";

/** Log lines shown at first, and added by each "Show more". */
const LOG_PAGE = 50;

/** One line of the Log tab: a saved change from the activity log, or a stock movement. */
type LogItem =
  | { kind: "activity"; id: string; createdAt: string; slug: string; entry: ActivityEntry }
  | { kind: "stock"; id: string; createdAt: string; slug: string; movement: StockMovement };

export function ProductDetailView({ product }: { product: Product }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { products: catalogue, deleteProduct } = useSeller();
  const { labelOf } = useCategories();
  const { nameOf } = useBrands();
  const { items: activity } = useActivity();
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
  /** Sub-tab of the Sold tab: online orders or in-store (register) sales. */
  const [soldTab, setSoldTab] = useState<"orders" | "sales">("orders");
  /** The Log line opened in the details dialog. */
  const [openLog, setOpenLog] = useState<LogItem | null>(null);
  /** Which lines the Log tab lists: everything, product edits only, or stock changes only. */
  const [logKind, setLogKind] = useState<"all" | "updates" | "stock">("all");
  /** How many Log lines are shown; "Show more" adds another page. */
  const [logLimit, setLogLimit] = useState(LOG_PAGE);
  /** EU size picked in Specifications; the color chips then show that size's pairs. */
  const [specSize, setSpecSize] = useState<number | null>(null);
  /** Color card picked in Specifications (a variant id); the size list then shows that color's pairs. */
  const [specColor, setSpecColor] = useState<string | null>(null);

  const safePhotoIdx = slots[activePhoto] ? activePhoto : 0;
  const activeSrc = slots[safePhotoIdx] ?? productImage(product);
  const editHref = `${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`;

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");
  // Its own page, or — for a color added here — the page of the same shoe with this color selected.
  const storefrontPath = productPath(product, catalogue);

  const brandName = nameOf(product.brand);
  const categoryName = labelOf(product.category, locale);
  const onSale = Boolean(
    product.compareAt && product.compareAt > product.price && product.price > 0,
  );
  const discount = onSale
    ? discountPercent(product.price, product.compareAt!)
    : null;
  const savings = onSale ? product.compareAt! - product.price : 0;
  const isNew = isNewArrival(product);

  const totalPairs = totalOf(product);
  const stockValue = product.price > 0 ? totalPairs * product.price : 0;
  const colors = colorsOf(product);
  /** Every color of this shoe — its own colors and the products sharing its name — each with its photo. */
  const colorVariants = useMemo(
    () => variantsOf(product, catalogue),
    [product, catalogue],
  );
  const showColorVariants =
    colorVariants.length > 1 || colorVariants.some((v) => v.color);
  const specVariant = colorVariants.find((v) => v.id === specColor) ?? null;
  /** The product and color the size list counts: the picked color card, or this whole product. */
  const sizeProduct = specVariant?.product ?? product;
  const sizeColor = specVariant?.color?.id;
  /** Slugs of every color product of this shoe: the history tabs cover them all. */
  const shoeSlugs = useMemo(
    () => new Set(colorVariants.map((v) => v.product.slug)),
    [colorVariants],
  );
  const productBySlug = useMemo(
    () => new Map(colorVariants.map((v) => [v.product.slug, v.product])),
    [colorVariants],
  );
  /** The color a history line is for: its own, or the color of a single-color product. */
  const lineColor = (slug: string, color?: ProductColor) => {
    if (color) return color;
    const own = colorsOf(productBySlug.get(slug) ?? product);
    return own.length === 1 ? own[0] : undefined;
  };
  /** The color product (variant) a history line belongs to. */
  const variantIdOf = (slug: string, color?: ProductColor) => {
    const c = lineColor(slug, color);
    return (
      colorVariants.find(
        (v) => v.product.slug === slug && (!v.color || v.color.id === c?.id),
      ) ?? colorVariants.find((v) => v.product.slug === slug)
    )?.id;
  };
  const lineImage = (slug: string) =>
    productImage(productBySlug.get(slug) ?? product);
  /** Variant id picked in the history color filter; null = every color. */
  const [activityColor, setActivityColor] = useState<string | null>(null);
  const inActivityColor = (slug: string, color?: ProductColor) =>
    activityColor === null || variantIdOf(slug, color) === activityColor;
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

  // History of every color product of the shoe, newest first.
  const shoeOrderLines = useMemo(() => {
    return orders
      .flatMap((order) =>
        order.items
          .map((item, idx) => ({ key: `${order.id}-${idx}`, order, item }))
          .filter(({ item }) => shoeSlugs.has(item.slug)),
      )
      .sort((x, y) => y.order.createdAt.localeCompare(x.order.createdAt));
  }, [orders, shoeSlugs]);

  const shoeSaleLines = useMemo(() => {
    return sales
      .flatMap((sale) =>
        sale.items
          .map((item, idx) => ({ key: `${sale.id}-${idx}`, sale, item }))
          .filter(({ item }) => shoeSlugs.has(item.slug)),
      )
      .sort((x, y) => y.sale.createdAt.localeCompare(x.sale.createdAt));
  }, [sales, shoeSlugs]);

  const shoeMovements = useMemo(
    () => movements.filter((m) => shoeSlugs.has(m.slug)),
    [movements, shoeSlugs],
  );

  /** Edits saved on any color product of the shoe (stock changes come from the movements instead). */
  const shoeActivity = useMemo(
    () =>
      activity.filter(
        (e) =>
          (e.module === "products" || e.module === "stock") &&
          e.action !== "stock" &&
          e.targetId != null &&
          shoeSlugs.has(e.targetId),
      ),
    [activity, shoeSlugs],
  );

  const shoeLog = useMemo<LogItem[]>(
    () =>
      [
        ...shoeActivity.map(
          (entry): LogItem => ({
            kind: "activity",
            id: entry.id,
            createdAt: entry.createdAt,
            slug: entry.targetId!,
            entry,
          }),
        ),
        ...shoeMovements.map(
          (movement): LogItem => ({
            kind: "stock",
            id: movement.id,
            createdAt: movement.createdAt,
            slug: movement.slug,
            movement,
          }),
        ),
      ].sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    [shoeActivity, shoeMovements],
  );

  /** Pairs and receipts of this product: orders (cancelled left out) and in-store sales (voided left out). */
  const ownSlug = product.slug;
  const soldStats = useMemo(() => {
    let orderPairs = 0;
    let orderCount = 0;
    for (const o of orders) {
      if (o.status === "cancelled") continue;
      const qty = o.items
        .filter((i) => i.slug === ownSlug)
        .reduce((sum, i) => sum + i.qty, 0);
      if (qty > 0) {
        orderPairs += qty;
        orderCount++;
      }
    }
    let salePairs = 0;
    let saleCount = 0;
    for (const s of sales) {
      if (s.status === "voided") continue;
      const qty = s.items
        .filter((i) => i.slug === ownSlug)
        .reduce((sum, i) => sum + i.qty, 0);
      if (qty > 0) {
        salePairs += qty;
        saleCount++;
      }
    }
    return { orderPairs, orderCount, salePairs, saleCount };
  }, [orders, sales, ownSlug]);

  const shoeReturns = useMemo(
    () =>
      returns
        .filter((r) => shoeSlugs.has(r.slug))
        .sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    [returns, shoeSlugs],
  );

  // Narrowed to the color picked above the list.
  const orderLines = shoeOrderLines.filter(({ item }) =>
    inActivityColor(item.slug, item.color),
  );
  const saleLines = shoeSaleLines.filter(({ item }) =>
    inActivityColor(item.slug, item.color),
  );
  /** Stock lines follow the picked color; a product edit shows for every color of its product. */
  const inLogColor = (l: LogItem) =>
    l.kind === "stock"
      ? inActivityColor(l.slug, l.movement.color)
      : activityColor === null ||
        colorVariants.find((v) => v.id === activityColor)?.product.slug ===
          l.slug;
  const logInColor = shoeLog.filter(inLogColor);
  const logCounts = {
    all: logInColor.length,
    updates: logInColor.filter((l) => l.kind === "activity").length,
    stock: logInColor.filter((l) => l.kind === "stock").length,
  };
  const logLines = logInColor.filter(
    (l) =>
      logKind === "all" ||
      (logKind === "stock" ? l.kind === "stock" : l.kind === "activity"),
  );
  const productReturns = shoeReturns.filter((r) =>
    inActivityColor(r.slug, r.color),
  );

  /** How many lines of the open history tab each color product has. */
  const activityCountByVariant = (() => {
    const keys: { slug: string; color?: ProductColor }[] =
      activeTab === "sold"
        ? soldTab === "orders"
          ? shoeOrderLines.map((l) => l.item)
          : shoeSaleLines.map((l) => l.item)
        : activeTab === "returns"
          ? shoeReturns
          : [];
    const counts = new Map<string, number>();
    const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const k of keys) {
      const id = variantIdOf(k.slug, k.color);
      if (id) bump(id);
    }
    if (activeTab === "log") {
      const shown = shoeLog.filter(
        (l) =>
          logKind === "all" ||
          (logKind === "stock" ? l.kind === "stock" : l.kind === "activity"),
      );
      for (const l of shown) {
        if (l.kind === "stock") {
          const id = variantIdOf(l.slug, l.movement.color);
          if (id) bump(id);
        } else {
          // A product edit counts for each color of that product.
          for (const v of colorVariants) if (v.product.slug === l.slug) bump(v.id);
        }
      }
      return { counts, total: shown.length };
    }
    return { counts, total: keys.length };
  })();

  const tabs = [
    { id: "info", label: a.products.infoTab, icon: Info, count: null },
    {
      id: "sold",
      label: a.products.soldTab,
      icon: ShoppingBag,
      count: orderLines.length + saleLines.length,
    },
    {
      id: "log",
      label: a.products.logTab,
      icon: History,
      count: logInColor.length,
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

  /** The plain-text details of an activity line (its note, or "old -> new"). */
  const activityText = (entry: ActivityEntry) => {
    const detail = describeActivity(entry, a);
    if (detail == null) return null;
    if (typeof detail === "string") return detail;
    return `${detail.label ? `${detail.label}: ` : ""}${detail.from} → ${detail.to}`;
  };

  /** Label of an edited product field in the log dialog. */
  const changeFieldLabel = (field: string) =>
    (
      ({
        name: a.products.name,
        code: a.products.code,
        price: a.products.price,
        compareAt: a.products.compareAt,
        brand: a.products.brand,
        category: a.products.category,
        gender: a.products.gender,
        colorway: a.products.colorway,
        description: a.products.description,
        videoUrl: a.products.videoUrl,
        featured: a.products.featured,
        image: a.products.mainImage,
        images: a.products.galleryPhotos,
        sizes: a.products.sizes,
        colors: a.colors.title,
      }) as Record<string, string>
    )[field] ?? field;

  /** One side of an edited field, translated and formatted for the log dialog. */
  const changeValue = (change: ActivityChange, side: "from" | "to") => {
    const v = change[side];
    switch (change.field) {
      case "price":
        return Number(v) > 0 ? price(Number(v)) : a.products.askPrice;
      case "compareAt":
        return v && Number(v) > 0 ? price(Number(v)) : "—";
      case "brand":
        return nameOf(v as Product["brand"]);
      case "category":
        return labelOf(v as Product["category"], locale);
      case "gender":
        return a.products.genders[v as Gender] ?? v;
      case "featured":
        return v === "true" ? a.common.yes : a.common.no;
      default:
        return v || "—";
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
          title={
            <span className="inline-flex items-center gap-2">
              {product.featured && (
                <Star
                  className="size-5 shrink-0 fill-amber-500 text-amber-500"
                  aria-label={a.products.featured}
                />
              )}
              {product.name}
            </span>
          }
          subtitle={a.products.viewSubtitle}
          actions={
            <>
              {storefrontPath && (
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      href={href(storefrontPath)}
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
                >
                  <Trash2 data-icon="inline-start" />
                  {a.common.delete}
                </Button>
              )}
            </>
          }
        />

        {isNew && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Badge variant="outline" className="gap-1 border-primary/30">
              <Sparkles className="size-3" />
              {a.products.newArrival}
            </Badge>
          </div>
        )}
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
                  className="group relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-lg border bg-card cursor-zoom-in lg:max-w-none"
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
                        "flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed bg-card text-muted-foreground/60";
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
                          "relative aspect-square overflow-hidden rounded-lg border bg-card transition-all cursor-pointer",
                          idx === safePhotoIdx
                            ? "border-primary"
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
                        {onSale && (
                          <span className="text-muted-foreground line-through tabular-nums">
                            {price(product.compareAt!)}
                          </span>
                        )}
                        <span className="text-base font-extrabold tabular-nums">
                          {product.price > 0
                            ? price(product.price)
                            : a.products.askPrice}
                        </span>
                        {discount !== null && (
                          <Badge className="h-4.5 bg-red-600 px-1.5 text-[10px] text-white tabular-nums">
                            -{discount}%
                          </Badge>
                        )}
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.compareAt}
                    value={
                      <span className="font-semibold tabular-nums">
                        {onSale
                          ? price(product.compareAt!)
                          : product.price > 0
                            ? price(product.price)
                            : "—"}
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
                  <SpecRow
                    label={a.products.stockValue}
                    value={
                      <span className="font-semibold tabular-nums">
                        {product.price > 0 ? price(stockValue) : "—"}
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.code}
                    value={
                      <button
                        type="button"
                        onClick={() => void copyValue(product.code)}
                        title={a.common.copy}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 font-mono text-xs font-semibold transition-colors hover:bg-muted"
                      >
                        {product.code}
                        <Copy className="size-3 text-muted-foreground" />
                      </button>
                    }
                  />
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
                    label={a.products.totalUnits}
                    value={
                      <span className="font-semibold tabular-nums">
                        {formatNumber(totalPairs)} {a.common.pairs}
                      </span>
                    }
                  />
                  <SpecRow
                    label={a.products.ordersHistory}
                    value={
                      <SoldValue
                        pairs={soldStats.orderPairs}
                        pairsLabel={a.common.pairs}
                        detail={a.products.ordersCount.replace(
                          "{count}",
                          String(soldStats.orderCount),
                        )}
                      />
                    }
                  />
                  <SpecRow
                    label={a.products.salesHistory}
                    value={
                      <SoldValue
                        pairs={soldStats.salePairs}
                        pairsLabel={a.common.pairs}
                        detail={a.products.salesCount.replace(
                          "{count}",
                          String(soldStats.saleCount),
                        )}
                      />
                    }
                  />
                  <SpecRow
                    label={a.products.totalSold}
                    value={
                      <span className="font-extrabold tabular-nums">
                        {formatNumber(
                          soldStats.orderPairs + soldStats.salePairs,
                        )}{" "}
                        <span className="font-normal text-muted-foreground">
                          {a.common.pairs}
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
                    label={a.products.lastUpdate}
                    value={formatDateTime(lastUpdated(product), locale)}
                  />
                  {showColorVariants && (
                    <div className="sm:col-span-2 flex flex-col gap-1.5 pt-1">
                      <dt className="text-muted-foreground">
                        {a.colors.title}
                        <span className="ms-1.5 tabular-nums">
                          ({colorVariants.length})
                        </span>
                        {specSize !== null && (
                          <span className="ms-1.5 font-semibold text-foreground tabular-nums">
                            · EU {fmtSize(specSize)}
                          </span>
                        )}
                        {specVariant &&
                          specVariant.product.slug !== product.slug && (
                            <Link
                              href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(specVariant.product.slug)}`}
                              className="ms-2 inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                            >
                              {a.products.viewProduct}
                              <ChevronRight className="size-3 rtl:rotate-180" />
                            </Link>
                          )}
                      </dt>
                      <dd className="flex flex-wrap gap-1.5">
                        {colorVariants.map((v) => {
                          const pairs =
                            specSize !== null
                              ? v.product.sizes.includes(specSize)
                                ? qtyOf(v.product, specSize, v.color?.id)
                                : 0
                              : totalOf(v.product, v.color?.id);
                          const name = v.color
                            ? colorName(v.color, locale)
                            : v.product.colorway[locale] || v.product.name;
                          const tile = (
                            <>
                              <span className="relative size-9 shrink-0 overflow-hidden rounded-md border bg-card">
                                <Image
                                  src={productImage(v.product)}
                                  alt={name}
                                  fill
                                  sizes="36px"
                                  className={cn(
                                    "object-contain p-0.5",
                                    pairs === 0 && "opacity-50 grayscale",
                                  )}
                                />
                              </span>
                              <span className="flex min-w-0 flex-col leading-tight">
                                <span className="flex min-w-0 max-w-28 items-center gap-1 text-[11px] font-medium">
                                  {v.color ? (
                                    <ColorTag
                                      color={v.color}
                                      className="min-w-0"
                                    />
                                  ) : (
                                    <span className="truncate">{name}</span>
                                  )}
                                </span>
                                <span className="text-[10px] tabular-nums text-muted-foreground">
                                  {pairs} {a.common.pairs}
                                </span>
                              </span>
                            </>
                          );
                          const selected = specColor === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setSpecColor(selected ? null : v.id)
                              }
                              aria-pressed={selected}
                              title={name}
                              className={cn(
                                "inline-flex cursor-pointer items-center gap-2 rounded-lg border p-1 pe-2.5 text-start transition-colors",
                                selected
                                  ? "border-primary bg-primary/5"
                                  : "border-border hover:border-foreground/40 hover:bg-muted/40",
                                pairs === 0 && !selected && "border-dashed",
                              )}
                            >
                              {tile}
                            </button>
                          );
                        })}
                      </dd>
                    </div>
                  )}
                  <div className="sm:col-span-2 flex flex-col gap-1.5 pt-1">
                    <dt className="text-muted-foreground">
                      {colors.length > 0 || specVariant
                        ? a.colors.bySize
                        : a.products.sizes}
                      {specVariant?.color && (
                        <span className="ms-1.5 inline-flex align-middle font-semibold text-foreground">
                          <ColorTag color={specVariant.color} />
                        </span>
                      )}
                      <span className="ms-1.5 tabular-nums">
                        ({formatNumber(totalOf(sizeProduct, sizeColor))}{" "}
                        {a.common.pairs})
                      </span>
                    </dt>
                    <dd className="flex flex-wrap gap-1">
                      {sizeProduct.sizes.map((size) => {
                        const qty = qtyOf(sizeProduct, size, sizeColor);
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
                                  : "bg-card font-semibold hover:border-foreground/40",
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

      {/* Activity tabs: sold (orders / in-store sales), log and returns */}
      {activeTab !== "info" && (
        <Card className="gap-0 overflow-hidden py-0">
          {activeTab === "sold" && (
            <SubTabs
              value={soldTab}
              onChange={setSoldTab}
              items={[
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
              ]}
            />
          )}
          {activeTab === "log" && (
            <SubTabs
              value={logKind}
              onChange={(k) => {
                setLogKind(k);
                setLogLimit(LOG_PAGE);
              }}
              items={[
                {
                  id: "all",
                  label: a.common.all,
                  icon: History,
                  count: logCounts.all,
                },
                {
                  id: "updates",
                  label: a.products.logUpdates,
                  icon: Pencil,
                  count: logCounts.updates,
                },
                {
                  id: "stock",
                  label: a.products.logStock,
                  icon: Boxes,
                  count: logCounts.stock,
                },
              ]}
            />
          )}
          {showColorVariants && (
            <div className="flex gap-2 overflow-x-auto scrollbar-none border-b bg-card p-3">
              <ColorFilterChip
                active={activityColor === null}
                onClick={() => setActivityColor(null)}
                label={a.colors.allColors}
                count={activityCountByVariant.total}
              />
              {colorVariants.map((v) => (
                <ColorFilterChip
                  key={v.id}
                  active={activityColor === v.id}
                  onClick={() =>
                    setActivityColor(activityColor === v.id ? null : v.id)
                  }
                  image={productImage(v.product)}
                  color={v.color ?? undefined}
                  label={
                    v.color
                      ? colorName(v.color, locale)
                      : v.product.colorway[locale] || v.product.name
                  }
                  current={v.product.slug === product.slug}
                  count={activityCountByVariant.counts.get(v.id) ?? 0}
                />
              ))}
            </div>
          )}
          <div>
            {activeTab === "sold" &&
              soldTab === "orders" &&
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
                        image={lineImage(item.slug)}
                        color={lineColor(item.slug, item.color)}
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
                          variant(item.size),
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

            {activeTab === "sold" &&
              soldTab === "sales" &&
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
                      image={lineImage(item.slug)}
                      color={lineColor(item.slug, item.color)}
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
                        variant(item.size),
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

            {activeTab === "log" &&
              (logLines.length === 0 ? (
                <ActivityEmpty icon={History} text={a.products.noActivity} />
              ) : (
                <ul className="divide-y">
                  {logLines.slice(0, logLimit).map((l) =>
                    l.kind === "stock" ? (
                      <ActivityRow
                        key={l.id}
                        onClick={() => setOpenLog(l)}
                        image={lineImage(l.slug)}
                        color={lineColor(l.slug, l.movement.color)}
                        title={
                          <span className="inline-flex items-center gap-1.5">
                            <Boxes className="size-3.5 text-muted-foreground" />
                            {a.stock.reasons[l.movement.reason]}
                          </span>
                        }
                        meta={[
                          formatDateTime(l.createdAt, locale),
                          l.movement.staffName,
                          l.movement.note || null,
                        ]}
                        details={
                          <ChangeChip
                            label={variant(l.movement.size)}
                            from={
                              l.movement.before != null
                                ? `${l.movement.before} ${a.common.pairs}`
                                : null
                            }
                            to={
                              l.movement.after != null
                                ? `${l.movement.after} ${a.common.pairs}`
                                : `${l.movement.delta > 0 ? "+" : ""}${l.movement.delta} ${a.common.pairs}`
                            }
                          />
                        }
                        amount={<StockDelta delta={l.movement.delta} />}
                      />
                    ) : (
                      <ActivityRow
                        key={l.id}
                        onClick={() => setOpenLog(l)}
                        image={lineImage(l.slug)}
                        title={
                          <span className="inline-flex items-center gap-1.5">
                            <LogActionIcon action={l.entry.action} />
                            {a.activity.actions[l.entry.action]}
                            {l.entry.changes && l.entry.changes.length > 0 && (
                              <Badge
                                variant="secondary"
                                className="h-4.5 px-1.5 text-[10px] tabular-nums"
                              >
                                {l.entry.changes.length}
                              </Badge>
                            )}
                          </span>
                        }
                        meta={[
                          formatDateTime(l.createdAt, locale),
                          l.entry.staffName,
                          l.entry.changes?.length ? null : activityText(l.entry),
                        ]}
                        details={
                          l.entry.changes?.length ? (
                            <>
                              {l.entry.changes.map((c) => (
                                <ChangeChip
                                  key={c.field}
                                  label={changeFieldLabel(c.field)}
                                  from={
                                    c.field === "image"
                                      ? null
                                      : changeValue(c, "from")
                                  }
                                  to={
                                    c.field === "image"
                                      ? a.products.replaced
                                      : changeValue(c, "to")
                                  }
                                />
                              ))}
                            </>
                          ) : undefined
                        }
                      />
                    ),
                  )}
                  {logLines.length > logLimit && (
                    <li className="p-2 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setLogLimit((n) => n + LOG_PAGE)}
                      >
                        {a.products.showMore}
                        <span className="tabular-nums text-muted-foreground">
                          ({logLines.length - logLimit})
                        </span>
                      </Button>
                    </li>
                  )}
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
                        image={lineImage(r.slug)}
                        color={lineColor(r.slug, r.color)}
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
                          `${variant(r.size)}${r.newSize != null ? ` → ${variant(r.newSize, r.newColor && r.newColor.id !== lineColor(r.slug, r.color)?.id ? r.newColor : undefined)}` : ""}`,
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

      {/* Log line details: what a save changed, or one stock movement */}
      <Dialog
        open={openLog !== null}
        onOpenChange={(open) => !open && setOpenLog(null)}
      >
        <DialogContent className="sm:max-w-lg">
          {openLog && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base font-semibold">
                  {openLog.kind === "stock" ? (
                    <>
                      <Boxes className="size-4 text-muted-foreground" />
                      {a.products.stockMovement}
                    </>
                  ) : (
                    <>
                      <LogActionIcon action={openLog.entry.action} />
                      {a.activity.actions[openLog.entry.action]}
                    </>
                  )}
                </DialogTitle>
              </DialogHeader>
              <dl className="grid grid-cols-1 gap-y-2.5 text-xs">
                <SpecRow
                  label={a.activity.when}
                  value={
                    <span dir="ltr" className="tabular-nums">
                      {formatDateTime(openLog.createdAt, locale)}
                    </span>
                  }
                />
                <SpecRow
                  label={a.activity.record}
                  value={
                    productBySlug.get(openLog.slug)?.name ??
                    (openLog.kind === "activity"
                      ? openLog.entry.target
                      : product.name)
                  }
                  strong
                />
                {openLog.kind === "stock" ? (
                  <>
                    <SpecRow
                      label={a.stock.reason}
                      value={a.stock.reasons[openLog.movement.reason]}
                      strong
                    />
                    <SpecRow
                      label={a.stock.size}
                      value={`EU ${fmtSize(openLog.movement.size)}`}
                    />
                    {lineColor(openLog.slug, openLog.movement.color) && (
                      <SpecRow
                        label={a.colors.title}
                        value={
                          <ColorTag
                            color={
                              lineColor(openLog.slug, openLog.movement.color)!
                            }
                          />
                        }
                      />
                    )}
                    <SpecRow
                      label={a.stock.change}
                      value={<StockDelta delta={openLog.movement.delta} />}
                    />
                    {openLog.movement.before != null &&
                      openLog.movement.after != null && (
                        <SpecRow
                          label={a.stock.onHand}
                          value={
                            <span dir="ltr" className="tabular-nums">
                              <span className="text-muted-foreground line-through">
                                {openLog.movement.before}
                              </span>{" "}
                              → <strong>{openLog.movement.after}</strong>{" "}
                              {a.common.pairs}
                            </span>
                          }
                        />
                      )}
                    {openLog.movement.staffName && (
                      <SpecRow
                        label={a.activity.who}
                        value={openLog.movement.staffName}
                        strong
                      />
                    )}
                    {openLog.movement.note && (
                      <SpecRow
                        label={a.common.notes}
                        value={openLog.movement.note}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <SpecRow
                      label={a.activity.who}
                      value={openLog.entry.staffName}
                      strong
                    />
                    <SpecRow
                      label={a.activity.section}
                      value={a.nav[openLog.entry.module]}
                    />
                    {activityText(openLog.entry) && (
                      <SpecRow
                        label={a.activity.details}
                        value={activityText(openLog.entry)}
                      />
                    )}
                  </>
                )}
              </dl>
              {openLog.kind === "activity" &&
                openLog.entry.action === "update" &&
                (openLog.entry.changes?.length ? (
                  <div className="overflow-hidden rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-start font-medium">
                            {a.products.field}
                          </th>
                          <th className="px-3 py-2 text-start font-medium">
                            {a.products.before}
                          </th>
                          <th className="px-3 py-2 text-start font-medium">
                            {a.products.after}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {openLog.entry.changes.map((c) => (
                          <tr key={c.field} className="align-top">
                            <td className="px-3 py-2 font-medium whitespace-nowrap">
                              {changeFieldLabel(c.field)}
                            </td>
                            {c.field === "image" ? (
                              <td
                                colSpan={2}
                                className="px-3 py-2 text-muted-foreground"
                              >
                                {a.products.replaced}
                              </td>
                            ) : (
                              <>
                                <td className="max-w-40 px-3 py-2 break-words text-muted-foreground line-through decoration-muted-foreground/50">
                                  {changeValue(c, "from")}
                                </td>
                                <td className="max-w-40 px-3 py-2 break-words font-semibold">
                                  {changeValue(c, "to")}
                                </td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                    {a.products.noChangeDetails}
                  </p>
                ))}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Lightbox Image Dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="border-b px-4 py-3 pe-12">
            <DialogTitle className="text-sm font-semibold">
              {product.name} · {filledSlots.indexOf(safePhotoIdx) + 1} /{" "}
              {filledSlots.length}
            </DialogTitle>
          </DialogHeader>
          <div className="relative aspect-square max-h-[72vh] w-full bg-card">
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

/** Pairs sold through one channel, with how many receipts they came on. */
function SoldValue({
  pairs,
  pairsLabel,
  detail,
}: {
  pairs: number;
  pairsLabel: string;
  detail: string;
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5">
      <span className="font-semibold tabular-nums">
        {formatNumber(pairs)}{" "}
        <span className="font-normal text-muted-foreground">{pairsLabel}</span>
      </span>
      <span className="text-[11px] text-muted-foreground tabular-nums">
        ({detail})
      </span>
    </span>
  );
}

/** A signed pair count: green when stock came in. */
function StockDelta({ delta }: { delta: number }) {
  return (
    <span
      dir="ltr"
      className={cn(
        "font-bold tabular-nums",
        delta > 0 ? "text-success" : "text-muted-foreground",
      )}
    >
      {delta > 0 ? `+${delta}` : delta}
    </span>
  );
}

/** Second-level tabs inside a history tab, styled like the page's main tabs. */
function SubTabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (value: T) => void;
  items: { id: T; label: string; icon: LucideIcon; count: number }[];
}) {
  return (
    <div className="overflow-x-auto scrollbar-none border-b bg-card px-3">
      <Tabs
        value={value}
        onValueChange={(v) => {
          const hit = items.find((i) => i.id === v);
          if (hit) onChange(hit.id);
        }}
      >
        <TabsList variant="line" className="h-10! gap-1 p-0">
          {items.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="group/tab h-full flex-none gap-1.5 px-2.5 text-xs"
            >
              <tab.icon className="size-3.5" />
              {tab.label}
              <Badge
                variant="secondary"
                className="h-5 px-1.5 text-[10px] tabular-nums group-data-active/tab:bg-primary group-data-active/tab:text-primary-foreground"
              >
                {tab.count}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}

/** One edited value in a Log line: "Price: 100 → 120", the old value struck through. */
function ChangeChip({
  label,
  from,
  to,
}: {
  label: string;
  from: string | null;
  to: string | null;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border bg-muted/40 px-1.5 py-0.5 text-[11px]">
      <span className="shrink-0 text-muted-foreground">{label}:</span>
      {from != null && (
        <>
          <span className="max-w-40 truncate text-muted-foreground line-through decoration-muted-foreground/60">
            {from}
          </span>
          <span className="text-muted-foreground rtl:-scale-x-100">→</span>
        </>
      )}
      {to != null && (
        <span className="max-w-40 truncate font-semibold text-foreground">
          {to}
        </span>
      )}
    </span>
  );
}

/** The icon of a logged action: created, edited, deleted... */
function LogActionIcon({ action }: { action: ActivityEntry["action"] }) {
  const Icon =
    action === "create" ? Plus : action === "delete" ? Trash2 : Pencil;
  return <Icon className="size-3.5 text-muted-foreground" />;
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

/** A color to narrow the history tabs to: its photo, swatch, name and how many lines it has. */
function ColorFilterChip({
  active,
  onClick,
  label,
  count,
  image,
  color,
  current,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  image?: string;
  color?: ProductColor;
  current?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border bg-card pe-2.5 text-xs font-medium transition-colors",
        image ? "ps-1" : "ps-2.5",
        active
          ? "border-primary ring-2 ring-primary/20"
          : "hover:border-foreground/40",
        count === 0 && !active && "opacity-60",
      )}
    >
      {image && (
        <span className="relative size-9 shrink-0 overflow-hidden rounded-md border bg-card">
          <Image
            src={image}
            alt=""
            fill
            sizes="36px"
            className="object-contain p-0.5"
          />
          {current && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
          )}
        </span>
      )}
      {color && <ColorDot color={color} />}
      <span className="max-w-28 truncate">{label}</span>
      <Badge
        variant={active ? "default" : "secondary"}
        className="h-4.5 px-1.5 text-[10px] tabular-nums"
      >
        {count}
      </Badge>
    </button>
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
      <span className="flex size-10 items-center justify-center rounded-full border bg-card text-muted-foreground">
        <Icon className="size-4.5" />
      </span>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

/** One line of the activity list: the color's photo, what happened, when and for which size, and its amount/status. */
function ActivityRow({
  image,
  color,
  title,
  meta,
  amount,
  status,
  href,
  onClick,
  details,
}: {
  image: string;
  color?: ProductColor;
  title: React.ReactNode;
  meta: (string | null | undefined)[];
  amount?: React.ReactNode;
  status?: React.ReactNode;
  href?: string;
  /** Opens the line's details; the row becomes a button. */
  onClick?: () => void;
  /** Shown under the meta line, e.g. the edited fields with their old and new values. */
  details?: React.ReactNode;
}) {
  const body = (
    <>
      <span className="relative size-11 shrink-0 rounded-lg border bg-card">
        <Image
          src={image}
          alt=""
          fill
          sizes="44px"
          className="rounded-lg object-contain p-1"
        />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2 text-xs font-bold">
          {title}
          {color && (
            <Badge
              variant="outline"
              className="h-5 max-w-36 shrink-0 gap-1 px-1.5 text-[10px] font-medium"
            >
              <ColorTag color={color} />
            </Badge>
          )}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
          {meta.filter(Boolean).join(" · ")}
        </div>
        {details && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">{details}</div>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {amount != null && (
          <span className="text-xs font-bold tabular-nums">{amount}</span>
        )}
        {status}
      </div>
      {(href || onClick) && (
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
      ) : onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-muted/50"
        >
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-3 px-4 py-3">{body}</div>
      )}
    </li>
  );
}
