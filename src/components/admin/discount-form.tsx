"use client";

import { ArrowLeft, Eye, Info, Trash2, TriangleAlert, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  ChipMultiSelect,
  DiscountStatusBadge,
  DiscountValueBadge,
  ProductPicker,
  sizesText,
} from "@/components/admin/discount-parts";
import {
  ChoicePills,
  ConfirmDialog,
  Field,
  NumberInput,
  PageHeader,
  Switch,
  TextArea,
  TextInput,
} from "@/components/admin/ui";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  GENDERS,
  productImage,
  type Gender,
  type Product,
} from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSession, useStock } from "@/lib/admin/stores";
import { newId } from "@/lib/admin/types";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import {
  applyDiscount,
  coveredSizes,
  coversProduct,
  DISCOUNT_CHANNELS,
  discountStatus,
  useDiscountPricing,
  useDiscounts,
  type Discount,
  type DiscountChannel,
  type DiscountKind,
  type DiscountScope,
} from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** How many covered products the preview lists before "+N more". */
const PREVIEW_ROWS = 8;

/** ISO -> the value of a `datetime-local` input, in the browser's time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Create or edit a discount on its own page: what it takes off, what it
 * covers (whole store, brand/category/gender, or picked products, narrowed to
 * some sizes), where it applies and when it runs. The side column previews
 * the covered products at their sale price as the form changes.
 */
export function DiscountForm({ discount }: { discount?: Discount | null }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize, t } = useAdminI18n();
  const { can } = useSession();
  const { items: discounts, create, update, remove } = useDiscounts();
  const { products } = useSeller();
  const { brands } = useBrands();
  const { categories } = useCategories();
  const { qtyOf } = useStock();
  const { now } = useDiscountPricing();
  const id = useId();

  const [name, setName] = useState(discount?.name ?? "");
  const [note, setNote] = useState(discount?.note ?? "");
  const [kind, setKind] = useState<DiscountKind>(discount?.kind ?? "percent");
  const [value, setValue] = useState(discount?.value ?? 10);
  const [scope, setScope] = useState<DiscountScope>(
    discount?.scope ?? "products",
  );
  const [brandIds, setBrandIds] = useState<string[]>(discount?.brands ?? []);
  const [categoryIds, setCategoryIds] = useState<string[]>(
    discount?.categories ?? [],
  );
  const [genders, setGenders] = useState<Gender[]>(discount?.genders ?? []);
  const [picked, setPicked] = useState<string[]>(discount?.products ?? []);
  const [excluded, setExcluded] = useState<string[]>(discount?.excluded ?? []);
  const [channels, setChannels] = useState<DiscountChannel[]>(
    discount?.channels ?? [...DISCOUNT_CHANNELS],
  );
  const [startsAt, setStartsAt] = useState(() =>
    toLocalInput(discount?.startsAt ?? null),
  );
  const [endsAt, setEndsAt] = useState(() =>
    toLocalInput(discount?.endsAt ?? null),
  );
  const [enabled, setEnabled] = useState(discount?.enabled ?? true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isEditing = Boolean(discount);
  const currency = t("common.currency");

  /** The form as a discount, for the preview and the status badge. */
  const draft = useMemo<Discount>(
    () => ({
      id: discount?.id ?? "draft",
      name: name.trim(),
      note: note.trim(),
      kind,
      value,
      scope,
      brands: scope === "filters" ? brandIds : [],
      categories: scope === "filters" ? categoryIds : [],
      genders: scope === "filters" ? genders : [],
      products: scope === "products" ? picked : [],
      // Sizes are no longer picked in the form: a discount covers every size.
      sizes: [],
      excluded: scope === "products" ? [] : excluded,
      channels,
      startsAt: fromLocalInput(startsAt),
      endsAt: fromLocalInput(endsAt),
      enabled,
      createdAt: discount?.createdAt ?? "",
      updatedAt: discount?.updatedAt ?? "",
    }),
    [
      discount,
      name,
      note,
      kind,
      value,
      scope,
      brandIds,
      categoryIds,
      genders,
      picked,
      excluded,
      channels,
      startsAt,
      endsAt,
      enabled,
    ],
  );

  /** Products the rules match before exclusions: the ones worth offering to leave out. */
  const excludable = useMemo(() => {
    const open = { ...draft, excluded: [] };
    return products.filter(
      (p) => coversProduct(open, p) || excluded.includes(p.slug),
    );
  }, [products, draft, excluded]);

  const covered = useMemo(
    () =>
      products
        .map((p) => ({ product: p, sizes: coveredSizes(draft, p) }))
        .filter((row) => row.sizes.length > 0),
    [products, draft],
  );
  const coveredPairs = covered.reduce(
    (sum, row) =>
      sum + row.sizes.reduce((n, s) => n + qtyOf(row.product, s), 0),
    0,
  );

  // Other discounts still to come or running that share a product and a channel with this one.
  const overlapping = useMemo(() => {
    const slugs = new Set(covered.map((row) => row.product.slug));
    return discounts.filter(
      (d) =>
        d.id !== discount?.id &&
        discountStatus(d, now) !== "expired" &&
        d.channels.some((c) => channels.includes(c)) &&
        products.some((p) => slugs.has(p.slug) && coversProduct(d, p)),
    ).length;
  }, [discounts, discount, now, channels, products, covered]);

  const status = discountStatus(draft, now);

  const listHref = href("/admin/discounts/");
  const viewHref = (discountId: string) =>
    `${href("/admin/discounts/view/")}?id=${encodeURIComponent(discountId)}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return void toast.error(a.discounts.needName);
    if (!(value > 0)) return void toast.error(a.discounts.needValue);
    if (kind === "percent" && (value < 1 || value > 99))
      return void toast.error(a.discounts.percentRange);
    if (scope === "products" && picked.length === 0)
      return void toast.error(a.discounts.needProducts);
    if (
      scope === "filters" &&
      brandIds.length === 0 &&
      categoryIds.length === 0 &&
      genders.length === 0
    )
      return void toast.error(a.discounts.needFilters);
    if (channels.length === 0) return void toast.error(a.discounts.needChannel);
    if (draft.startsAt && draft.endsAt && draft.endsAt <= draft.startsAt) {
      return void toast.error(a.discounts.badDates);
    }

    const stamp = new Date().toISOString();
    const saved: Discount = {
      ...draft,
      id: discount?.id ?? newId("dsc"),
      createdAt: discount?.createdAt ?? stamp,
      updatedAt: stamp,
    };

    if (discount) {
      update(discount.id, saved);
      logActivity({
        module: "discounts",
        action: "update",
        target: saved.name,
        targetId: saved.id,
        ...(discount.name !== saved.name && {
          from: discount.name,
          to: saved.name,
        }),
      });
      toast.success(a.common.saved);
    } else {
      create(saved);
      logActivity({
        module: "discounts",
        action: "create",
        target: saved.name,
        targetId: saved.id,
      });
      toast.success(a.common.created);
    }
    router.push(viewHref(saved.id));
  };

  const valueLabel =
    kind === "percent"
      ? a.discounts.percentValue
      : kind === "amount"
        ? a.discounts.amountValue
        : a.discounts.fixedValue;

  return (
    <>
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <Link
            href={listHref}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5 rtl:rotate-180" />
            {a.discounts.backToDiscounts}
          </Link>
          <PageHeader
            title={isEditing ? a.discounts.edit : a.discounts.add}
            subtitle={
              isEditing ? a.discounts.editSubtitle : a.discounts.newSubtitle
            }
            actions={
              <>
                {discount && (
                  <Button
                    type="button"
                    variant="outline"
                    nativeButton={false}
                    render={<Link href={viewHref(discount.id)} />}
                  >
                    <Eye data-icon="inline-start" />
                    {a.discounts.view}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push(listHref)}
                >
                  {a.common.cancel}
                </Button>
                {discount && can("discounts", "delete") && (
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
                  {isEditing ? a.discounts.save : a.discounts.create}
                </Button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            {/* Name and note */}
            <Card>
              <CardHeader>
                <CardTitle>{a.discounts.details}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <TextInput
                  label={a.discounts.name}
                  value={name}
                  onChange={setName}
                  required
                  placeholder={a.discounts.namePlaceholder}
                  hint={a.discounts.nameHint}
                />
                <TextArea
                  label={`${a.discounts.note} (${a.common.optional})`}
                  value={note}
                  onChange={setNote}
                />
              </CardContent>
            </Card>

            {/* What it takes off */}
            <Card>
              <CardHeader>
                <CardTitle>{a.discounts.amount}</CardTitle>
                <CardDescription>{a.discounts.kindHints[kind]}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ChoicePills
                  label={a.discounts.kind}
                  value={kind}
                  onChange={(next) => {
                    setKind(next);
                    // A percentage of 50000 makes no sense, nor an amount of 15: start over.
                    if ((next === "percent") !== (kind === "percent"))
                      setValue(next === "percent" ? 10 : 5000);
                  }}
                  options={(["percent", "amount", "fixed"] as const).map(
                    (k) => ({
                      value: k,
                      label: a.discounts.kinds[k],
                    }),
                  )}
                />
                <div className="max-w-xs">
                  <NumberInput
                    label={valueLabel}
                    value={value}
                    onChange={setValue}
                    required
                    suffix={kind === "percent" ? "%" : currency}
                    hint={kind === "percent" ? undefined : a.discounts.rounding}
                  />
                </div>
              </CardContent>
            </Card>

            {/* What it covers */}
            <Card>
              <CardHeader>
                <CardTitle>{a.discounts.appliesTo}</CardTitle>
                <CardDescription>
                  {a.discounts.scopeHints[scope]}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <ChoicePills
                  label={a.discounts.appliesTo}
                  value={scope}
                  onChange={setScope}
                  // "Whole store" is no longer offered; it stays only on an
                  // older discount that was saved with it, until changed.
                  options={(
                    [
                      ...(discount?.scope === "all" ? (["all"] as const) : []),
                      "filters",
                      "products",
                    ] as const
                  ).map((s) => ({
                    value: s,
                    label: a.discounts.scopes[s],
                  }))}
                />

                {scope === "filters" && (
                  <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
                    <ChipMultiSelect
                      label={a.discounts.brands}
                      options={brands.map((b) => ({
                        value: b.id as string,
                        label: b.name,
                      }))}
                      value={brandIds}
                      onChange={setBrandIds}
                    />
                    <ChipMultiSelect
                      label={a.discounts.categories}
                      options={categories.map((c) => ({
                        value: c.id as string,
                        label: c.label[locale],
                      }))}
                      value={categoryIds}
                      onChange={setCategoryIds}
                    />
                    <ChipMultiSelect
                      label={a.discounts.genders}
                      options={GENDERS.map((g) => ({
                        value: g,
                        label: a.products.genders[g],
                      }))}
                      value={genders}
                      onChange={setGenders}
                    />
                  </div>
                )}

                {scope === "products" && (
                  <Field label={a.discounts.products} required>
                    <ProductPicker
                      products={products}
                      value={picked}
                      onChange={setPicked}
                    />
                  </Field>
                )}

                {scope !== "products" && (
                  <div className="border-t pt-4">
                    <Field
                      label={`${a.discounts.excluded} (${a.common.optional})`}
                      hint={a.discounts.excludedHint}
                    >
                      <ProductPicker
                        products={excludable}
                        value={excluded}
                        onChange={setExcluded}
                        emptyLabel={a.discounts.nothingCovered}
                      />
                    </Field>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Where and when */}
            <Card>
              <CardHeader>
                <CardTitle>{a.discounts.whereWhen}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <fieldset className="space-y-2">
                  <legend className="mb-1.5 text-sm font-medium">
                    {a.discounts.channels}
                    <span className="text-destructive" aria-hidden>
                      *
                    </span>
                  </legend>
                  {DISCOUNT_CHANNELS.map((c) => {
                    const checked = channels.includes(c);
                    return (
                      <label
                        key={c}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40",
                          checked && "border-primary/40 bg-primary/5",
                        )}
                      >
                        <Checkbox
                          className="mt-0.5"
                          checked={checked}
                          onCheckedChange={(on) =>
                            setChannels((prev) =>
                              on
                                ? DISCOUNT_CHANNELS.filter(
                                    (x) => x === c || prev.includes(x),
                                  )
                                : prev.filter((x) => x !== c),
                            )
                          }
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {a.discounts.channelNames[c]}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {a.discounts.channelHints[c]}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <DateTimeField
                    id={`${id}-start`}
                    label={a.discounts.startsAt}
                    hint={a.discounts.startHint}
                    value={startsAt}
                    onChange={setStartsAt}
                  />
                  <DateTimeField
                    id={`${id}-end`}
                    label={a.discounts.endsAt}
                    hint={a.discounts.endHint}
                    value={endsAt}
                    onChange={setEndsAt}
                    invalid={Boolean(
                      draft.startsAt &&
                      draft.endsAt &&
                      draft.endsAt <= draft.startsAt,
                    )}
                  />
                </div>

                <Switch
                  label={a.discounts.enabled}
                  hint={a.discounts.enabledHint}
                  checked={enabled}
                  onChange={setEnabled}
                />
              </CardContent>
            </Card>
          </div>

          {/* Live preview */}
          <div className="space-y-6 lg:sticky lg:top-18 lg:col-span-5 xl:col-span-4">
            <Card>
              <CardHeader>
                <CardTitle>{a.discounts.preview}</CardTitle>
                <CardDescription>{a.discounts.previewHint}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <DiscountStatusBadge status={status} />
                  <DiscountValueBadge discount={{ kind, value }} />
                  {name.trim() && (
                    <span className="truncate text-sm font-semibold">
                      {name.trim()}
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-3">
                    <dt className="text-[11px] text-muted-foreground">
                      {a.discounts.coveredProducts}
                    </dt>
                    <dd className="text-xl font-bold tabular-nums">
                      {covered.length}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-[11px] text-muted-foreground">
                      {a.discounts.coveredPairs}
                    </dt>
                    <dd className="text-xl font-bold tabular-nums">
                      {coveredPairs}
                    </dd>
                  </div>
                </dl>

                {overlapping > 0 && (
                  <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">
                    <TriangleAlert />
                    <AlertDescription className="text-xs text-current">
                      {a.discounts.overlap.replace(
                        "{count}",
                        String(overlapping),
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {covered.length === 0 ? (
                  <Alert>
                    <Info />
                    <AlertDescription className="text-xs">
                      {a.discounts.nothingCovered}
                    </AlertDescription>
                  </Alert>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {covered
                      .slice(0, PREVIEW_ROWS)
                      .map(({ product, sizes: onSizes }) => (
                        <PreviewRow
                          key={product.slug}
                          product={product}
                          sale={applyDiscount({ kind, value }, product.price)}
                          sizes={
                            onSizes.length === product.sizes.length
                              ? null
                              : onSizes
                          }
                          price={price}
                          sizeLabel={(list) =>
                            sizesText(list, fmtSize, a.discounts.sizesList)
                          }
                        />
                      ))}
                    {covered.length > PREVIEW_ROWS && (
                      <li className="px-3 py-2 text-center text-xs text-muted-foreground">
                        {a.discounts.moreProducts.replace(
                          "{count}",
                          String(covered.length - PREVIEW_ROWS),
                        )}
                      </li>
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {discount && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={a.discounts.deleteTitle.replace("{name}", discount.name)}
          body={a.discounts.deleteBody}
          onConfirm={() => {
            remove(discount.id);
            logActivity({
              module: "discounts",
              action: "delete",
              target: discount.name,
              targetId: discount.id,
            });
            toast.success(a.common.deleted);
            router.push(listHref);
          }}
        />
      )}
    </>
  );
}

function PreviewRow({
  product,
  sale,
  sizes,
  price,
  sizeLabel,
}: {
  product: Product;
  sale: number;
  /** The covered sizes, when not all of them. */
  sizes: number[] | null;
  price: (n: number) => string;
  sizeLabel: (sizes: number[]) => string;
}) {
  const unpriced = product.price <= 0;
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <span className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-white dark:bg-card">
        <Image
          src={productImage(product)}
          alt=""
          fill
          sizes="40px"
          className="object-contain p-0.5"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold">
          {product.name}
        </span>
        {sizes && (
          <span
            className="block truncate text-[11px] text-muted-foreground"
            dir="ltr"
          >
            {sizeLabel(sizes)}
          </span>
        )}
      </span>
      <span className="shrink-0 text-end tabular-nums">
        {unpriced ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <>
            <span className="block text-xs font-bold text-destructive">
              {price(sale)}
            </span>
            {sale < product.price && (
              <span className="block text-[10px] text-muted-foreground line-through">
                {price(product.price)}
              </span>
            )}
          </>
        )}
      </span>
    </li>
  );
}

function DateTimeField({
  id,
  label,
  hint,
  value,
  onChange,
  invalid,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
}) {
  const { a } = useAdminI18n();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          type="datetime-local"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid || undefined}
          className="h-9 text-start tabular-nums"
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onChange("")}
            aria-label={a.discounts.clearSelection}
            className="shrink-0 text-muted-foreground"
          >
            <X />
          </Button>
        )}
      </div>
    </Field>
  );
}
