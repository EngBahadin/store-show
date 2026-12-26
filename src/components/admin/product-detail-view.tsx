"use client";

import {
  ArrowLeftRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  History,
  ImagePlus,
  Maximize2,
  Pencil,
  Play,
  Plus,
  ReceiptText,
  ShoppingBag,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { ColorDot, ColorTag } from "@/components/admin/color-picker";
import {
  adminTabsBadgeClass,
  adminTabsListClass,
  adminTabsTriggerClass,
  ConfirmDialog,
  StatusBadge,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  lastUpdated,
  productCondition,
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
import { catalogueCopy } from "@/lib/store/catalogue-copy";
import { useStoreSettings } from "@/lib/store/store-settings";
import { variantPhoto, variantsOf, type Variant } from "@/lib/store/variants";
import { cn } from "@/lib/utils";

/** Log lines shown at first, and added by each "Show more". */
const LOG_PAGE = 50;

/** One line of the Log tab: a saved change from the activity log, or a stock movement. */
type LogItem =
  | {
      kind: "activity";
      id: string;
      createdAt: string;
      slug: string;
      entry: ActivityEntry;
    }
  | {
      kind: "stock";
      id: string;
      createdAt: string;
      slug: string;
      movement: StockMovement;
    };

export function ProductDetailView({ product, initialColor }: { product: Product; initialColor?: string | null }) {
  const router = useRouter();
  const headerRef = useRef<HTMLElement>(null);
  const priceCardRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const priceCard = priceCardRef.current;
    if (!header || !priceCard) return;

    const updatePriceOffset = () => {
      priceCard.style.setProperty("--product-header-height", `${header.getBoundingClientRect().height}px`);
    };
    updatePriceOffset();
    const observer = new ResizeObserver(updatePriceOffset);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { settings } = useStoreSettings();
  const copy = catalogueCopy[locale];
  const condition = productCondition(product);
  const showCondition = condition === "used" ? settings.sellUsed :
    condition === "outlet" ? settings.sellOutlet : settings.sellUsed || settings.sellOutlet;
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

  const [specColor, setSpecColor] = useState<string | null>(
    initialColor ? `${product.slug}~${initialColor}` : null,
  );
  const colorPhoto = colorsOf(product).find((color) => `${product.slug}~${color.id}` === specColor)?.image?.trim();
  const slots = useMemo<(string | null)[]>(
    () => productGallerySlots(colorPhoto ? { slug: product.slug, image: colorPhoto } : product).map((slot) => slot.src),
    [product, colorPhoto],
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

  const safePhotoIdx = slots[activePhoto] ? activePhoto : 0;
  const activeSrc = slots[safePhotoIdx] ?? productImage(product);
  const editHref = `${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`;

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");

  const brandName = nameOf(product.brand);
  const categoryName = labelOf(product.category, locale);
  const onSale = Boolean(
    product.compareAt && product.compareAt > product.price && product.price > 0,
  );
  const discount = onSale
    ? discountPercent(product.price, product.compareAt!)
    : null;
  const savings = onSale ? product.compareAt! - product.price : 0;

  const totalPairs = totalOf(product);
  const stockValue = product.price > 0 ? totalPairs * product.price : 0;
  const pairLabel = (count: number) => count === 1 ? a.common.pair : a.common.pairs;
  /** Every color of this shoe — its own colors and the products sharing its name — each with its photo. */
  const colorVariants = useMemo(
    () => variantsOf(product, catalogue),
    [product, catalogue],
  );
  const showColorVariants =
    colorVariants.length > 1 || colorVariants.some((v) => v.color);
  const specVariant = colorVariants.find((v) => v.id === specColor) ?? null;
  const showColorPhotos = settings.colorDisplay === "photos" ||
    (settings.colorDisplay === "product" && product.colorPicker !== "swatches");
  const selectColor = (variant: Variant) => {
    if (variant.product.slug === product.slug) {
      setSpecColor(variant.id);
      setActivePhoto(0);
      return;
    }
    const query = new URLSearchParams({ slug: variant.product.slug });
    if (variant.color) query.set("color", variant.color.id);
    router.replace(`${href("/admin/products/view/")}?${query}`, { scroll: false });
  };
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
  const soldPairs = soldStats.orderPairs + soldStats.salePairs;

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
          for (const v of colorVariants)
            if (v.product.slug === l.slug) bump(v.id);
        }
      }
      return { counts, total: shown.length };
    }
    return { counts, total: keys.length };
  })();

  const tabs = [
    { id: "info", label: a.products.infoTab, count: 0 },
    {
      id: "sold",
      label: a.products.soldTab,
      count: orderLines.length + saleLines.length,
    },
    {
      id: "log",
      label: a.products.logTab,
      count: logInColor.length,
    },
    {
      id: "returns",
      label: a.products.returnsHistory,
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
        condition: copy.condition,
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
      case "condition":
        return copy.conditions[v as keyof typeof copy.conditions] ?? v;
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

  const canAddPhoto = canEdit && filledSlots.length < slots.length;
  // Code, category and gender sit under the title; orders and in-store sales
  // are the Sold tab and the "Total sold" figure, so they aren't repeated here.
  const specifications = [
    ...(showCondition ? [{ label: copy.condition, value: copy.conditions[condition] }] : []),
    { label: a.products.stockValue, value: product.price > 0 ? price(stockValue) : "—" },
    { label: a.products.popularity, value: `${product.popularity} / 100` },
    { label: a.products.addedAt, value: formatDate(product.addedAt, locale) },
    { label: a.products.lastUpdate, value: formatDateTime(lastUpdated(product), locale) },
  ];
  // The brand is shown only when the product's name doesn't already say it.
  const showBrand = !product.name.toLowerCase().includes(brandName.toLowerCase());

  return (
    <>
      <div className="flex">
        <BackLink fallback={href("/admin/products/")}>
          {a.products.backToProducts}
        </BackLink>
      </div>

      <header ref={headerRef} className="sticky top-14 z-10 border-b bg-background py-2.5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 space-y-1">
            <h1 className="flex min-w-0 items-center gap-2 font-heading text-xl font-bold tracking-tight sm:text-2xl">
              {product.featured && (
                <Star
                  className="size-5 shrink-0 fill-amber-500 text-amber-500"
                  aria-label={a.products.featured}
                />
              )}
              <span className="min-w-0 break-words">{product.name}</span>
            </h1>
            {/* Code (click to copy), then brand when the name lacks it, category and gender. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => void copyValue(product.code)}
                title={a.common.copy}
                aria-label={`${a.products.code}: ${product.code}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <bdi>{product.code}</bdi>
                <Copy className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              </button>
              {showBrand && (
                <>
                  <span aria-hidden>·</span>
                  <span>{brandName}</span>
                </>
              )}
              <span aria-hidden>·</span>
              <span>{categoryName}</span>
              <span aria-hidden>·</span>
              <span>{a.products.genders[product.gender]}</span>
            </div>
          </div>
          {(canEdit || canDelete) && (
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && (
                <Button size="lg" nativeButton={false} render={<Link href={editHref} />}>
                  <Pencil data-icon="inline-start" />
                  {a.products.edit}
                </Button>
              )}
              {canDelete && (
                <Button
                  size="lg"
                  variant="destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 data-icon="inline-start" />
                  {a.common.delete}
                </Button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Price, stock and sold: above both columns, pinned under the title while scrolling. */}
      <div
        ref={priceCardRef}
        className="sticky top-[calc(3.5rem+var(--product-header-height,0px))] z-[9] min-w-0 bg-background py-1"
      >
        <dl className="grid min-w-0 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)] overflow-hidden rounded-lg border bg-muted/60">
          <div className="min-w-0 p-2.5 sm:p-4">
            <dt className="text-xs font-medium text-muted-foreground">{a.products.price}</dt>
            <dd className="mt-1 text-lg font-bold tracking-tight break-words tabular-nums sm:text-xl">
              {product.price > 0 ? price(product.price) : a.products.askPrice}
            </dd>
            {onSale && (
              <dd className="mt-1 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <del className="text-muted-foreground tabular-nums">
                    <span className="sr-only">{a.products.compareAt} </span>
                    {price(product.compareAt!)}
                  </del>
                  {discount !== null && (
                    <Badge className="bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
                      <bdi dir="ltr">−{discount}%</bdi>
                    </Badge>
                  )}
                </div>
                <div className="text-muted-foreground">
                  {a.products.savings} <bdi className="font-medium text-foreground">{price(savings)}</bdi>
                </div>
              </dd>
            )}
          </div>
          <div className="min-w-0 border-s p-2.5 sm:p-4">
            <dt className="text-xs font-medium text-muted-foreground">{a.products.totalUnits}</dt>
            <dd className="mt-1 text-lg font-bold tracking-tight break-words tabular-nums sm:text-xl">
              {formatNumber(totalPairs)} <span className="text-xs font-medium text-muted-foreground">{pairLabel(totalPairs)}</span>
            </dd>
          </div>
          <div className="min-w-0 border-s p-2.5 sm:p-4">
            <dt className="text-xs font-medium text-muted-foreground">{a.products.totalSold}</dt>
            <dd className="mt-1 text-lg font-bold tracking-tight break-words tabular-nums sm:text-xl">
              {formatNumber(soldPairs)}{" "}
              <span className="text-xs font-medium text-muted-foreground">{pairLabel(soldPairs)}</span>
            </dd>
          </div>
        </dl>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => typeof value === "string" && setActiveTab(value)}
        className="min-w-0 gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-5 [html:has(&)]:[scrollbar-gutter:stable]"
      >
        <Card className="min-w-0 gap-0 border py-0">
          <CardHeader className="flex min-h-13 items-center justify-between gap-3 border-b py-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              {a.products.gallery}
              {filledSlots.length > 1 && (
                <bdi dir="ltr" className="text-xs font-normal text-muted-foreground tabular-nums">
                  {filledSlots.indexOf(safePhotoIdx) + 1} / {filledSlots.length}
                </bdi>
              )}
            </h2>
            {canAddPhoto && (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={editHref} />}
              >
                <ImagePlus data-icon="inline-start" />
                {a.products.addImage}
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3 py-3">
            <button
              type="button"
              aria-label={a.products.clickToZoom}
              onClick={() => setLightboxOpen(true)}
              className="group relative block aspect-[5/4] w-full cursor-zoom-in overflow-hidden rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:aspect-video lg:aspect-square"
            >
              <Image
                src={activeSrc}
                alt={product.name}
                fill
                sizes="(max-width: 639px) 90vw, (max-width: 1023px) 85vw, 450px"
                className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
              />
              <span className="absolute end-2 top-2 grid size-8 place-items-center rounded-md border bg-background/90 text-foreground">
                <Maximize2 className="size-3.5" aria-hidden />
              </span>
            </button>

            {filledSlots.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {filledSlots.map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePhoto(idx)}
                    className={cn(
                      "relative size-12 shrink-0 cursor-pointer overflow-hidden rounded-md border bg-muted/40 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:size-14",
                      idx === safePhotoIdx ? "border-foreground" : "hover:border-foreground/40",
                    )}
                    aria-label={idx === 0 ? a.products.mainImage : `${a.products.childImage} ${idx}`}
                    aria-pressed={idx === safePhotoIdx}
                  >
                    <Image src={slots[idx]!} alt="" fill sizes="56px" className="object-cover" />
                  </button>
                ))}
              </div>
            )}

            {product.videoUrl && (
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={product.videoUrl} target="_blank" rel="noopener noreferrer" />}
              >
                <Play data-icon="inline-start" />
                {a.products.watchVideo}
                <ExternalLink data-icon="inline-end" className="rtl:-scale-x-100" />
              </Button>
            )}
          </CardContent>
        </Card>

        {/*
          On large screens this column is exactly as tall as the gallery card:
          h-0 + min-h-full lets the gallery alone set the row's height, and the
          tab content scrolls inside the space left under the tab bar.
        */}
        <div className="contents lg:flex lg:h-0 lg:min-h-full lg:min-w-0 lg:flex-col lg:gap-4 lg:self-stretch">
          <div className="min-w-0 overflow-x-auto scrollbar-none">
            <TabsList aria-label={a.products.basicInfo} className={cn(adminTabsListClass, "w-full min-w-max")}>
              {tabs.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className={cn(adminTabsTriggerClass, "flex-1 px-2")}
                >
                  {tab.label}
                  {tab.count > 0 && (
                    <Badge variant="secondary" className={adminTabsBadgeClass}>
                      {tab.count}
                    </Badge>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <TabsContent
            value="info"
            className="@container min-w-0 space-y-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
          >
            <Card className="gap-0 border py-0">
              <CardHeader className="border-b py-3">
                <h2 className="text-sm font-semibold">{a.products.availability}</h2>
              </CardHeader>
              <CardContent className="space-y-4 py-4">
                {showColorVariants && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="text-xs font-medium text-muted-foreground">
                        {a.colors.title}
                        {specSize !== null && (
                          <bdi className="ms-2 font-semibold text-foreground">EU {fmtSize(specSize)}</bdi>
                        )}
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {colorVariants.map((variant) => {
                        const pairs =
                          specSize !== null
                            ? variant.product.sizes.includes(specSize)
                              ? qtyOf(variant.product, specSize, variant.color?.id)
                              : 0
                            : totalOf(variant.product, variant.color?.id);
                        const name = variant.color
                          ? colorName(variant.color, locale)
                          : variant.product.colorway[locale] || variant.product.name;
                        const selected = specColor === variant.id ||
                          (!specColor && variant.product.slug === product.slug && colorsOf(product).length <= 1);
                        const photo = showColorPhotos ? variantPhoto(variant) : null;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => selectColor(variant)}
                            aria-pressed={selected}
                            className={cn(
                              "inline-flex max-w-full cursor-pointer items-center gap-2 rounded-md border p-1 pe-3 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                              selected ? "border-foreground bg-muted" : "hover:border-foreground/40 hover:bg-muted/40",
                            )}
                          >
                            {photo ? (
                              <span className="relative size-9 shrink-0 overflow-hidden rounded-sm bg-muted">
                                <Image src={photo} alt="" fill sizes="36px" className={cn("object-cover", pairs === 0 && "opacity-50 grayscale")} />
                              </span>
                            ) : variant.color ? <ColorDot color={variant.color} /> : null}
                            <span className="min-w-0 space-y-0.5 leading-tight">
                              <span dir="auto" className="block text-xs font-semibold">{name}</span>
                              <span className="block text-[11px] text-muted-foreground tabular-nums">
                                {formatNumber(pairs)} {pairLabel(pairs)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className={cn("space-y-2", showColorVariants && "border-t pt-4")}>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h3 className="text-xs font-medium text-muted-foreground">{a.products.stockBySize}</h3>
                    {specVariant && (
                      <span className="inline-flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        {specVariant.color && <ColorTag color={specVariant.color} />}
                        <span className="text-muted-foreground">
                          {formatNumber(totalOf(sizeProduct, sizeColor))} {pairLabel(totalOf(sizeProduct, sizeColor))}
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sizeProduct.sizes.map((size) => {
                      const qty = qtyOf(sizeProduct, size, sizeColor);
                      const selected = specSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSpecSize(selected ? null : size)}
                          aria-pressed={selected}
                          aria-label={`EU ${fmtSize(size)} · ${qty} ${pairLabel(qty)}`}
                          className={cn(
                            "inline-flex min-h-11 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border px-2 py-1 text-xs leading-none tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : qty === 0
                                ? "border-dashed bg-muted/30 text-muted-foreground"
                                : "hover:border-foreground/40 hover:bg-muted/40",
                          )}
                        >
                          <span className="font-semibold">{fmtSize(size)}</span>
                          <span className={cn("text-[10px]", selected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                            ×{qty}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="grid items-start gap-4 @xl:grid-cols-2">
              <Card className="gap-0 border py-0">
                <CardHeader className="border-b py-3">
                  <h2 className="text-sm font-semibold">{a.products.specifications}</h2>
                </CardHeader>
                <CardContent className="py-4">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {specifications.map(({ label, value }) => (
                      <div key={label} className="min-w-0 space-y-1">
                        <dt className="text-xs text-muted-foreground">{label}</dt>
                        <dd className="text-sm font-medium break-words">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </CardContent>
              </Card>

              <Card className="gap-0 border py-0">
                <CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b py-3">
                  <h2 className="text-sm font-semibold">{a.products.localizedCopy}</h2>
                  <Tabs
                    value={copyLocale}
                    onValueChange={(v) =>
                      typeof v === "string" && setCopyLocale(v as Locale)
                    }
                  >
                    <TabsList className={adminTabsListClass}>
                      {locales.map((loc) => (
                        <TabsTrigger key={loc} value={loc} className={adminTabsTriggerClass}>
                          {localeMeta[loc].label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                </CardHeader>
                <CardContent className="py-4">
                  <dl className="space-y-4">
                    {settings.showColorways && <div className="space-y-1">
                      <dt className="text-xs font-medium text-muted-foreground">{a.products.colorway}</dt>
                      <dd lang={copyLocale} dir={localeMeta[copyLocale].dir} className="text-sm font-semibold">
                        {product.colorway[copyLocale] || "—"}
                      </dd>
                    </div>}
                    <div className="space-y-1">
                      <dt className="text-xs font-medium text-muted-foreground">{a.products.description}</dt>
                      <dd lang={copyLocale} dir={localeMeta[copyLocale].dir} className="text-sm leading-relaxed whitespace-pre-line">
                        {product.description[copyLocale] || "—"}
                      </dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Activity tabs: sold (orders / in-store sales), log and returns */}
          {activeTab !== "info" && (
            <TabsContent
              value={activeTab}
              className="min-w-0 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
              render={<Card className="gap-0 overflow-hidden border py-0" />}
            >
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
              <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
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
                              l.entry.changes?.length
                                ? null
                                : activityText(l.entry),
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
            </TabsContent>
          )}
        </div>
      </Tabs>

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
    <div className="overflow-x-auto scrollbar-none border-b bg-card px-3 py-2">
      <Tabs
        value={value}
        onValueChange={(v) => {
          const hit = items.find((i) => i.id === v);
          if (hit) onChange(hit.id);
        }}
      >
        <TabsList className={adminTabsListClass}>
          {items.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className={adminTabsTriggerClass}
            >
              <tab.icon className="size-3.5" />
              {tab.label}
              <Badge variant="secondary" className={adminTabsBadgeClass}>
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
        active ? "border-foreground/25 bg-muted" : "hover:border-foreground/40",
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
            className="object-cover"
          />
          {current && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
          )}
        </span>
      )}
      {color && <ColorDot color={color} />}
      <span className="max-w-28 truncate">{label}</span>
      <Badge
        variant="secondary"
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
      <span className="relative size-11 shrink-0 overflow-hidden rounded-lg border bg-card">
        <Image
          src={image}
          alt=""
          fill
          sizes="44px"
          className="object-cover"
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
