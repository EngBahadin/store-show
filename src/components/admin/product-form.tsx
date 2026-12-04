"use client";

import {
  ArrowLeft,
  Check,
  Eye,
  Image as ImageIcon,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, PageHeader, Switch } from "@/components/admin/ui";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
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
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  brands,
  products as catalogue,
  resolveProductImageSrc,
  type BrandId,
  type CategoryId,
  type Gender,
  type Product,
} from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { BRANCH_IDS, useSession, useStock } from "@/lib/admin/stores";
import { discountPercent, formatSize, toLatinDigits } from "@/lib/format";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44];
const DEFAULT_IMAGE = "adidas-x9000-l4-black-red";
const PHOTOS = catalogue.map((p) => p.slug);
const AVAILABLE_SIZES = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];
const ADD_CATEGORY_SENTINEL = "__add_new_category__";
const OPTIONAL_SLOTS = [0, 1, 2, 3] as const;

function onlyDigits(input: string) {
  return toLatinDigits(input).replace(/\D/g, "");
}

/**
 * Resizes and compresses an uploaded image to a compact WebP/JPEG data URL so
 * up to 5 photos per product fit comfortably in localStorage on a static site.
 */
async function compressImageFile(file: File, maxDim = 640): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode image"));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, width, height);

    const webp = canvas.toDataURL("image/webp", 0.78);
    if (webp.startsWith("data:image/webp")) return webp;
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function nextProductCode(existing: Product[]) {
  let max = 2470;
  for (const p of existing) {
    const m = /^RV-(\d+)$/i.exec(p.code.trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `RV-${max + 1}`;
}

export function ProductForm({ productToEdit }: { productToEdit?: Product | null }) {
  const router = useRouter();
  const { a, locale, href } = useAdminI18n();
  const { can } = useSession();
  const { products, addProduct, updateProduct, deleteProduct } = useSeller();
  const { categories, addCategory } = useCategories();
  const { applyStock } = useStock();
  const id = useId();

  const isEditing = Boolean(productToEdit);
  const canDelete = can("products", "delete");

  const [name, setName] = useState(productToEdit?.name ?? "");
  const [code, setCode] = useState(() => productToEdit?.code ?? nextProductCode(products));
  const [price, setPrice] = useState(
    productToEdit && productToEdit.price > 0 ? String(productToEdit.price) : "",
  );
  const [compareAt, setCompareAt] = useState(
    productToEdit?.compareAt ? String(productToEdit.compareAt) : "",
  );
  const [selectedSizes, setSelectedSizes] = useState<number[]>(
    productToEdit?.sizes ?? DEFAULT_SIZES,
  );
  const [initialStock, setInitialStock] = useState("2");
  const [gender, setGender] = useState<Gender>(productToEdit?.gender ?? "men");
  const [category, setCategory] = useState<CategoryId>(
    productToEdit?.category ?? "lifestyle",
  );
  const [brand, setBrand] = useState<BrandId>(productToEdit?.brand ?? "adidas");
  const [colorway, setColorway] = useState(productToEdit?.colorway[locale] ?? "");
  const [description, setDescription] = useState(productToEdit?.description[locale] ?? "");
  const [videoUrl, setVideoUrl] = useState(productToEdit?.videoUrl ?? "");
  const [featured, setFeatured] = useState(Boolean(productToEdit?.featured));

  // 1 main image (required) + 4 optional images
  const [mainImage, setMainImage] = useState<string>(
    productToEdit ? (productToEdit.image ?? productToEdit.slug) : DEFAULT_IMAGE,
  );
  const [optionalImages, setOptionalImages] = useState<string[]>(() => {
    const existing = productToEdit?.images ?? [];
    return OPTIONAL_SLOTS.map((i) => existing[i] ?? "");
  });

  // Gallery modal target: "main" or optional slot index 0..3
  const [galleryTarget, setGalleryTarget] = useState<"main" | number | null>(null);
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<"main" | number | null>(null);

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const numericPrice = parseInt(price, 10) || 0;
  const numericCompareAt = compareAt ? parseInt(compareAt, 10) : undefined;
  const liveDiscount =
    numericCompareAt && numericPrice > 0 && numericCompareAt > numericPrice
      ? discountPercent(numericPrice, numericCompareAt)
      : null;

  const setSlotImage = (slot: "main" | number, ref: string) => {
    if (slot === "main") {
      setMainImage(ref);
    } else {
      setOptionalImages((prev) => prev.map((img, i) => (i === slot ? ref : img)));
    }
  };

  const handleFileUpload = async (slot: "main" | number, file?: File | null) => {
    if (!file) return;
    setUploadingSlot(slot);
    try {
      const dataUrl = await compressImageFile(file);
      setSlotImage(slot, dataUrl);
    } catch {
      toast.error(a.products.imageTooLarge);
    } finally {
      setUploadingSlot(null);
    }
  };

  const promoteOptionalToMain = (slotIndex: number) => {
    const chosen = optionalImages[slotIndex];
    if (!chosen) return;
    const prevMain = mainImage;
    setMainImage(chosen);
    setOptionalImages((prev) => prev.map((img, i) => (i === slotIndex ? prevMain : img)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(a.common.required);
      return;
    }
    if (!mainImage.trim()) {
      toast.error(a.common.required);
      return;
    }
    if (selectedSizes.length === 0) {
      toast.error(a.common.required);
      return;
    }

    const cleanedExtras = optionalImages.map((s) => s.trim()).filter(Boolean).slice(0, 4);
    const trimmedCode = code.trim() || nextProductCode(products);
    const trimmedColor = colorway.trim();
    const trimmedDesc = description.trim();

    if (isEditing && productToEdit) {
      const nextColorway = {
        ...productToEdit.colorway,
        [locale]: trimmedColor || productToEdit.colorway[locale],
      };
      const nextDescription = {
        ...productToEdit.description,
        [locale]: trimmedDesc || productToEdit.description[locale],
      };
      const nextSoldOut = (productToEdit.soldOutSizes ?? []).filter((s) =>
        selectedSizes.includes(s),
      );

      updateProduct(productToEdit.slug, {
        name: name.trim(),
        code: trimmedCode,
        price: numericPrice,
        compareAt: numericCompareAt,
        sizes: selectedSizes,
        soldOutSizes: nextSoldOut,
        stock: selectedSizes.length - nextSoldOut.length,
        gender,
        category,
        brand,
        colorway: nextColorway,
        description: nextDescription,
        videoUrl: videoUrl.trim() || undefined,
        featured,
        image: mainImage === productToEdit.slug ? undefined : mainImage,
        images: cleanedExtras.length > 0 ? cleanedExtras : undefined,
      });

      toast.success(a.common.saved);
      router.push(href("/admin/products/"));
      return;
    }

    // Create new product
    const slugBase =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "product";
    let slug = `${slugBase}-${Date.now().toString(36)}`;
    while (products.some((p) => p.slug === slug)) slug += "x";

    const fallbackColor = trimmedColor || "Custom Colorway";
    const fallbackDesc = trimmedDesc || "Fresh addition to the RAVEN collection.";
    const startPairs = parseInt(initialStock, 10);
    const startQty = Number.isFinite(startPairs) ? Math.max(0, startPairs) : 2;
    const allZero = startQty === 0;

    const newProduct: Product = {
      slug,
      image: mainImage,
      images: cleanedExtras.length > 0 ? cleanedExtras : undefined,
      name: name.trim(),
      brand,
      category,
      gender,
      code: trimmedCode,
      price: numericPrice,
      compareAt: numericCompareAt,
      colorway: {
        en: locale === "en" ? fallbackColor : trimmedColor || "Custom Colorway",
        ku: locale === "ku" ? fallbackColor : trimmedColor || "ڕەنگی تایبەت",
        ar: locale === "ar" ? fallbackColor : trimmedColor || "لون مخصص",
      },
      description: {
        en: locale === "en" ? fallbackDesc : trimmedDesc || "Fresh addition to the RAVEN collection.",
        ku: locale === "ku" ? fallbackDesc : trimmedDesc || "بەرهەمێکی نوێ بۆ کۆلێکشنەکە.",
        ar: locale === "ar" ? fallbackDesc : trimmedDesc || "إضافة جديدة لمجموعة ريفن.",
      },
      sizes: selectedSizes,
      soldOutSizes: allZero ? [...selectedSizes] : [],
      stock: allZero ? 0 : selectedSizes.length,
      rating: 5.0,
      reviews: 0,
      addedAt: new Date().toISOString(),
      popularity: 90,
      featured,
      videoUrl: videoUrl.trim() || undefined,
    };

    addProduct(newProduct);

    // Seed branch stock counts for every selected size across every branch
    applyStock(
      BRANCH_IDS.flatMap((branchId) =>
        selectedSizes.map((size) => ({
          product: newProduct,
          size,
          branchId,
          qty: startQty,
          reason: "restock" as const,
          note: trimmedCode,
        })),
      ),
    );

    toast.success(a.common.created);
    router.push(href("/admin/products/"));
  };

  const pressed =
    "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

  const categorySelectItems = [
    ...categories.map((c) => ({ value: c.id as string, label: c.label[locale] })),
    { value: ADD_CATEGORY_SENTINEL, label: `+ ${a.products.addCategory}` },
  ];

  const activeGalleryImage =
    galleryTarget === "main"
      ? mainImage
      : typeof galleryTarget === "number"
        ? optionalImages[galleryTarget] ?? ""
        : "";

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <Link
          href={href("/admin/products/")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" />
          {a.products.backToProducts}
        </Link>

        <PageHeader
          title={isEditing ? a.products.edit : a.products.add}
          subtitle={isEditing ? a.products.editSubtitle : a.products.newSubtitle}
          actions={
            <>
              {isEditing && productToEdit && (
                <Button
                  type="button"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(productToEdit.slug)}`}
                    />
                  }
                >
                  <Eye data-icon="inline-start" />
                  {a.products.viewProduct}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => router.push(href("/admin/products/"))}
              >
                {a.common.cancel}
              </Button>
              <Button type="submit">
                {isEditing ? a.products.saveProduct : a.products.createProduct}
              </Button>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* Basic Details */}
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-sm font-semibold">{a.products.basicInfo}</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <FieldGroup className="gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field className="gap-1.5 sm:col-span-2">
                    <FieldLabel htmlFor={`${id}-name`}>
                      {a.products.name}
                      <span className="text-destructive">*</span>
                    </FieldLabel>
                    <Input
                      id={`${id}-name`}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Nike Air Force 1, HOKA Clifton 9..."
                      required
                      className="h-9"
                    />
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor={`${id}-code`}>{a.products.code}</FieldLabel>
                    <Input
                      id={`${id}-code`}
                      dir="ltr"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="RV-2480"
                      className="h-9 font-mono text-start"
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor={`${id}-colorway`}>
                      {a.products.colorway} ({a.common.optional})
                    </FieldLabel>
                    <Input
                      id={`${id}-colorway`}
                      value={colorway}
                      onChange={(e) => setColorway(e.target.value)}
                      placeholder="Core Black / Solar Red"
                      className="h-9"
                    />
                  </Field>

                  <Field className="gap-1.5">
                    <FieldLabel htmlFor={`${id}-video`}>
                      {a.products.videoUrl} ({a.common.optional})
                    </FieldLabel>
                    <Input
                      id={`${id}-video`}
                      type="url"
                      dir="ltr"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://instagram.com/..."
                      className="h-9 text-start"
                    />
                  </Field>
                </div>

                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-desc`}>
                    {a.products.description} ({a.common.optional})
                  </FieldLabel>
                  <Textarea
                    id={`${id}-desc`}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="resize-none"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          {/* 5 Product Images: 1 Main + 4 Optional */}
          <Card>
            <CardHeader className="border-b pb-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold">
                    {a.products.imagesTitle}
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    {a.products.imagesHint}
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="tabular-nums">
                  {1 + optionalImages.filter(Boolean).length} / 5
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              {/* Slot 1: Main Image (Required) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Star className="size-3.5 fill-primary text-primary" />
                    {a.products.mainImage}
                    <span className="text-destructive">*</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={(el) => {
                        fileInputRefs.current.main = el;
                      }}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleFileUpload("main", e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={uploadingSlot === "main"}
                      onClick={() => fileInputRefs.current.main?.click()}
                    >
                      <Upload data-icon="inline-start" />
                      {a.products.uploadPhoto}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => setGalleryTarget("main")}
                    >
                      <ImageIcon data-icon="inline-start" />
                      {a.products.chooseGallery}
                    </Button>
                  </div>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleFileUpload("main", e.dataTransfer.files?.[0]);
                  }}
                  className="relative h-56 w-full overflow-hidden rounded-xl border-2 border-primary/30 bg-muted/50"
                >
                  <Image
                    src={resolveProductImageSrc(mainImage)}
                    alt={name || a.products.mainImage}
                    fill
                    sizes="(max-width: 1024px) 100vw, 600px"
                    className="object-contain p-3"
                  />
                  <Badge className="absolute top-3 start-3 bg-primary text-primary-foreground text-[10px]">
                    {a.products.mainImage}
                  </Badge>
                </div>
              </div>

              {/* Slots 2-5: 4 Optional Images */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {OPTIONAL_SLOTS.map((slotIdx) => {
                  const imgRef = optionalImages[slotIdx];
                  const slotKey = `opt-${slotIdx}`;
                  const slotLabel = `${a.products.optionalImage} ${slotIdx + 1}`;
                  const isBusy = uploadingSlot === slotIdx;

                  return (
                    <div key={slotKey} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                        <span>{slotLabel}</span>
                        {imgRef && (
                          <button
                            type="button"
                            onClick={() => setSlotImage(slotIdx, "")}
                            aria-label={`${a.products.removeImage} ${slotLabel}`}
                            className="text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>

                      <input
                        ref={(el) => {
                          fileInputRefs.current[slotKey] = el;
                        }}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleFileUpload(slotIdx, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />

                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          void handleFileUpload(slotIdx, e.dataTransfer.files?.[0]);
                        }}
                        className={cn(
                          "relative aspect-square w-full overflow-hidden rounded-lg border transition-colors",
                          imgRef
                            ? "border-border bg-muted/40"
                            : "border-dashed border-border/80 bg-muted/20 hover:border-foreground/40",
                        )}
                      >
                        {imgRef ? (
                          <Image
                            src={resolveProductImageSrc(imgRef)}
                            alt={slotLabel}
                            fill
                            sizes="180px"
                            className="object-contain p-2"
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-2 p-2 text-center">
                            <ImageIcon className="size-5 text-muted-foreground/50" />
                            <div className="flex flex-wrap justify-center gap-1">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => fileInputRefs.current[slotKey]?.click()}
                                className="h-6 px-2 text-[10px]"
                              >
                                <Upload className="size-3" />
                                {a.products.uploadPhoto}
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                onClick={() => setGalleryTarget(slotIdx)}
                                className="h-6 px-2 text-[10px]"
                              >
                                {a.products.chooseGallery}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      {imgRef && (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => promoteOptionalToMain(slotIdx)}
                            className="h-6 flex-1 px-1.5 text-[10px]"
                          >
                            <Star className="size-3" />
                            {a.products.setAsMain}
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="outline"
                            title={a.products.uploadPhoto}
                            aria-label={a.products.uploadPhoto}
                            disabled={isBusy}
                            onClick={() => fileInputRefs.current[slotKey]?.click()}
                          >
                            <Upload className="size-3" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="outline"
                            title={a.products.chooseGallery}
                            aria-label={a.products.chooseGallery}
                            onClick={() => setGalleryTarget(slotIdx)}
                          >
                            <ImageIcon className="size-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Sizes & Initial Stock */}
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-sm font-semibold">{a.products.sizes}</CardTitle>
              <CardDescription className="text-xs">{a.products.sizesHint}</CardDescription>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <ToggleGroup
                multiple
                variant="outline"
                spacing={2}
                value={selectedSizes.map(String)}
                onValueChange={(next) =>
                  setSelectedSizes(next.map(Number).sort((x, y) => x - y))
                }
                className="flex-wrap"
              >
                {AVAILABLE_SIZES.map((size) => (
                  <ToggleGroupItem
                    key={size}
                    value={String(size)}
                    className={`size-10 tabular-nums font-semibold ${pressed}`}
                  >
                    {formatSize(size)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>

              {!isEditing && (
                <Field className="gap-1.5 max-w-xs">
                  <FieldLabel htmlFor={`${id}-init-stock`}>
                    {a.products.initialStock}
                  </FieldLabel>
                  <InputGroup className="h-9">
                    <InputGroupInput
                      id={`${id}-init-stock`}
                      inputMode="numeric"
                      dir="ltr"
                      value={initialStock}
                      onChange={(e) => setInitialStock(onlyDigits(e.target.value))}
                      placeholder="2"
                      className="text-start tabular-nums"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{a.common.pairs}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                  <FieldDescription className="text-xs">
                    {a.products.initialStockHint}
                  </FieldDescription>
                </Field>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Side Column */}
        <div className="space-y-6 lg:col-span-4">
          {/* Pricing */}
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-sm font-semibold">{a.products.pricingCard}</CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <FieldGroup className="gap-4">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-price`}>{a.products.price}</FieldLabel>
                  <InputGroup className="h-9">
                    <InputGroupInput
                      id={`${id}-price`}
                      inputMode="numeric"
                      dir="ltr"
                      value={price}
                      onChange={(e) => setPrice(onlyDigits(e.target.value))}
                      placeholder="65000"
                      className="text-start tabular-nums"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{locale === "en" ? "IQD" : "د.ع"}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>

                <Field className="gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor={`${id}-compare`}>
                      {a.products.compareAt}
                    </FieldLabel>
                    {liveDiscount && (
                      <Badge className="h-5 bg-destructive text-white text-[10px] tabular-nums">
                        -{liveDiscount}%
                      </Badge>
                    )}
                  </div>
                  <InputGroup className="h-9">
                    <InputGroupInput
                      id={`${id}-compare`}
                      inputMode="numeric"
                      dir="ltr"
                      value={compareAt}
                      onChange={(e) => setCompareAt(onlyDigits(e.target.value))}
                      placeholder="85000"
                      className="text-start tabular-nums"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{locale === "en" ? "IQD" : "د.ع"}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          {/* Organization (Category with + Add button, Brand, Gender, Featured) */}
          <Card>
            <CardHeader className="border-b pb-4">
              <CardTitle className="text-sm font-semibold">
                {a.products.organizationCard}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-5">
              <FieldGroup className="gap-4">
                {/* Category selector WITH dedicated + Add button AND dropdown + Add option */}
                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-category`}>
                    {a.products.category}
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <Select
                        items={categorySelectItems}
                        value={category}
                        onValueChange={(v) => {
                          if (v === ADD_CATEGORY_SENTINEL) {
                            setAddCatOpen(true);
                            return;
                          }
                          if (v) setCategory(v as CategoryId);
                        }}
                      >
                        <SelectTrigger id={`${id}-category`} className="h-9 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.label[locale]}
                            </SelectItem>
                          ))}
                          <SelectSeparator />
                          <SelectItem
                            value={ADD_CATEGORY_SENTINEL}
                            className="font-semibold text-primary focus:text-primary"
                          >
                            <Plus className="size-3.5" />
                            {a.products.addCategory}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setAddCatOpen(true)}
                      className="h-9 shrink-0 gap-1 px-2.5"
                    >
                      <Plus className="size-4" />
                      <span>{a.common.add}</span>
                    </Button>
                  </div>
                </Field>

                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-brand`}>{a.products.brand}</FieldLabel>
                  <Select
                    items={brands.map((b) => ({ value: b.id, label: b.name }))}
                    value={brand}
                    onValueChange={(v) => v && setBrand(v as BrandId)}
                  >
                    <SelectTrigger id={`${id}-brand`} className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {brands.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <FieldSet className="gap-1.5">
                  <FieldLegend variant="label" className="mb-0">
                    {a.products.gender}
                  </FieldLegend>
                  <ToggleGroup
                    variant="outline"
                    size="sm"
                    value={[gender]}
                    onValueChange={(next) =>
                      next.length > 0 && setGender(next[next.length - 1] as Gender)
                    }
                    className="w-full"
                  >
                    {(["men", "women", "unisex"] as const).map((g) => (
                      <ToggleGroupItem
                        key={g}
                        value={g}
                        className={`h-9 flex-1 ${pressed}`}
                      >
                        {a.products.genders[g]}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </FieldSet>

                <Switch
                  label={a.products.featured}
                  hint={a.products.featuredHint}
                  checked={featured}
                  onChange={setFeatured}
                />
              </FieldGroup>
            </CardContent>
          </Card>

          {/* Delete card when editing */}
          {isEditing && productToEdit && canDelete && (
            <Card className="border-destructive/30">
              <CardContent className="pt-5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-destructive">
                    {a.common.delete}
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {productToEdit.name}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 data-icon="inline-start" />
                  {a.common.delete}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Bottom mobile-friendly save bar */}
      <div className="flex items-center justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push(href("/admin/products/"))}
        >
          {a.common.cancel}
        </Button>
        <Button type="submit">
          {isEditing ? a.products.saveProduct : a.products.createProduct}
        </Button>
      </div>
      </form>

      {/* Catalogue Gallery Picker Dialog */}
      <Dialog
        open={galleryTarget !== null}
        onOpenChange={(open) => !open && setGalleryTarget(null)}
      >
        <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-xl p-0 gap-0 overflow-hidden max-h-[85vh] flex flex-col">
          <DialogHeader className="p-4 pe-12 border-b">
            <DialogTitle className="text-base font-semibold">
              {a.products.pickFromGallery}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 overflow-y-auto p-4">
            {PHOTOS.map((photo) => {
              const selected = activeGalleryImage === photo;
              return (
                <button
                  key={photo}
                  type="button"
                  onClick={() => {
                    if (galleryTarget !== null) {
                      setSlotImage(galleryTarget, photo);
                      setGalleryTarget(null);
                    }
                  }}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-lg border-2 bg-muted transition-all cursor-pointer",
                    selected
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-transparent hover:border-foreground/30",
                  )}
                >
                  <Image
                    src={`/products/${photo}.webp`}
                    alt={photo}
                    fill
                    sizes="110px"
                    className="object-contain p-1.5"
                  />
                  {selected && (
                    <span className="absolute top-1 end-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-none">
            <Button type="button" variant="outline" onClick={() => setGalleryTarget(null)}>
              {a.common.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick Add Category Dialog */}
      <AddCategoryDialog
        open={addCatOpen}
        onOpenChange={setAddCatOpen}
        onCreated={(createdId) => {
          setCategory(createdId);
          toast.success(a.products.categoryAdded);
        }}
        addCategory={addCategory}
      />

      {/* Confirm Delete Dialog */}
      {isEditing && productToEdit && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onConfirm={() => {
            deleteProduct(productToEdit.slug);
            toast.success(a.common.deleted);
            router.push(href("/admin/products/"));
          }}
        />
      )}
    </>
  );
}

function AddCategoryDialog({
  open,
  onOpenChange,
  onCreated,
  addCategory,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: CategoryId) => void;
  addCategory: ReturnType<typeof useCategories>["addCategory"];
}) {
  const { a, locale } = useAdminI18n();
  const id = useId();
  const [nameEn, setNameEn] = useState("");
  const [nameKu, setNameKu] = useState("");
  const [nameAr, setNameAr] = useState("");

  const reset = () => {
    setNameEn("");
    setNameKu("");
    setNameAr("");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const fallback =
      (locale === "ku" ? nameKu : locale === "ar" ? nameAr : nameEn).trim() ||
      nameEn.trim() ||
      nameKu.trim() ||
      nameAr.trim();
    if (!fallback) {
      toast.error(a.common.required);
      return;
    }
    const created = addCategory({
      fallback,
      en: nameEn,
      ku: nameKu,
      ar: nameAr,
    });
    onCreated(created.id);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-md p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-4 pe-12 border-b">
          <DialogTitle className="text-base font-semibold">
            {a.products.addCategoryTitle}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="flex flex-col">
          <div className="p-5 space-y-4">
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-cat-en`}>
                {a.products.categoryNameEn}
                <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id={`${id}-cat-en`}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Trail, Training, Football..."
                autoFocus
                className="h-9"
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-cat-ku`}>
                {a.products.categoryNameKu}
              </FieldLabel>
              <Input
                id={`${id}-cat-ku`}
                dir="rtl"
                value={nameKu}
                onChange={(e) => setNameKu(e.target.value)}
                placeholder="بۆ نموونە: وەرزشی، تۆپی پێ..."
                className="h-9"
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-cat-ar`}>
                {a.products.categoryNameAr}
              </FieldLabel>
              <Input
                id={`${id}-cat-ar`}
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: رياضي، كرة قدم..."
                className="h-9"
              />
            </Field>
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-none">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              {a.common.cancel}
            </Button>
            <Button type="submit">
              <Plus data-icon="inline-start" />
              {a.common.add}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
