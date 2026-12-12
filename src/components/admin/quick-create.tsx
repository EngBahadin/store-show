"use client";

import { useState } from "react";
import { toast } from "sonner";

import { ComboboxField } from "@/components/admin/combobox";
import { ProductColorsField } from "@/components/admin/color-picker";
import { SizeStockEditor } from "@/components/admin/size-stock-editor";
import {
  ChoicePills,
  Field,
  FormDialog,
  NumberInput,
  SelectInput,
  TextInput,
} from "@/components/admin/ui";
import { type BrandId, type CategoryId, type Gender, type Product, type ProductColor } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { nextProductCode, rowsForColors, useProductActions, type SizeRow } from "@/lib/admin/product-actions";
import { logActivity, useCustomers } from "@/lib/admin/stores";
import { newId, type Customer } from "@/lib/admin/types";
import { toLatinDigits } from "@/lib/format";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";

/** Neutral stand-in photo until the seller uploads real ones from the product page. */
const PLACEHOLDER_IMAGE = "/icon.png";

const looksLikePhone = (text: string) => /^[+\d\s()-]{5,}$/.test(toLatinDigits(text).trim());

/** Adds a customer without leaving the current form; prefilled from what was searched. */
export function QuickCustomerDialog({
  initialQuery,
  onClose,
  onCreated,
}: {
  initialQuery: string;
  onClose: () => void;
  onCreated: (customer: Customer) => void;
}) {
  const { a } = useAdminI18n();
  const customers = useCustomers();
  const phoneFirst = looksLikePhone(initialQuery);

  const [name, setName] = useState(phoneFirst ? "" : initialQuery);
  const [phone, setPhone] = useState(phoneFirst ? toLatinDigits(initialQuery).trim() : "");
  const [city, setCity] = useState("Sulaymaniyah");
  const [address, setAddress] = useState("");

  const submit = () => {
    if (!name.trim() || !phone.trim()) {
      toast.error(a.common.required);
      return;
    }
    const customer: Customer = {
      id: newId("cus"),
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      address: address.trim(),
      note: "",
      vip: false,
      createdAt: new Date().toISOString(),
    };
    customers.create(customer);
    logActivity({ module: "orders", action: "create", target: customer.name, targetId: customer.id });
    toast.success(a.common.created);
    onCreated(customer);
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={a.customers.add}
      submitLabel={a.customers.add}
      onSubmit={submit}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required />
      <div className="grid grid-cols-2 gap-3">
        <TextInput
          label={a.common.phone}
          value={phone}
          onChange={setPhone}
          type="tel"
          dir="ltr"
          required
          placeholder="0750 000 0000"
        />
        <TextInput label={a.common.city} value={city} onChange={setCity} />
      </div>
      <TextInput label={a.common.address} value={address} onChange={setAddress} />
    </FormDialog>
  );
}

/**
 * Adds a product to the catalogue without leaving the order form: the
 * essentials plus sizes with their pairs. Photos and copy can follow later
 * from the product page.
 */
export function QuickProductDialog({
  initialName,
  onClose,
  onCreated,
}: {
  initialName: string;
  onClose: () => void;
  onCreated: (product: Product) => void;
}) {
  const { a, locale } = useAdminI18n();
  const { products } = useSeller();
  const { categories } = useCategories();
  const { brands } = useBrands();
  const { createProduct } = useProductActions();

  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(() => nextProductCode(products));
  const [price, setPrice] = useState(0);
  const [brand, setBrand] = useState<BrandId>("other");
  const [category, setCategory] = useState<CategoryId>("lifestyle");
  const [gender, setGender] = useState<Gender>("unisex");
  const [rows, setRows] = useState<SizeRow[]>([]);
  const [colors, setColors] = useState<ProductColor[]>([]);
  const changeColors = (next: ProductColor[]) => {
    setRows((prev) => rowsForColors(prev, colors, next));
    setColors(next);
  };

  const submit = () => {
    if (!name.trim()) {
      toast.error(a.common.required);
      return;
    }
    if (rows.length === 0) {
      toast.error(a.products.needSizes);
      return;
    }
    const product = createProduct(
      {
        name,
        code,
        price,
        brand,
        category,
        gender,
        colorway: "",
        description: "",
        featured: false,
        image: PLACEHOLDER_IMAGE,
        colors,
      },
      rows,
    );
    toast.success(a.common.created);
    onCreated(product);
    onClose();
  };

  return (
    <FormDialog
      open
      wide
      onOpenChange={(open) => !open && onClose()}
      title={a.products.add}
      submitLabel={a.products.createProduct}
      onSubmit={submit}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <TextInput label={a.products.name} value={name} onChange={setName} required />
        </div>
        <TextInput label={a.products.code} value={code} onChange={setCode} dir="ltr" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberInput
          label={a.products.price}
          value={price}
          onChange={setPrice}
          suffix={locale === "en" ? "IQD" : "د.ع"}
          hint={a.products.zeroPriceHint}
        />
        <SelectInput
          label={a.products.brand}
          value={brand}
          onChange={setBrand}
          options={brands.map((b) => ({ value: b.id, label: b.name }))}
        />
        <Field label={a.products.category}>
          <ComboboxField
            value={category}
            onValueChange={(v) => v && setCategory(v)}
            options={categories.map((c) => ({
              value: c.id,
              label: c.label[locale],
              keywords: `${c.label.en} ${c.label.ku} ${c.label.ar}`,
            }))}
            placeholder={a.products.searchCategory}
            aria-label={a.products.category}
          />
        </Field>
      </div>
      <ChoicePills
        label={a.products.gender}
        value={gender}
        onChange={setGender}
        options={(["men", "women", "unisex"] as const).map((g) => ({ value: g, label: a.products.genders[g] }))}
      />
      <ProductColorsField value={colors} onChange={changeColors} />
      <div className="space-y-2">
        <div className="text-sm font-medium">
          {a.products.sizesAndPairs}
          <span className="text-destructive ms-0.5">*</span>
        </div>
        <SizeStockEditor rows={rows} onChange={setRows} colors={colors} />
      </div>
      <p className="text-xs text-muted-foreground">{a.products.quickAddHint}</p>
    </FormDialog>
  );
}
