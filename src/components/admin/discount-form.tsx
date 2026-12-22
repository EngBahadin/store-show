"use client";

import { Eye, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "@/components/admin/back-link";
import { MoneyInput } from "@/components/admin/money-input";
import { ProductPicker } from "@/components/admin/discount-parts";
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
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useGoBack } from "@/lib/admin/use-go-back";
import { useDirty } from "@/lib/admin/use-dirty";
import { useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSession } from "@/lib/admin/stores";
import { newId } from "@/lib/admin/types";
import {
  coversProduct,
  EDITABLE_CHANNELS,
  normaliseCode,
  useDiscounts,
  type Discount,
  type DiscountChannel,
  type DiscountKind,
} from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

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
 * Create or edit a discount on its own page: the products it covers (picked
 * from a list filtered by brand, category, gender, stock and sales), an
 * optional coupon code it needs, where it applies and when it runs. The
 * settings sit in one column; the product list sits beside them in a pane
 * pinned to the screen height that scrolls on its own, so the page stays short.
 */
export function DiscountForm({ discount }: { discount?: Discount | null }) {
  const router = useRouter();
  const { a, href, currencyCode, fromCurrency } = useAdminI18n();
  const { can } = useSession();
  const { items: discounts, create, update, remove } = useDiscounts();
  const { products } = useSeller();
  const id = useId();

  const [name, setName] = useState(discount?.name ?? "");
  const [note, setNote] = useState(discount?.note ?? "");
  const [kind, setKind] = useState<DiscountKind>(discount?.kind ?? "percent");
  const [value, setValue] = useState(discount?.value ?? 10);
  // Discounts are always a list of picked products now. One saved by brand,
  // category or gender (or for the whole store) opens with the products it
  // covers already ticked, and is saved as that list.
  const [picked, setPicked] = useState<string[]>(() =>
    !discount
      ? []
      : discount.scope === "products"
        ? discount.products
        : products.filter((p) => coversProduct(discount, p)).map((p) => p.slug),
  );
  const [code, setCode] = useState(discount?.code ?? "");
  const [channels, setChannels] = useState<DiscountChannel[]>(() => {
    const kept = (discount?.channels ?? []).filter((c) =>
      EDITABLE_CHANNELS.includes(c),
    );
    return kept.length > 0 ? kept : [...EDITABLE_CHANNELS];
  });
  const [startsAt, setStartsAt] = useState(() =>
    toLocalInput(discount?.startsAt ?? null),
  );
  const [endsAt, setEndsAt] = useState(() =>
    toLocalInput(discount?.endsAt ?? null),
  );
  const [enabled, setEnabled] = useState(discount?.enabled ?? true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isEditing = Boolean(discount);
  const priceStep = discount?.kind === kind && discount.value === value
    ? discount.priceStep
    : currencyCode === "USD" ? 1 : undefined;

  /** The form as a discount, as it will be saved. */
  const draft = useMemo<Discount>(
    () => ({
      id: discount?.id ?? "draft",
      name: name.trim(),
      note: note.trim(),
      kind,
      value,
      priceStep,
      scope: "products",
      brands: [],
      categories: [],
      genders: [],
      products: picked,
      // Sizes are no longer picked in the form: a discount covers every size.
      sizes: [],
      excluded: [],
      channels,
      code: normaliseCode(code),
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
      priceStep,
      picked,
      code,
      channels,
      startsAt,
      endsAt,
      enabled,
    ],
  );

  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty(draft);

  const listHref = href("/admin/discounts/");
  const goBack = useGoBack(listHref);
  const viewHref = (discountId: string) =>
    `${href("/admin/discounts/view/")}?id=${encodeURIComponent(discountId)}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return void toast.error(a.discounts.needName);
    if (!(value > 0)) return void toast.error(a.discounts.needValue);
    if (kind === "percent" && (value < 1 || value > 99))
      return void toast.error(a.discounts.percentRange);
    if (picked.length === 0) return void toast.error(a.discounts.needProducts);
    if (channels.length === 0) return void toast.error(a.discounts.needChannel);
    if (
      draft.code &&
      discounts.some(
        (d) => d.id !== discount?.id && normaliseCode(d.code) === draft.code,
      )
    )
      return void toast.error(a.discounts.couponTaken);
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
          <BackLink fallback={listHref}>{a.discounts.backToDiscounts}</BackLink>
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
                  onClick={() => goBack()}
                >
                  {a.common.cancel}
                </Button>
                {discount && can("discounts", "delete") && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 data-icon="inline-start" />
                    {a.common.delete}
                  </Button>
                )}
                <Button type="submit" disabled={isEditing && !dirty}>
                  {isEditing ? a.discounts.save : a.discounts.create}
                </Button>
              </>
            }
          />
        </div>

        {/*
          Two panes instead of one long page: the settings on one side, and on
          large screens the product list beside them, pinned to the screen
          height so it scrolls inside itself while the settings stay in view.
        */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Settings: what it takes off, who and where, when */}
          <div className="space-y-6 lg:col-span-5">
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

                {/* What it takes off */}
                <ChoicePills
                  label={a.discounts.kind}
                  value={kind}
                  onChange={(next) => {
                    setKind(next);
                    // A percentage of 50000 makes no sense, nor an amount of 15: start over.
                    if ((next === "percent") !== (kind === "percent"))
                      setValue(next === "percent" ? 10 : currencyCode === "USD" ? fromCurrency(5) : 5000);
                  }}
                  options={(["percent", "amount", "fixed"] as const).map(
                    (k) => ({
                      value: k,
                      label: a.discounts.kinds[k],
                    }),
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  {kind === "percent" ? (
                    <NumberInput label={valueLabel} value={value} onChange={setValue} required suffix="%" />
                  ) : (
                    <MoneyInput label={valueLabel} value={value} onChange={setValue} required />
                  )}
                  <TextInput
                    label={`${a.discounts.couponCode} (${a.common.optional})`}
                    value={code}
                    onChange={setCode}
                    dir="ltr"
                    placeholder={a.discounts.couponPlaceholder}
                  />
                </div>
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
                    <span className="text-muted-foreground" aria-hidden>
                      *
                    </span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {EDITABLE_CHANNELS.map((c) => {
                      const checked = channels.includes(c);
                      return (
                        <label
                          key={c}
                          title={a.discounts.channelHints[c]}
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors hover:bg-muted/40",
                            checked && "border-foreground/25 bg-muted",
                          )}
                        >
                          <Checkbox
                            className="mt-0.5"
                            checked={checked}
                            onCheckedChange={(on) =>
                              setChannels((prev) =>
                                on
                                  ? EDITABLE_CHANNELS.filter(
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
                            <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                              {a.discounts.channelHints[c]}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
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

          {/* What it covers: pinned to the screen height on large screens */}
          <Card className="gap-3 lg:sticky lg:top-18 lg:col-span-7 lg:h-[calc(100dvh-5.5rem)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-1">
                {a.discounts.products}
                <span className="text-muted-foreground" aria-hidden>
                  *
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col">
              <ProductPicker
                products={products}
                value={picked}
                onChange={setPicked}
                fill
                className="min-h-0 flex-1"
              />
            </CardContent>
          </Card>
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
