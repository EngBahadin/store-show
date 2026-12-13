"use client";

import { ChevronDown, Image as ImageIcon, Trash2 } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  type BrandId,
  type CategoryId,
  type Gender,
  products as catalogue,
  type Product,
} from "@/data/products";
import { formatSize, toLatinDigits } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";

const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44];
const DEFAULT_IMAGE = "adidas-x9000-l4-black-red";
/** Every photo that ships with the site, for the picker. */
const PHOTOS = catalogue.map((p) => p.slug);
const AVAILABLE_SIZES = [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48];

/** Keeps a money field to bare Latin digits, whatever script it was typed in. */
function onlyDigits(input: string) {
  return toLatinDigits(input).replace(/\D/g, "");
}

interface ProductEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productToEdit?: Product | null;
}

export function ProductEditor({
  open,
  onOpenChange,
  productToEdit,
}: ProductEditorProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-lg p-0 gap-0 overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Mounted only while open, and keyed by the product being edited, so
            the fields below can initialise straight from `productToEdit`
            instead of being reset by an effect.
            https://react.dev/learn/you-might-not-need-an-effect */}
        {open && (
          <ProductEditorForm
            key={productToEdit?.slug ?? "__new__"}
            onOpenChange={onOpenChange}
            productToEdit={productToEdit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ProductEditorForm({
  onOpenChange,
  productToEdit,
}: Omit<ProductEditorProps, "open">) {
  const { locale } = useI18n();
  const { products, addProduct, updateProduct, deleteProduct } = useSeller();
  const { brands } = useBrands();
  const { categories } = useCategories();
  const id = useId();
  const t = (ku: string, en: string, ar = en) => (locale === "ku" ? ku : locale === "ar" ? ar : en);

  const isEditing = !!productToEdit;

  const [name, setName] = useState(productToEdit?.name ?? "");
  const [price, setPrice] = useState(
    productToEdit && productToEdit.price > 0 ? String(productToEdit.price) : "",
  );
  const [compareAt, setCompareAt] = useState(
    productToEdit?.compareAt ? String(productToEdit.compareAt) : "",
  );
  const [selectedSizes, setSelectedSizes] = useState<number[]>(
    productToEdit?.sizes ?? DEFAULT_SIZES,
  );
  const [gender, setGender] = useState<Gender>(productToEdit?.gender ?? "men");
  const [category, setCategory] = useState<CategoryId>(
    productToEdit?.category ?? "lifestyle",
  );
  const [brand, setBrand] = useState<BrandId>(productToEdit?.brand ?? "adidas");
  const [videoUrl, setVideoUrl] = useState(productToEdit?.videoUrl ?? "");
  const [selectedImage, setSelectedImage] = useState(
    productToEdit ? (productToEdit.image ?? productToEdit.slug) : DEFAULT_IMAGE,
  );
  const [pickerOpen, setPickerOpen] = useState(!productToEdit);
  const [showMore, setShowMore] = useState(false);


  const handleSave = () => {
    if (!name.trim()) {
      toast.error(
        locale === "ku"
          ? "تکایە ناوی کاڵا بنووسە"
          : "Please enter product name",
      );
      return;
    }

    const numericPrice = parseInt(price, 10) || 0;
    const numericCompareAt = compareAt ? parseInt(compareAt, 10) : undefined;

    if (isEditing && productToEdit) {
      updateProduct(productToEdit.slug, {
        name,
        price: numericPrice,
        compareAt: numericCompareAt,
        sizes: selectedSizes,
        gender,
        category,
        brand,
        videoUrl: videoUrl || undefined,
        image: selectedImage === productToEdit.slug ? undefined : selectedImage,
      });
      toast.success(
        locale === "ku" ? "گۆڕانکارییەکان پاشەکەوت کران" : "Product updated",
      );
    } else {
      // The slug is the product's id, so it must be unique even when two
      // listings share a catalogue photo; the photo goes in `image`.
      let slug = `${selectedImage}-${Date.now().toString(36)}`;
      while (products.some((p) => p.slug === slug)) slug += "x";
      const newProduct: Product = {
        slug,
        image: selectedImage,
        name,
        brand,
        category,
        gender,
        code: `RV-${Math.floor(2000 + Math.random() * 900)}`,
        price: numericPrice,
        compareAt: numericCompareAt,
        colorway: {
          en: "Custom Colorway",
          ku: "ڕەنگی تایبەت",
          ar: "لون مخصص",
        },
        description: {
          en: "Fresh addition to the RAVEN collection.",
          ku: "بەرهەمێکی نوێ بۆ کۆلێکشنەکە.",
          ar: "إضافة جديدة لمجموعة ريفن.",
        },
        sizes: selectedSizes,
        soldOutSizes: [],
        stock: selectedSizes.length,
        rating: 5.0,
        reviews: 1,
        addedAt: new Date().toISOString(),
        popularity: 90,
        videoUrl: videoUrl || undefined,
      };
      addProduct(newProduct);
      toast.success(
        locale === "ku" ? "کاڵای نوێ زیادکرا" : "Product added to store",
      );
    }

    onOpenChange(false);
  };

  const handleDelete = () => {
    if (productToEdit) {
      deleteProduct(productToEdit.slug);
      toast.success(locale === "ku" ? "کاڵاکە سڕایەوە" : "Product deleted");
      onOpenChange(false);
    }
  };

  const pressed =
    "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

  return (
    <>
      <DialogHeader className="p-4 pe-12 border-b">
        <DialogTitle className="text-base font-semibold">
          {isEditing ? t("دەستکاری کاڵا", "Edit product", "تعديل المنتج") : t("زیادکردنی کاڵا", "Add product", "إضافة منتج")}
        </DialogTitle>
      </DialogHeader>

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        <FieldGroup className="flex-1 gap-5 overflow-y-auto p-5">
          {/* Photo — a static site can't take uploads, so a listing reuses a
              photo already in /public/products. */}
          <div className="space-y-2">
            <div className="relative h-40 w-full overflow-hidden rounded-lg border bg-muted">
              <Image
                src={`/products/${selectedImage}.webp`}
                alt={name || "Product"}
                fill
                sizes="(max-width: 640px) 100vw, 512px"
                className="object-contain p-2"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPickerOpen((v) => !v)}
                aria-expanded={pickerOpen}
                className="absolute bottom-2.5 end-2.5 bg-background/90 backdrop-blur-xs"
              >
                <ImageIcon data-icon="inline-start" />
                {t("گۆڕینی وێنە", "Change photo", "تغيير الصورة")}
              </Button>
            </div>
            {pickerOpen && (
              <ToggleGroup
                value={[selectedImage]}
                onValueChange={(next) => next.length > 0 && setSelectedImage(next[next.length - 1] as string)}
                spacing={1}
                aria-label={t("گۆڕینی وێنە", "Change photo", "تغيير الصورة")}
                className="grid max-h-36 w-full grid-cols-6 gap-1.5 overflow-y-auto rounded-lg border p-1.5"
              >
                {PHOTOS.map((photo) => (
                  <ToggleGroupItem
                    key={photo}
                    value={photo}
                    aria-label={photo}
                    className="relative aspect-square h-auto min-w-0 overflow-hidden border-2 border-transparent bg-muted p-0 aria-pressed:border-primary aria-pressed:bg-muted"
                  >
                    <Image src={`/products/${photo}.webp`} alt="" fill sizes="64px" className="object-contain p-0.5" />
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </div>

          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-name`}>{t("ناوی کاڵا", "Product name", "اسم المنتج")}</FieldLabel>
            <Input
              id={`${id}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nike Air Max, Jordan 4..."
              className="h-9"
            />
          </Field>

          <Field className="gap-1.5">
            <FieldLabel htmlFor={`${id}-price`}>{t("نرخ", "Price", "السعر")}</FieldLabel>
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

          {/* Sizes (Screen 12) */}
          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              {t("قەبارەکان (دەستنیشانی بکە)", "Available sizes", "المقاسات المتوفرة")}
            </FieldLegend>
            <ToggleGroup
              multiple
              variant="outline"
              spacing={2}
              value={selectedSizes.map(String)}
              onValueChange={(next) => setSelectedSizes(next.map(Number).sort((x, y) => x - y))}
              className="flex-wrap"
            >
              {AVAILABLE_SIZES.map((size) => (
                <ToggleGroupItem key={size} value={String(size)} className={`size-9 tabular-nums ${pressed}`}>
                  {formatSize(size)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </FieldSet>

          {/* More details (Screen 12) */}
          <Collapsible open={showMore} onOpenChange={setShowMore} className="border-y py-1">
            <CollapsibleTrigger
              render={
                <Button variant="ghost" className="w-full justify-between px-0 hover:bg-transparent">
                  {t("وردەکاری زیاتر", "More details", "تفاصيل إضافية")}
                  <ChevronDown className={`text-muted-foreground transition-transform ${showMore ? "rotate-180" : ""}`} />
                </Button>
              }
            />
            <CollapsibleContent className="space-y-4 pt-3 pb-3">
              <Field orientation="horizontal" className="justify-between">
                <FieldLabel>{t("بەش", "Gender", "القسم")}</FieldLabel>
                <ToggleGroup
                  variant="outline"
                  size="sm"
                  value={[gender]}
                  onValueChange={(next) => next.length > 0 && setGender(next[next.length - 1] as Gender)}
                >
                  {(["men", "women", "kids", "unisex"] as const).map((g) => (
                    <ToggleGroupItem key={g} value={g} className={pressed}>
                      {g === "men" ? t("پیاوان", "Men", "رجال") : g === "women" ? t("ژنان", "Women", "نساء") : g === "kids" ? t("منداڵان", "Kids", "أطفال") : "Unisex"}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-brand`}>{t("براند", "Brand", "العلامة")}</FieldLabel>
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
                <Field className="gap-1.5">
                  <FieldLabel htmlFor={`${id}-category`}>{t("جۆر", "Category", "الفئة")}</FieldLabel>
                  <Select
                    items={categories.map((c) => ({ value: c.id, label: c.label[locale] }))}
                    value={category}
                    onValueChange={(v) => v && setCategory(v as CategoryId)}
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
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field className="gap-1.5">
                <FieldLabel htmlFor={`${id}-compare`}>
                  {t("نرخی سەرەکی پێش داشکاندن (ئارەزوومەندانە)", "Original price before discount", "السعر قبل التخفيض")}
                </FieldLabel>
                <Input
                  id={`${id}-compare`}
                  inputMode="numeric"
                  dir="ltr"
                  value={compareAt}
                  onChange={(e) => setCompareAt(onlyDigits(e.target.value))}
                  placeholder="85000"
                  className="h-9 text-start tabular-nums"
                />
              </Field>

              <Field className="gap-1.5">
                <FieldLabel htmlFor={`${id}-video`}>
                  {t("لینکی ڤیدیۆی کاڵا (ئارەزوومەندانە)", "Video link (optional)", "رابط الفيديو (اختياري)")}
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
            </CollapsibleContent>
          </Collapsible>
        </FieldGroup>

        <DialogFooter className="mx-0 mb-0 rounded-none">
          {isEditing && (
            <Button variant="destructive" onClick={handleDelete} className="sm:me-auto">
              <Trash2 data-icon="inline-start" />
              {t("سڕینەوەی کاڵا", "Delete product", "حذف المنتج")}
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("پاشگەزبوونەوە", "Cancel", "إلغاء")}
          </Button>
          <Button type="submit">{t("پاشەکەوتکردن", "Save product", "حفظ المنتج")}</Button>
        </DialogFooter>
      </form>
    </>
  );
}
