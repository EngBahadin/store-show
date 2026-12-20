"use client";

import {
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { BrandForm } from "@/components/admin/brand-form";
import { MoneyControl } from "@/components/admin/money-input";
import {
  ConfirmDialog,
  LabelAddButton,
  PageHeader,
} from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { ColorTag, ProductColorSelect } from "@/components/admin/color-picker";
import { ComboboxField } from "@/components/admin/combobox";
import { ProductNameField } from "@/components/admin/product-name-field";
import { SizeStockEditor } from "@/components/admin/size-stock-editor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  GENDERS,
  productCondition,
  productImage,
  resolveProductImageSrc,
  type BrandId,
  type CategoryId,
  type ColorPickerMode,
  type Gender,
  type Product,
  type ProductColor,
  type ProductCondition,
} from "@/data/products";
import { useGoBack } from "@/lib/admin/use-go-back";
import { useDirty } from "@/lib/admin/use-dirty";
import { useAdminI18n } from "@/lib/admin/i18n";
import { compressImageFile } from "@/lib/admin/image";
import {
  colorSizeRows,
  rowsForColors,
  rowsFromColorSizes,
  useProductActions,
  type SizeRow,
} from "@/lib/admin/product-actions";
import { logActivity, useSession } from "@/lib/admin/stores";
import { colorName, colorsOf } from "@/lib/colors";
import { discountPercent } from "@/lib/format";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { catalogueCopy } from "@/lib/store/catalogue-copy";
import { useSeller } from "@/lib/store/seller-store";
import { useStoreSettings } from "@/lib/store/store-settings";
import { sameShoe, variantsOf, type Variant } from "@/lib/store/variants";
import { cn } from "@/lib/utils";

const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44];
const OPTIONAL_SLOTS = [0, 1, 2, 3] as const;
const PHOTO_SLOTS = [0, 1, 2, 3, 4] as const;
const DRAG_SLOT_MIME = "application/x-product-photo-slot";

export function ProductForm({
  productToEdit,
  initialColor,
}: {
  productToEdit?: Product | null;
  /** For a product stocked in several colors: the color to open on (`?color=`). */
  initialColor?: string | null;
}) {
  const router = useRouter();
  const { a, locale, href, currency } = useAdminI18n();
  const { settings } = useStoreSettings();
  const copy = catalogueCopy[locale];
  const goBack = useGoBack(href("/admin/products/"));
  const { can } = useSession();
  const { products, deleteProduct } = useSeller();
  const { categories, addCategory } = useCategories();
  const { brands } = useBrands();
  const { rowsOf, createProduct, saveProduct } = useProductActions();
  const id = useId();

  const isEditing = Boolean(productToEdit);
  const canDelete = can("products", "delete");

  const [name, setName] = useState(productToEdit?.name ?? "");
  const [price, setPrice] = useState(productToEdit?.price ?? 0);
  const [compareAt, setCompareAt] = useState(productToEdit?.compareAt ?? 0);
  const [condition, setCondition] = useState<ProductCondition>(
    productToEdit ? productCondition(productToEdit) : "new",
  );
  const [colorway, setColorway] = useState(productToEdit?.colorway[locale] ?? "");
  const showColorPicker = settings.colorDisplay !== "off";
  const conditions = (["new", "used", "outlet"] as const).filter((value) =>
    value === "new" || (value === "used" ? settings.sellUsed : settings.sellOutlet) || value === condition,
  );
  // The color the product comes in (one per product); the pairs stay with it if it changes.
  const [colors, setColors] = useState<ProductColor[]>(
    productToEdit?.colors ?? [],
  );
  const [colorPicker, setColorPicker] = useState<ColorPickerMode>(
    productToEdit?.colorPicker ?? "photos",
  );
  const [uploadingColorPhoto, setUploadingColorPhoto] = useState(false);
  const changeColor = (next: ProductColor | null) => {
    if (colorway === productToEdit?.colorway[locale] && next?.id !== colors[0]?.id) setColorway("");
    setColors(next ? [next] : []);
  };
  // Products saved before one-color-per-product carry several colors: their
  // stock is edited one color at a time, picked in "Colors of this shoe".
  const multiColor = colors.length > 1;
  // Each size with its own pair count (the size editor is the same with or without a color).
  const [sizeRows, setSizeRows] = useState<SizeRow[]>(() =>
    productToEdit
      ? rowsOf(productToEdit).map(({ size, pairs }) => ({ size, pairs }))
      : DEFAULT_SIZES.map((size) => ({ size, pairs: 0 })),
  );
  // Several colors: each color's own sizes and pairs.
  const [colorSizes, setColorSizes] = useState<Record<string, SizeRow[]>>(
    () => {
      if (!productToEdit || !multiColor) return {};
      const rows = rowsOf(productToEdit);
      return Object.fromEntries(
        colors.map((c) => [c.id, colorSizeRows(rows, c.id)]),
      );
    },
  );
  const [activeColorId, setActiveColorId] = useState(
    () => colors.find((c) => c.id === initialColor)?.id ?? colors[0]?.id ?? "",
  );
  const activeColor = colors.find((c) => c.id === activeColorId) ?? null;
  const editorRows = multiColor ? (colorSizes[activeColorId] ?? []) : sizeRows;
  const setEditorRows = (next: SizeRow[]) =>
    multiColor
      ? setColorSizes((prev) => ({ ...prev, [activeColorId]: next }))
      : setSizeRows(next);
  /** Several colors: replaces the picked color with another; its sizes and pairs move with it. */
  const replaceActiveColor = (next: ProductColor | null) => {
    if (!next || next.id === activeColorId) return;
    if (colors.some((c) => c.id === next.id)) {
      toast.error(`${colorName(next, locale)}: ${a.colors.alreadyAdded}`);
      return;
    }
    setColors((prev) => prev.map((c) => (c.id === activeColorId ? next : c)));
    setColorSizes((prev) => {
      const { [activeColorId]: moved = [], ...rest } = prev;
      return { ...rest, [next.id]: moved };
    });
    setActiveColorId(next.id);
  };
  const [gender, setGender] = useState<Gender>(productToEdit?.gender ?? "men");
  // A new product starts with no brand or category: the admin picks them.
  const [category, setCategory] = useState<CategoryId>(
    productToEdit?.category ?? "",
  );
  const [brand, setBrand] = useState<BrandId>(productToEdit?.brand ?? "");
  const [addingBrand, setAddingBrand] = useState(false);
  const [description, setDescription] = useState(
    productToEdit?.description[locale] ?? "",
  );
  const [videoUrl, setVideoUrl] = useState(productToEdit?.videoUrl ?? "");
  const [featured, setFeatured] = useState(Boolean(productToEdit?.featured));
  /** The existing product picked in the name search, whose details were copied. */
  const [copiedFrom, setCopiedFrom] = useState<Product | null>(null);

  /**
   * A new color of an existing shoe: copy everything but the photos, the
   * color and the stock, all still editable.
   */
  const copyFrom = (source: Product) => {
    setCopiedFrom(source);
    setName(source.name);
    setPrice(source.price);
    setCompareAt(source.compareAt ?? 0);
    const sourceCondition = productCondition(source);
    setCondition(
      (sourceCondition === "used" && !settings.sellUsed) || (sourceCondition === "outlet" && !settings.sellOutlet)
        ? "new"
        : sourceCondition,
    );
    setBrand(source.brand);
    setCategory(source.category);
    setGender(source.gender);
    setDescription(source.description[locale] ?? "");
    setVideoUrl(source.videoUrl ?? "");
    setFeatured(Boolean(source.featured));
    setColorPicker(source.colorPicker ?? "photos");
  };

  // The storefront shows products of the same shoe as its colors (lib/store/variants).
  const sameName = (p: Product) =>
    sameShoe(p, { name, condition }) && p.slug !== productToEdit?.slug;
  // Colors this shoe already exists in, as other products with the same name.
  const takenColors = name.trim()
    ? products
        .filter(sameName)
        .flatMap((p) => (p.colors ?? []).map((c) => c.id))
    : [];
  // Editing: every color this shoe comes in, so the seller sees them all and picks one.
  // This product shows with its colors as changed in the form, not as saved.
  const shoeColors = productToEdit
    ? variantsOf(
        { ...productToEdit, colors },
        products.map((p) =>
          p.slug === productToEdit.slug ? { ...p, colors } : p,
        ),
      )
    : [];
  const pickShoeColor = (variant: Variant) => {
    if (!productToEdit) return;
    if (variant.product.slug === productToEdit.slug) {
      if (multiColor && variant.color) setActiveColorId(variant.color.id);
      return;
    }
    // Another product of the same shoe: open it, with its own photos and stock.
    const color =
      variant.color && colorsOf(variant.product).length > 1
        ? `&color=${encodeURIComponent(variant.color.id)}`
        : "";
    router.push(
      `${href("/admin/products/edit/")}?slug=${encodeURIComponent(variant.product.slug)}${color}`,
    );
  };

  // 1 main image (required) + 4 optional images. A new product starts with none.
  const [mainImage, setMainImage] = useState<string>(
    productToEdit ? (productToEdit.image ?? productToEdit.slug) : "",
  );
  const [optionalImages, setOptionalImages] = useState<string[]>(() => {
    const existing = productToEdit?.images ?? [];
    return OPTIONAL_SLOTS.map((i) => existing[i] ?? "");
  });

  /** Name typed into the category search when "Add category" was chosen; null = closed. */
  const [addCatName, setAddCatName] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState<number[]>([]);
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);

  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty({
    name,
    price,
    compareAt,
    condition,
    colorway,
    colors,
    colorPicker,
    sizeRows,
    colorSizes,
    gender,
    category,
    brand,
    description,
    videoUrl,
    featured,
    mainImage,
    optionalImages,
  });

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const allPhotos = [mainImage, ...optionalImages];
  const photosRef = useRef<string[]>(allPhotos);
  const photoCount = allPhotos.filter(Boolean).length;

  const numericPrice = price;
  const numericCompareAt = compareAt || undefined;
  const photoMode = settings.colorDisplay === "product" ? colorPicker : settings.colorDisplay;
  const fallbackPhoto = copiedFrom && photoMode !== "photos" ? copiedFrom.image ?? copiedFrom.slug : "";
  const liveDiscount =
    numericCompareAt && numericPrice > 0 && numericCompareAt > numericPrice
      ? discountPercent(numericPrice, numericCompareAt)
      : null;

  /** Compacts populated photos in order so slot 0 is always the main image with no empty gaps. */
  const applySlots = (next: string[]) => {
    const filled = next
      .map((s) => s?.trim() ?? "")
      .filter(Boolean)
      .slice(0, PHOTO_SLOTS.length);
    const nextMain = filled[0] ?? "";
    const nextOptional = OPTIONAL_SLOTS.map((i) => filled[i + 1] ?? "");
    photosRef.current = [nextMain, ...nextOptional];
    setMainImage(nextMain);
    setOptionalImages(nextOptional);
  };

  const handleFilesUpload = async (
    startSlot: number,
    fileList?: FileList | File[] | null,
  ) => {
    const files = fileList
      ? Array.from(fileList).filter(
          (f) => !f.type || f.type.startsWith("image/"),
        )
      : [];
    if (files.length === 0) return;

    const current = photosRef.current;
    const targets: number[] = [];
    if (files.length === 1) {
      targets.push(startSlot);
    } else {
      targets.push(startSlot);
      for (const idx of PHOTO_SLOTS) {
        if (targets.length >= files.length) break;
        if (!targets.includes(idx) && !current[idx]) {
          targets.push(idx);
        }
      }
      for (const idx of PHOTO_SLOTS) {
        if (targets.length >= Math.min(files.length, PHOTO_SLOTS.length)) {
          break;
        }
        if (idx > startSlot && !targets.includes(idx)) {
          targets.push(idx);
        }
      }
    }

    const batch = targets.map((slotIdx, i) => ({ slotIdx, file: files[i] }));
    setUploadingSlots((prev) => [
      ...new Set([...prev, ...batch.map((b) => b.slotIdx)]),
    ]);

    try {
      const results = await Promise.allSettled(
        batch.map(async ({ slotIdx, file }) => ({
          slotIdx,
          dataUrl: await compressImageFile(file),
        })),
      );

      let failed = false;
      const updates = new Map<number, string>();
      for (const res of results) {
        if (res.status === "fulfilled") {
          updates.set(res.value.slotIdx, res.value.dataUrl);
        } else {
          failed = true;
        }
      }

      if (failed) {
        toast.error(a.products.imageTooLarge);
      }

      if (updates.size > 0) {
        const next = PHOTO_SLOTS.map((idx) =>
          updates.has(idx) ? updates.get(idx)! : (photosRef.current[idx] ?? ""),
        );
        applySlots(next);
      }
    } finally {
      const doneSet = new Set(batch.map((b) => b.slotIdx));
      setUploadingSlots((prev) => prev.filter((s) => !doneSet.has(s)));
    }
  };

  /** Removes a photo; remaining photos compact automatically so slot 0 stays populated. */
  const clearSlot = (slotIndex: number) => {
    const next = [...photosRef.current];
    next[slotIndex] = "";
    applySlots(next);
  };

  const setColorPhoto = (colorId: string, image: string | undefined) => {
    setColors((current) => current.map((color) => color.id === colorId ? { ...color, image } : color));
  };

  const uploadColorPhoto = async (colorId: string, file: File) => {
    setUploadingColorPhoto(true);
    try {
      setColorPhoto(colorId, await compressImageFile(file, 480));
    } catch {
      toast.error(a.products.imageTooLarge);
    } finally {
      setUploadingColorPhoto(false);
    }
  };

  /** Reorders a photo from `fromIndex` to `toIndex`; slot 0 is always the main image. */
  const moveImage = (fromIndex: number, toIndex: number) => {
    const filled = photosRef.current.filter(Boolean);
    if (
      fromIndex < 0 ||
      fromIndex >= filled.length ||
      toIndex < 0 ||
      toIndex >= PHOTO_SLOTS.length
    ) {
      return;
    }
    const clampedTarget = Math.min(toIndex, filled.length - 1);
    if (fromIndex === clampedTarget) return;

    const next = [...filled];
    const [moving] = next.splice(fromIndex, 1);
    next.splice(clampedTarget, 0, moving);
    applySlots(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingColorPhoto) return;
    if (!name.trim()) {
      toast.error(a.common.required);
      return;
    }
    if (!mainImage.trim() && !fallbackPhoto) {
      toast.error(`${a.products.mainImage}: ${a.common.required}`);
      return;
    }
    if (!category) {
      toast.error(`${a.products.category}: ${a.common.required}`);
      return;
    }
    if (!brand) {
      toast.error(`${a.products.brand}: ${a.common.required}`);
      return;
    }
    // Pairs are stored per size and color whenever the product has a color.
    const stockRows = multiColor
      ? rowsFromColorSizes(colors, colorSizes)
      : rowsForColors(sizeRows, [], colors);
    if (stockRows.length === 0) {
      toast.error(a.products.needSizes);
      return;
    }

    const input = {
      name: name.trim(),
      // Codes are assigned automatically; editing keeps the existing one.
      code: productToEdit?.code ?? "",
      price: numericPrice,
      // Only an original price above the selling price is a sale; anything else is dropped.
      compareAt:
        numericPrice > 0 && numericCompareAt && numericCompareAt > numericPrice ? numericCompareAt : undefined,
      brand,
      category,
      gender,
      colorway: settings.showColorways ? colorway : undefined,
      condition,
      description,
      videoUrl,
      featured,
      image: mainImage || fallbackPhoto,
      images: optionalImages,
      colors,
      colorPicker,
    };

    if (isEditing && productToEdit) {
      saveProduct(productToEdit, input, stockRows, locale);
      toast.success(a.common.saved);
      router.push(
        `${href("/admin/products/view/")}?slug=${encodeURIComponent(productToEdit.slug)}`,
      );
      return;
    }

    createProduct(input, stockRows);
    toast.success(a.common.created);
    router.push(href("/admin/products/"));
  };

  const pressed =
    "aria-pressed:border-foreground/25 aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:hover:bg-muted aria-pressed:hover:text-foreground";

  const categoryOptions = categories.map((c) => ({
    value: c.id as string,
    label: c.label[locale],
    // Find a category by any of its names, whatever language the panel is in.
    keywords: `${c.label.en} ${c.label.ku} ${c.label.ar}`,
  }));

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-2">
          <BackLink fallback={href("/admin/products/")}>
            {a.products.backToProducts}
          </BackLink>

          <PageHeader
            title={isEditing ? a.products.edit : a.products.add}
            subtitle={
              isEditing ? a.products.editSubtitle : a.products.newSubtitle
            }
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
                  onClick={() => goBack()}
                >
                  {a.common.cancel}
                </Button>
                {isEditing && productToEdit && canDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 data-icon="inline-start" />
                    {a.common.delete}
                  </Button>
                )}
                <Button type="submit" disabled={uploadingColorPhoto || (isEditing && !dirty)}>
                  {isEditing
                    ? a.products.saveProduct
                    : a.products.createProduct}
                </Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Main Column: Product details card with compact top-right image upload */}
          <div className="space-y-6 xl:col-span-8">
            <Card className="gap-0 py-0">
              <CardContent className="@container p-4 sm:p-5">
                <div className="space-y-4">
                  {/* Top area: Name, original price, price, and category alongside the w-1/3 top-right image upload pod */}
                  <div className="grid grid-cols-1 items-start gap-4 @md:grid-cols-3 @md:gap-5">
                    <div className="min-w-0 space-y-4 @md:col-span-2">
                      <Field className="gap-1.5">
                        <FieldLabel htmlFor={`${id}-name`}>
                          {a.products.name}
                          <span className="text-muted-foreground">*</span>
                        </FieldLabel>
                        {isEditing ? (
                          <Input
                            id={`${id}-name`}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Nike Air Force 1, HOKA Clifton 9..."
                            required
                            className="h-9"
                          />
                        ) : (
                          <>
                            <ProductNameField
                              id={`${id}-name`}
                              value={name}
                              onChange={(next) => {
                                setName(next);
                                // Renaming it away from the picked shoe drops the "copied from" note.
                                setCopiedFrom((prev) =>
                                  prev &&
                                  next.trim().toLowerCase() !==
                                    prev.name.trim().toLowerCase()
                                    ? null
                                    : prev,
                                );
                              }}
                              products={products}
                              onPick={copyFrom}
                              placeholder="e.g. Nike Air Force 1, HOKA Clifton 9..."
                            />
                          </>
                        )}
                      </Field>

                      <Field className="gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor={`${id}-compare`}>
                            {a.products.compareAt}
                          </FieldLabel>
                          {liveDiscount && (
                            <Badge className="h-4.5 bg-primary px-1.5 text-[10px] text-primary-foreground tabular-nums">
                              -{liveDiscount}%
                            </Badge>
                          )}
                        </div>
                        <InputGroup className="h-9">
                          <MoneyControl
                            id={`${id}-compare`}
                            value={compareAt}
                            onChange={setCompareAt}
                            emptyZero
                            className="text-start tabular-nums"
                          />
                          <InputGroupAddon align="inline-end">
                            <InputGroupText>
                              {currency}
                            </InputGroupText>
                          </InputGroupAddon>
                        </InputGroup>
                      </Field>

                      <Field className="gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor={`${id}-price`}>
                            {a.products.price}
                          </FieldLabel>
                          <span className="text-[10px] text-muted-foreground">
                            {a.products.zeroPriceHint}
                          </span>
                        </div>
                        <InputGroup className="h-9">
                          <MoneyControl
                            id={`${id}-price`}
                            value={price}
                            onChange={setPrice}
                            emptyZero
                            className="text-start tabular-nums"
                          />
                          <InputGroupAddon align="inline-end">
                            <InputGroupText>
                              {currency}
                            </InputGroupText>
                          </InputGroupAddon>
                        </InputGroup>
                      </Field>

                      {/* Searchable category picker; "Add category" creates one from the typed name */}
                      <Field className="gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <FieldLabel htmlFor={`${id}-category`}>
                            {a.products.category}
                            <span className="text-muted-foreground">*</span>
                          </FieldLabel>
                          <LabelAddButton
                            label={a.products.addCategory}
                            onClick={() => setAddCatName("")}
                          />
                        </div>
                        <ComboboxField
                          id={`${id}-category`}
                          value={category || null}
                          onValueChange={(v) =>
                            setCategory((v ?? "") as CategoryId)
                          }
                          options={categoryOptions}
                          placeholder={a.products.searchCategory}
                          emptyText={a.products.noCategoryMatch}
                          onCreate={(query) => setAddCatName(query)}
                          createLabel={a.products.addCategory}
                        />
                      </Field>
                    </div>

                    {/* Top-right w-1/3 multi-upload & drag-reorder photo pod */}
                    <section
                      aria-label={a.products.imagesTitle}
                      className="order-first w-full max-w-[15rem] space-y-1.5 @md:order-none @md:col-span-1 @md:max-w-none"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-xs font-medium leading-5 text-foreground">
                          {a.products.imagesTitle}
                          {!fallbackPhoto && <span className="ms-0.5 text-muted-foreground">*</span>}
                        </span>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold leading-none text-muted-foreground tabular-nums">
                          {photoCount}/{PHOTO_SLOTS.length}
                        </span>
                      </div>

                      <div className="rounded-lg border bg-muted/25 p-1.5">
                        <div className="grid grid-cols-4 gap-1.5">
                          {PHOTO_SLOTS.map((slotIndex) => {
                            const isMain = slotIndex === 0;
                            const imgRef = allPhotos[slotIndex] ?? "";
                            const slotKey = isMain
                              ? "main"
                              : `opt-${slotIndex - 1}`;
                            const slotLabel = isMain
                              ? a.products.mainImage
                              : `${a.products.childImage} ${slotIndex}`;
                            const isBusy = uploadingSlots.includes(slotIndex);
                            const isDragging = draggedSlot === slotIndex;
                            const isDragOver =
                              dragOverSlot === slotIndex &&
                              draggedSlot !== slotIndex;

                            return (
                              <div
                                key={slotKey}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect =
                                    draggedSlot !== null ? "move" : "copy";
                                  if (dragOverSlot !== slotIndex) {
                                    setDragOverSlot(slotIndex);
                                  }
                                }}
                                onDragLeave={(e) => {
                                  if (
                                    !e.currentTarget.contains(
                                      e.relatedTarget as Node | null,
                                    )
                                  ) {
                                    setDragOverSlot((prev) =>
                                      prev === slotIndex ? null : prev,
                                    );
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  setDragOverSlot(null);
                                  const rawFrom =
                                    e.dataTransfer.getData(DRAG_SLOT_MIME);
                                  const fromSlot =
                                    draggedSlot ??
                                    (rawFrom !== ""
                                      ? Number(rawFrom)
                                      : Number.NaN);
                                  setDraggedSlot(null);
                                  if (
                                    Number.isInteger(fromSlot) &&
                                    fromSlot >= 0 &&
                                    fromSlot < PHOTO_SLOTS.length
                                  ) {
                                    moveImage(fromSlot, slotIndex);
                                    return;
                                  }
                                  void handleFilesUpload(
                                    slotIndex,
                                    e.dataTransfer.files,
                                  );
                                }}
                                className={cn(
                                  "group/slot relative min-w-0",
                                  isMain
                                    ? "col-span-4 aspect-[5/4]"
                                    : "aspect-square",
                                )}
                              >
                                <input
                                  ref={(el) => {
                                    fileInputRefs.current[slotKey] = el;
                                  }}
                                  type="file"
                                  accept="image/*"
                                  multiple={!imgRef}
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleFilesUpload(
                                      slotIndex,
                                      e.target.files,
                                    );
                                    e.target.value = "";
                                  }}
                                />
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  aria-label={slotLabel}
                                  title={slotLabel}
                                  draggable={Boolean(imgRef && !isBusy)}
                                  onClick={() => {
                                    if (!isBusy) {
                                      fileInputRefs.current[slotKey]?.click();
                                    }
                                  }}
                                  onDragStart={(e) => {
                                    if (!imgRef || isBusy) {
                                      e.preventDefault();
                                      return;
                                    }
                                    setDraggedSlot(slotIndex);
                                    e.dataTransfer.effectAllowed = "move";
                                    e.dataTransfer.setData(
                                      DRAG_SLOT_MIME,
                                      String(slotIndex),
                                    );
                                  }}
                                  onDragEnd={() => {
                                    setDraggedSlot(null);
                                    setDragOverSlot(null);
                                  }}
                                  className={cn(
                                    "relative flex size-full cursor-pointer items-center justify-center overflow-hidden border bg-card transition-all outline-none",
                                    isMain ? "rounded-md" : "rounded-[5px]",
                                    imgRef
                                      ? "border-border hover:border-foreground/40"
                                      : isMain
                                        ? "border-dashed border-foreground/25 text-muted-foreground hover:border-foreground/50 hover:bg-muted/30 hover:text-foreground"
                                        : "border-dashed border-border bg-card/70 text-muted-foreground/70 hover:border-foreground/40 hover:bg-card hover:text-foreground",
                                    imgRef &&
                                      photoCount > 1 &&
                                      !isBusy &&
                                      "cursor-grab active:cursor-grabbing",
                                    isDragging && "scale-[0.97] opacity-45",
                                    isDragOver && "border-primary bg-primary/5",
                                  )}
                                >
                                  {imgRef ? (
                                    <Image
                                      src={resolveProductImageSrc(imgRef)}
                                      alt={slotLabel}
                                      fill
                                      draggable={false}
                                      sizes={isMain ? "240px" : "64px"}
                                      className={cn(
                                        "pointer-events-none select-none object-cover",
                                      )}
                                    />
                                  ) : isMain ? (
                                    <span className="flex flex-col items-center gap-1.5 px-2 text-center">
                                      {isBusy ? (
                                        <Loader2 className="size-5 animate-spin" />
                                      ) : (
                                        <ImagePlus className="size-5 opacity-75" />
                                      )}
                                      <span className="text-[11px] font-medium leading-none">
                                        {a.products.uploadPhoto}
                                      </span>
                                    </span>
                                  ) : isBusy ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Plus className="size-3.5" />
                                  )}
                                  {isMain && imgRef && (
                                    <span className="pointer-events-none absolute top-1.5 start-1.5 inline-flex items-center gap-0.5 rounded bg-primary/90 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wide text-primary-foreground">
                                      <Star className="size-2.5 fill-current" />
                                      {a.products.main}
                                    </span>
                                  )}
                                  {isBusy && imgRef && (
                                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60">
                                      <Loader2
                                        className={cn(
                                          "animate-spin",
                                          isMain ? "size-5" : "size-3.5",
                                        )}
                                      />
                                    </span>
                                  )}
                                </button>

                                {imgRef && !isBusy && (
                                  <button
                                    type="button"
                                    onClick={() => clearSlot(slotIndex)}
                                    aria-label={a.products.removeImage}
                                    title={a.products.removeImage}
                                    className={cn(
                                      "absolute z-10 flex cursor-pointer items-center justify-center rounded-full bg-background/95 text-muted-foreground shadow-xs backdrop-blur-xs transition-all hover:bg-primary hover:text-primary-foreground",
                                      isMain
                                        ? "top-1.5 end-1.5 size-5 @md:opacity-0 @md:group-hover/slot:opacity-100 @md:group-focus-within/slot:opacity-100"
                                        : "-top-1 -end-1 size-4 @md:opacity-0 @md:group-hover/slot:opacity-100 @md:group-focus-within/slot:opacity-100",
                                    )}
                                  >
                                    <X
                                      className={isMain ? "size-3" : "size-2.5"}
                                    />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </section>
                  </div>

                  <div className="grid grid-cols-1 gap-4 @sm:grid-cols-2">
                    <Field className="gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor={`${id}-brand`}>
                          {a.products.brand}
                          <span className="text-muted-foreground">*</span>
                        </FieldLabel>
                        {can("brands", "create") && (
                          <LabelAddButton
                            label={a.brands.add}
                            onClick={() => setAddingBrand(true)}
                          />
                        )}
                      </div>
                      <Select
                        items={brands.map((b) => ({
                          value: b.id,
                          label: b.name,
                        }))}
                        value={brand || null}
                        onValueChange={(v) => v && setBrand(v as BrandId)}
                      >
                        <SelectTrigger
                          id={`${id}-brand`}
                          className="h-9 w-full"
                        >
                          <SelectValue
                            placeholder={
                              <span className="text-muted-foreground">
                                {a.products.pickBrand}
                              </span>
                            }
                          />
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

                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-video`}>
                        {a.products.videoUrl}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({a.common.optional})
                        </span>
                      </FieldLabel>
                      <InputGroup className="h-9">
                        <InputGroupAddon align="inline-start">
                          <Link2 className="size-3.5" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id={`${id}-video`}
                          type="url"
                          dir="ltr"
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          placeholder="https://instagram.com/..."
                          className="text-start"
                        />
                      </InputGroup>
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
                    <FieldSet className="gap-1.5">
                      <FieldLegend variant="label" className="mb-0">
                        {a.products.gender}
                      </FieldLegend>
                      <ToggleGroup
                        variant="outline"
                        size="sm"
                        value={[gender]}
                        onValueChange={(next) =>
                          next.length > 0 &&
                          setGender(next[next.length - 1] as Gender)
                        }
                        className="w-full"
                      >
                        {GENDERS.map((g) => (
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

                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-featured`}>
                        {a.products.featured}
                      </FieldLabel>
                      <div className="flex h-9 items-center justify-between gap-3 rounded-lg border border-input bg-card px-3 transition-colors hover:border-foreground/30 dark:bg-input/30">
                        <label
                          htmlFor={`${id}-featured`}
                          className="min-w-0 flex-1 cursor-pointer truncate text-xs text-muted-foreground"
                        >
                          {a.products.featuredHint}
                        </label>
                        <Switch
                          id={`${id}-featured`}
                          checked={featured}
                          onCheckedChange={setFeatured}
                        />
                      </div>
                    </Field>
                  </div>

                  {(settings.sellUsed || settings.sellOutlet) && (
                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-condition`}>{copy.condition}</FieldLabel>
                      <Select value={condition} onValueChange={(value) => {
                        if (value === "new" || value === "used" || value === "outlet") setCondition(value);
                      }}>
                        <SelectTrigger id={`${id}-condition`} className="w-full">
                          <SelectValue>{copy.conditions[condition]}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {conditions.map((value) => <SelectItem key={value} value={value}>{copy.conditions[value]}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                  {settings.showColorways && (
                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-colorway`}>{a.products.colorway} ({a.common.optional})</FieldLabel>
                      <Input id={`${id}-colorway`} value={colorway} onChange={(event) => setColorway(event.target.value)} />
                    </Field>
                  )}
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor={`${id}-desc`}>
                      {a.products.description}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({a.common.optional})
                      </span>
                    </FieldLabel>
                    <Textarea
                      id={`${id}-desc`}
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="resize-none"
                    />
                  </Field>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Side Column: stock per size */}
          <div className="space-y-6 xl:col-span-4 xl:sticky xl:top-4">
            {/* Colors, then sizes with their pair count (per color, when there are colors) */}
            <Card>
              <CardContent className="space-y-4">
                {productToEdit && (multiColor || (showColorPicker && shoeColors.length > 1)) && (
                  <ShoeColorPicker
                    variants={shoeColors}
                    isActive={(v) =>
                      v.product.slug === productToEdit.slug &&
                      (!multiColor || v.color?.id === activeColorId)
                    }
                    onPick={pickShoeColor}
                  />
                )}
                {showColorPicker && (multiColor ? (
                  // Changes the picked color; a fresh select per color keeps its custom colors right.
                  <ProductColorSelect
                    key={activeColorId}
                    id={`${id}-color`}
                    value={activeColor}
                    onChange={replaceActiveColor}
                    taken={[...takenColors, ...colors.map((c) => c.id)]}
                    allowNone={false}
                  />
                ) : (
                  <ProductColorSelect
                    id={`${id}-color`}
                    value={colors[0] ?? null}
                    onChange={changeColor}
                    taken={takenColors}
                  />
                ))}
                {settings.colorDisplay === "product" && <Field>
                  <FieldLabel htmlFor={`${id}-color-picker`}>{a.colors.pickerStyle}</FieldLabel>
                  <Select
                    value={colorPicker}
                    onValueChange={(value) => {
                      if (value === "swatches" || value === "photos") setColorPicker(value);
                    }}
                  >
                    <SelectTrigger
                      id={`${id}-color-picker`}
                      aria-describedby={colorPicker === "photos" ? `${id}-color-picker-hint` : undefined}
                      className="w-full"
                    >
                      <SelectValue>{colorPicker === "photos" ? a.colors.pickerPhotos : a.colors.pickerSwatches}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="swatches">{a.colors.pickerSwatches}</SelectItem>
                      <SelectItem value="photos">{a.colors.pickerPhotos}</SelectItem>
                    </SelectContent>
                  </Select>
                  {colorPicker === "photos" && (
                    <FieldDescription id={`${id}-color-picker-hint`}>{a.colors.pickerPhotoHint}</FieldDescription>
                  )}
                </Field>}
                {photoMode === "photos" && multiColor && activeColor && (
                  <Field>
                    <FieldLabel htmlFor={`${id}-color-photo`}>
                      {a.colors.colorPhoto} · {colorName(activeColor, locale)}
                    </FieldLabel>
                    <div className="flex items-center gap-2">
                      {activeColor.image && (
                        <div className="relative size-10 shrink-0 overflow-hidden rounded border bg-muted">
                          <Image src={resolveProductImageSrc(activeColor.image)} alt="" fill sizes="40px" className="object-cover" />
                        </div>
                      )}
                      <Input
                        id={`${id}-color-photo`}
                        type="file"
                        accept="image/*"
                        disabled={uploadingColorPhoto}
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0];
                          event.currentTarget.value = "";
                          if (file) void uploadColorPhoto(activeColor.id, file);
                        }}
                      />
                      {activeColor.image && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={uploadingColorPhoto}
                          aria-label={a.products.removeImage}
                          onClick={() => setColorPhoto(activeColor.id, undefined)}
                        >
                          <X />
                        </Button>
                      )}
                    </div>
                  </Field>
                )}
                <div className="space-y-2  pt-4">
                  <div className="flex items-center justify-between gap-2 text-sm font-medium">
                    {a.products.sizesAndPairs}
                    {multiColor && activeColor && (
                      <ColorTag color={activeColor} className="text-xs" />
                    )}
                  </div>
                  <SizeStockEditor
                    // A fresh editor per color, so a half-typed custom size doesn't carry over.
                    key={multiColor ? activeColorId : "sizes"}
                    rows={editorRows}
                    onChange={setEditorRows}
                    hideSummary
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {addingBrand && (
        <BrandForm
          brand={null}
          onClose={() => setAddingBrand(false)}
          onCreated={(created) => setBrand(created.id)}
        />
      )}

      {/* Quick Add Category Dialog */}
      {addCatName !== null && (
        <AddCategoryDialog
          initialName={addCatName}
          onClose={() => setAddCatName(null)}
          onCreated={(createdId) => {
            setCategory(createdId);
            toast.success(a.products.categoryAdded);
          }}
          addCategory={addCategory}
        />
      )}

      {/* Confirm Delete Dialog */}
      {isEditing && productToEdit && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onConfirm={() => {
            deleteProduct(productToEdit.slug);
            logActivity({
              module: "products",
              action: "delete",
              target: productToEdit.name,
              targetId: productToEdit.slug,
            });
            toast.success(a.common.deleted);
            router.push(href("/admin/products/"));
          }}
        />
      )}
    </>
  );
}

/**
 * Every color a shoe comes in, each with its photo; exactly one is picked.
 * Picking another product's color opens that product, with its own photos and
 * stock; picking one of this product's colors shows that color's sizes.
 */
function ShoeColorPicker({
  variants,
  isActive,
  onPick,
}: {
  variants: Variant[];
  isActive: (variant: Variant) => boolean;
  onPick: (variant: Variant) => void;
}) {
  const { a } = useAdminI18n();
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">{a.colors.shoeColors}</div>
      <div
        role="radiogroup"
        aria-label={a.colors.shoeColors}
        className="flex flex-wrap gap-1.5"
      >
        {variants.map((variant) => {
          const active = isActive(variant);
          const { color } = variant;
          return (
            <button
              key={variant.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPick(variant)}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border ps-0.5 pe-3 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-card"
                  : "bg-card hover:border-foreground/40",
              )}
            >
              <span className="relative size-8 shrink-0 overflow-hidden rounded-full border bg-background">
                <Image
                  src={productImage(variant.product, color)}
                  alt=""
                  fill
                  sizes="32px"
                  className="object-cover"
                />
              </span>
              {color ? (
                <ColorTag color={color} />
              ) : (
                <span className="text-muted-foreground">
                  {a.colors.noColor}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AddCategoryDialog({
  initialName,
  onClose,
  onCreated,
  addCategory,
}: {
  /** What was typed in the category search; prefilled in the current language. */
  initialName: string;
  onClose: () => void;
  onCreated: (id: CategoryId) => void;
  addCategory: ReturnType<typeof useCategories>["addCategory"];
}) {
  const { a, locale } = useAdminI18n();
  const id = useId();
  const [nameEn, setNameEn] = useState(locale === "en" ? initialName : "");
  const [nameKu, setNameKu] = useState(locale === "ku" ? initialName : "");
  const [nameAr, setNameAr] = useState(locale === "ar" ? initialName : "");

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
    onClose();
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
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
                {locale === "en" && (
                  <span className="text-muted-foreground">*</span>
                )}
              </FieldLabel>
              <Input
                id={`${id}-cat-en`}
                dir="ltr"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Trail, Training, Football..."
                autoFocus={locale === "en"}
                className="h-9 text-start"
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-cat-ku`}>
                {a.products.categoryNameKu}
                {locale === "ku" && (
                  <span className="text-muted-foreground">*</span>
                )}
              </FieldLabel>
              <Input
                id={`${id}-cat-ku`}
                dir="rtl"
                value={nameKu}
                onChange={(e) => setNameKu(e.target.value)}
                placeholder="بۆ نموونە: وەرزشی، تۆپی پێ..."
                autoFocus={locale === "ku"}
                className="h-9"
              />
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor={`${id}-cat-ar`}>
                {a.products.categoryNameAr}
                {locale === "ar" && (
                  <span className="text-muted-foreground">*</span>
                )}
              </FieldLabel>
              <Input
                id={`${id}-cat-ar`}
                dir="rtl"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: رياضي، كرة قدم..."
                autoFocus={locale === "ar"}
                className="h-9"
              />
            </Field>
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-none">
            <Button type="button" variant="outline" onClick={onClose}>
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
