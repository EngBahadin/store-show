"use client";

import {
  ArrowLeft,
  Check,
  Eye,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, PageHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldContent,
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
  ColorTag,
  ProductColorSelect,
} from "@/components/admin/color-picker";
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
  productImage,
  products as catalogue,
  resolveProductImageSrc,
  type BrandId,
  type CategoryId,
  type Gender,
  type Product,
  type ProductColor,
} from "@/data/products";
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
import { discountPercent, toLatinDigits } from "@/lib/format";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";
import { sameShoe, variantsOf, type Variant } from "@/lib/store/variants";
import { cn } from "@/lib/utils";

const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44];
const PHOTOS = catalogue.map((p) => p.slug);
const OPTIONAL_SLOTS = [0, 1, 2, 3] as const;

function onlyDigits(input: string) {
  return toLatinDigits(input).replace(/\D/g, "");
}

export function ProductForm({
  productToEdit,
  initialColor,
}: {
  productToEdit?: Product | null;
  /** For a product stocked in several colors: the color to open on (`?color=`). */
  initialColor?: string | null;
}) {
  const router = useRouter();
  const { a, locale, href } = useAdminI18n();
  const { can } = useSession();
  const { products, deleteProduct } = useSeller();
  const { categories, addCategory } = useCategories();
  const { brands } = useBrands();
  const { rowsOf, createProduct, saveProduct } = useProductActions();
  const id = useId();

  const isEditing = Boolean(productToEdit);
  const canDelete = can("products", "delete");

  const [name, setName] = useState(productToEdit?.name ?? "");
  const [price, setPrice] = useState(
    productToEdit && productToEdit.price > 0 ? String(productToEdit.price) : "",
  );
  const [compareAt, setCompareAt] = useState(
    productToEdit?.compareAt ? String(productToEdit.compareAt) : "",
  );
  // The color the product comes in (one per product); the pairs stay with it if it changes.
  const [colors, setColors] = useState<ProductColor[]>(
    productToEdit?.colors ?? [],
  );
  const changeColor = (next: ProductColor | null) =>
    setColors(next ? [next] : []);
  // Products saved before one-color-per-product carry several colors: their
  // stock is edited one color at a time, picked in "Colors of this shoe".
  const multiColor = colors.length > 1;
  // Each size with its own pair count (the size editor is the same with or without a color).
  const [sizeRows, setSizeRows] = useState<SizeRow[]>(() =>
    productToEdit
      ? rowsOf(productToEdit).map(({ size, pairs }) => ({ size, pairs }))
      : DEFAULT_SIZES.map((size) => ({ size, pairs: 1 })),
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
    () =>
      colors.find((c) => c.id === initialColor)?.id ?? colors[0]?.id ?? "",
  );
  const activeColor = colors.find((c) => c.id === activeColorId) ?? null;
  const editorRows = multiColor
    ? (colorSizes[activeColorId] ?? [])
    : sizeRows;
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
    setPrice(source.price > 0 ? String(source.price) : "");
    setCompareAt(source.compareAt ? String(source.compareAt) : "");
    setBrand(source.brand);
    setCategory(source.category);
    setGender(source.gender);
    setDescription(source.description[locale] ?? "");
    setVideoUrl(source.videoUrl ?? "");
    setFeatured(Boolean(source.featured));
  };

  // The storefront shows products of the same shoe as its colors (lib/store/variants).
  const sameName = (p: Product) =>
    sameShoe(p, { name }) && p.slug !== productToEdit?.slug;
  // Colors this shoe already exists in, as other products with the same name.
  const takenColors = name.trim()
    ? products.filter(sameName).flatMap((p) => (p.colors ?? []).map((c) => c.id))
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
    const color = variant.color && colorsOf(variant.product).length > 1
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

  // Gallery modal target: "main" or optional slot index 0..3
  const [galleryTarget, setGalleryTarget] = useState<"main" | number | null>(
    null,
  );
  /** Name typed into the category search when "Add category" was chosen; null = closed. */
  const [addCatName, setAddCatName] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<"main" | number | null>(
    null,
  );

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
      setOptionalImages((prev) =>
        prev.map((img, i) => (i === slot ? ref : img)),
      );
    }
  };

  const handleFileUpload = async (
    slot: "main" | number,
    file?: File | null,
  ) => {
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

  /** Empties a slot; emptying the main slot moves the first child photo up. */
  const clearSlot = (slot: "main" | number) => {
    if (slot !== "main") {
      setSlotImage(slot, "");
      return;
    }
    const next = optionalImages.findIndex(Boolean);
    if (next === -1) {
      setMainImage("");
      return;
    }
    setMainImage(optionalImages[next]);
    setOptionalImages((prev) => prev.map((img, i) => (i === next ? "" : img)));
  };

  const promoteOptionalToMain = (slotIndex: number) => {
    const chosen = optionalImages[slotIndex];
    if (!chosen) return;
    const prevMain = mainImage;
    setMainImage(chosen);
    setOptionalImages((prev) =>
      prev.map((img, i) => (i === slotIndex ? prevMain : img)),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error(a.common.required);
      return;
    }
    if (!mainImage.trim()) {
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
      compareAt: numericCompareAt,
      brand,
      category,
      gender,
      // The colorway is named after the product's color when it is saved.
      colorway: "",
      description,
      videoUrl,
      featured,
      image: mainImage,
      images: optionalImages,
      colors,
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
    "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

  const categoryOptions = categories.map((c) => ({
    value: c.id as string,
    label: c.label[locale],
    // Find a category by any of its names, whatever language the panel is in.
    keywords: `${c.label.en} ${c.label.ku} ${c.label.ar}`,
  }));

  const activeGalleryImage =
    galleryTarget === "main"
      ? mainImage
      : typeof galleryTarget === "number"
        ? (optionalImages[galleryTarget] ?? "")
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
                  onClick={() => router.push(href("/admin/products/"))}
                >
                  {a.common.cancel}
                </Button>
                {isEditing && productToEdit && canDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDelete(true)}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 data-icon="inline-start" />
                    {a.common.delete}
                  </Button>
                )}
                <Button type="submit">
                  {isEditing
                    ? a.products.saveProduct
                    : a.products.createProduct}
                </Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Main Column: photos first (visible without scrolling), then product info */}
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            {/* 5 product photos in one row: the main photo, then 4 optional ones */}
            <section className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">
                    {a.products.imagesTitle}
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {a.products.photosHint}
                  </p>
                </div>
                <Badge variant="secondary" className="shrink-0 tabular-nums">
                  {(mainImage ? 1 : 0) + optionalImages.filter(Boolean).length}{" "}
                  / 5
                </Badge>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                {(["main", ...OPTIONAL_SLOTS] as const).map((slot) => {
                  const isMain = slot === "main";
                  const imgRef = isMain ? mainImage : optionalImages[slot];
                  const slotKey = isMain ? "main" : `opt-${slot}`;
                  const slotLabel = isMain
                    ? a.products.mainImage
                    : `${a.products.childImage} ${slot + 1}`;
                  const isBusy = uploadingSlot === slot;

                  return (
                    <div key={slotKey} className="min-w-0">
                      <input
                        ref={(el) => {
                          fileInputRefs.current[slotKey] = el;
                        }}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleFileUpload(slot, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          disabled={isBusy}
                          aria-label={slotLabel}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            void handleFileUpload(
                              slot,
                              e.dataTransfer.files?.[0],
                            );
                          }}
                          className={cn(
                            "group relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden rounded-lg border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 data-popup-open:ring-2 data-popup-open:ring-primary/40",
                            imgRef
                              ? isMain
                                ? "border-primary/50 bg-muted/40"
                                : "border-border bg-muted/40 hover:border-foreground/40"
                              : "border-dashed bg-muted/20 text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                            isMain && !imgRef && "border-primary/40",
                          )}
                        >
                          {imgRef ? (
                            <Image
                              src={resolveProductImageSrc(imgRef)}
                              alt={slotLabel}
                              fill
                              sizes="160px"
                              className="object-contain p-1.5"
                            />
                          ) : (
                            <span className="flex flex-col items-center gap-1 px-1 text-center">
                              {isBusy ? (
                                <Loader2 className="size-5 animate-spin" />
                              ) : (
                                <ImagePlus className="size-5 opacity-70" />
                              )}
                              <span className="text-[10px] font-medium leading-tight">
                                {isMain ? (
                                  <>
                                    {a.products.mainImage}
                                    <span className="text-destructive"> *</span>
                                  </>
                                ) : (
                                  a.common.optional
                                )}
                              </span>
                            </span>
                          )}
                          {isMain && imgRef && (
                            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-primary py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary-foreground">
                              <Star className="size-2.5 fill-current" />
                              {a.products.main}
                            </span>
                          )}
                          {isBusy && imgRef && (
                            <span className="absolute inset-0 flex items-center justify-center bg-background/60">
                              <Loader2 className="size-5 animate-spin" />
                            </span>
                          )}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-48">
                          <DropdownMenuItem
                            onClick={() =>
                              fileInputRefs.current[slotKey]?.click()
                            }
                          >
                            <Upload />
                            {a.products.uploadPhoto}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setGalleryTarget(slot)}
                          >
                            <ImageIcon />
                            {a.products.chooseGallery}
                          </DropdownMenuItem>
                          {imgRef && !isMain && (
                            <DropdownMenuItem
                              onClick={() => promoteOptionalToMain(slot)}
                            >
                              <Star />
                              {a.products.setAsMain}
                            </DropdownMenuItem>
                          )}
                          {imgRef && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => clearSlot(slot)}
                              >
                                <Trash2 />
                                {a.products.removeImage}
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  );
                })}
              </div>
            </section>

            <Card>
              <CardHeader className="border-b">
                <CardTitle className="text-sm font-semibold">
                  {a.products.basicInfo}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup className="gap-4">
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor={`${id}-name`}>
                      {a.products.name}
                      <span className="text-destructive">*</span>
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
                        <FieldDescription className="text-xs">
                          {copiedFrom
                            ? a.products.copiedFrom.replace(
                                "{name}",
                                copiedFrom.name,
                              )
                            : a.products.nameSearchHint}
                        </FieldDescription>
                      </>
                    )}
                  </Field>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-price`}>
                        {a.products.price}
                      </FieldLabel>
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
                          <InputGroupText>
                            {locale === "en" ? "IQD" : "د.ع"}
                          </InputGroupText>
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
                          onChange={(e) =>
                            setCompareAt(onlyDigits(e.target.value))
                          }
                          placeholder="85000"
                          className="text-start tabular-nums"
                        />
                        <InputGroupAddon align="inline-end">
                          <InputGroupText>
                            {locale === "en" ? "IQD" : "د.ع"}
                          </InputGroupText>
                        </InputGroupAddon>
                      </InputGroup>
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Searchable category picker; "Add category" creates one from the typed name */}
                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-category`}>
                        {a.products.category}
                        <span className="text-destructive">*</span>
                      </FieldLabel>
                      <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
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
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-lg"
                          onClick={() => setAddCatName("")}
                          aria-label={a.products.addCategory}
                          title={a.products.addCategory}
                          className="shrink-0"
                        >
                          <Plus />
                        </Button>
                      </div>
                    </Field>

                    <Field className="gap-1.5">
                      <FieldLabel htmlFor={`${id}-brand`}>
                        {a.products.brand}
                        <span className="text-destructive">*</span>
                      </FieldLabel>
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
                  </div>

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

                  <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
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

                    <Field
                      orientation="horizontal"
                      className="rounded-lg border px-3 py-2"
                    >
                      <FieldContent className="gap-0.5">
                        <FieldLabel htmlFor={`${id}-featured`}>
                          {a.products.featured}
                        </FieldLabel>
                        <FieldDescription className="text-xs">
                          {a.products.featuredHint}
                        </FieldDescription>
                      </FieldContent>
                      <Switch
                        id={`${id}-featured`}
                        checked={featured}
                        onCheckedChange={setFeatured}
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
          </div>

          {/* Side Column: stock per size */}
          <div className="space-y-6 lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4">
            {/* Colors, then sizes with their pair count (per color, when there are colors) */}
            <Card>
              <CardContent className="space-y-4">
                {productToEdit && (multiColor || shoeColors.length > 1) && (
                  <ShoeColorPicker
                    variants={shoeColors}
                    isActive={(v) =>
                      v.product.slug === productToEdit.slug &&
                      (!multiColor || v.color?.id === activeColorId)
                    }
                    onPick={pickShoeColor}
                  />
                )}
                {multiColor ? (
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
                )}
                <div className="space-y-2 border-t pt-4">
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
            <Button
              type="button"
              variant="outline"
              onClick={() => setGalleryTarget(null)}
            >
              {a.common.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
      <div>
        <div className="text-sm font-medium">{a.colors.shoeColors}</div>
        <p className="text-xs text-muted-foreground">
          {a.colors.shoeColorsHint}
        </p>
      </div>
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
                  ? "border-primary bg-primary/10 ring-1 ring-primary"
                  : "bg-muted/40 hover:border-foreground/40",
              )}
            >
              <span className="relative size-8 shrink-0 overflow-hidden rounded-full border bg-background">
                <Image
                  src={productImage(variant.product)}
                  alt=""
                  fill
                  sizes="32px"
                  className="object-contain p-0.5"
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
                {locale === "en" && <span className="text-destructive">*</span>}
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
                {locale === "ku" && <span className="text-destructive">*</span>}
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
                {locale === "ar" && <span className="text-destructive">*</span>}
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
