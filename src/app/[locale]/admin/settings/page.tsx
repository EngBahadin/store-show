"use client";

import {
  Clock,
  ImagePlus,
  Languages,
  MapPin,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  ConfirmDialog,
  Field,
  LoadingRows,
  NumberInput,
  PageHeader,
  Panel,
  TextInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/admin/money-input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminI18n } from "@/lib/admin/i18n";
import { compressImageFile } from "@/lib/admin/image";
import {
  resetStock,
  useCustomers,
  useOrders,
  useReturns,
  useRoles,
  useSales,
  useSession,
  useStaff,
} from "@/lib/admin/stores";
import type { Locale } from "@/lib/i18n/config";
import { catalogueCopy } from "@/lib/store/catalogue-copy";
import { resetBrands } from "@/lib/store/brands";
import { resetCategories } from "@/lib/store/categories";
import { useDiscounts } from "@/lib/store/discounts";
import {
  DEFAULT_STORE_SETTINGS,
  resetStoreSettings,
  saveStoreSettings,
  useStoreSettings,
  type LocalizedText,
  type StoreSettings,
} from "@/lib/store/store-settings";

const LANGUAGES: { value: Locale; label: string }[] = [
  { value: "ku", label: "کوردی" },
  { value: "ar", label: "العربية" },
  { value: "en", label: "English" },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SettingsPage() {
  const { a } = useAdminI18n();
  const { role } = useSession();
  const { settings, hydrated } = useStoreSettings();
  const [confirmReset, setConfirmReset] = useState(false);

  const resets = [
    useSales().reset,
    useOrders().reset,
    useCustomers().reset,
    useReturns().reset,
    useStaff().reset,
    useRoles().reset,
    useDiscounts().reset,
  ];

  // Only the owner changes the store's details or wipes the demo data.
  const isOwner = Boolean(role?.locked);

  return (
    <>
      <PageHeader title={a.nav.settings} subtitle={a.settings.subtitle} />
      <div className="mx-auto max-w-3xl space-y-5">
        {!isOwner && (
          <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            {a.settings.ownerOnly}
          </p>
        )}
          {hydrated ? (
            // Keyed on the saved values, so a restore or a save in another tab
            // starts the form over from them.
            <StoreSettingsForm
              key={JSON.stringify(settings)}
              saved={settings}
              canEdit={isOwner}
            />
          ) : (
            <LoadingRows />
          )}

          <LanguagePanel />

          {isOwner && (
            <Panel className="border" title={a.common.resetDemo}>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {a.settings.resetDemoHint} {a.nav.sale}, {a.nav.orders},{" "}
                  {a.nav.customers}, {a.nav.returns}, {a.nav.staff},{" "}
                  {a.nav.permissions}, {a.nav.stock}, {a.nav.brands},{" "}
                  {a.nav.categories}, {a.nav.discounts}
                </p>
                <Button
                  variant="outline"
                  className="shrink-0"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw data-icon="inline-start" />
                  {a.common.resetDemo}
                </Button>
              </div>
            </Panel>
          )}
        </div>

        <ConfirmDialog
          open={confirmReset}
          onOpenChange={setConfirmReset}
          title={a.common.resetDemo}
          body={`${a.settings.resetDemoHint} ${[
            a.nav.sale,
            a.nav.orders,
            a.nav.customers,
            a.nav.returns,
            a.nav.staff,
            a.nav.permissions,
            a.nav.stock,
            a.nav.brands,
            a.nav.categories,
            a.nav.discounts,
          ].join(", ")}. ${a.common.confirmBody}`}
          icon={<RotateCcw />}
          confirmLabel={a.common.resetDemo}
          onConfirm={() => {
            resets.forEach((reset) => reset());
            resetStock();
            resetCategories();
            resetBrands();
            toast.success(a.common.resetDone);
          }}
        />
    </>
  );
}

/** A titled group of fields inside a panel, with an icon. */
function Section({
  icon,
  title,
  children,
}: {
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 p-4">
      {title && (
        <h3 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground [&_svg]:size-3.5">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

function StoreSettingsForm({
  saved,
  canEdit,
}: {
  saved: StoreSettings;
  canEdit: boolean;
}) {
  const { a, locale } = useAdminI18n();
  const copy = catalogueCopy[locale];
  const [draft, setDraft] = useState<StoreSettings>(saved);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const colorLabels = {
    product: copy.perProduct,
    photos: a.colors.pickerPhotos,
    swatches: a.colors.pickerSwatches,
    off: copy.colorOff,
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const isDefault =
    JSON.stringify(saved) === JSON.stringify(DEFAULT_STORE_SETTINGS);

  const set =
    <K extends keyof StoreSettings>(key: K) =>
    (value: StoreSettings[K]) =>
      setDraft((prev) => ({ ...prev, [key]: value }));
  const setText = (key: "address" | "hours", l: Locale) => (value: string) =>
    setDraft((prev) => ({ ...prev, [key]: { ...prev[key], [l]: value } }));

  // The panel's own language first.
  const langs: { l: Locale; label: string; dir: "ltr" | "rtl" }[] = [
    { l: "en" as const, label: a.settings.inEn, dir: "ltr" as const },
    { l: "ku" as const, label: a.settings.inKu, dir: "rtl" as const },
    { l: "ar" as const, label: a.settings.inAr, dir: "rtl" as const },
  ].sort((x, y) => Number(y.l === locale) - Number(x.l === locale));

  const save = () => {
    if (!canEdit) return;
    const trimText = (t: LocalizedText): LocalizedText => ({
      en: t.en.trim(),
      ku: t.ku.trim(),
      ar: t.ar.trim(),
    });
    const next: StoreSettings = {
      ...draft,
      name: draft.name.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      instagram: draft.instagram.trim().replace(/^@/, ""),
      address: trimText(draft.address),
      hours: trimText(draft.hours),
    };
    if (!next.name || !next.phone) return void toast.error(a.common.required);
    if (next.email && !EMAIL.test(next.email))
      return void toast.error(a.settings.invalidEmail);
    if (next.currency === "USD" && (!Number.isSafeInteger(next.iqdPerUsd) || next.iqdPerUsd <= 0))
      return void toast.error(copy.exchangeRateRequired);
    saveStoreSettings(next);
    toast.success(a.common.saved);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-5"
    >
      <Panel
        className="border"
        title={a.settings.storeDetails}
        description={a.settings.storeDetailsHint}
        action={
          canEdit &&
          !isDefault && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setConfirmRestore(true)}
            >
              <RotateCcw data-icon="inline-start" />
              {a.settings.restoreDefaults}
            </Button>
          )
        }
      >
        <div className="divide-y">
          <Section>
            <LogoInput
              value={draft.logo}
              onChange={set("logo")}
              disabled={!canEdit}
            />
            <TextInput
              label={a.settings.storeName}
              value={draft.name}
              onChange={set("name")}
              required
              disabled={!canEdit}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextInput
                label={a.settings.phone}
                hint={a.settings.phoneHint}
                type="tel"
                dir="ltr"
                value={draft.phone}
                onChange={set("phone")}
                required
                placeholder="+964 750 000 0000"
                disabled={!canEdit}
              />
              <TextInput
                label={a.settings.email}
                hint={a.settings.emailHint}
                type="email"
                dir="ltr"
                value={draft.email}
                onChange={set("email")}
                placeholder="hello@example.com"
                disabled={!canEdit}
              />
            </div>
            <TextInput
              label={a.settings.instagram}
              hint={a.settings.instagramHint}
              dir="ltr"
              value={draft.instagram}
              onChange={set("instagram")}
              placeholder="lodestar.team"
              disabled={!canEdit}
            />
          </Section>

          <Section icon={<MapPin />} title={a.settings.address}>
            <div className="grid gap-4 sm:grid-cols-3">
              {langs.map(({ l, label, dir }) => (
                <TextInput
                  key={l}
                  label={label}
                  dir={dir}
                  value={draft.address[l]}
                  onChange={setText("address", l)}
                  disabled={!canEdit}
                />
              ))}
            </div>
          </Section>

          <Section icon={<Clock />} title={a.settings.hours}>
            <div className="grid gap-4 sm:grid-cols-3">
              {langs.map(({ l, label, dir }) => (
                <TextInput
                  key={l}
                  label={label}
                  dir={dir}
                  value={draft.hours[l]}
                  onChange={setText("hours", l)}
                  disabled={!canEdit}
                />
              ))}
            </div>
          </Section>
        </div>
      </Panel>

      <Panel className="border" title={copy.salesSettings} description={copy.salesCurrencyHint}>
        <Section>
          <Field label={copy.salesCurrency} htmlFor="store-currency">
            <Select value={draft.currency} disabled={!canEdit} onValueChange={(value) => {
              if (value === "IQD" || value === "USD") set("currency")(value);
            }}>
              <SelectTrigger id="store-currency" className="w-full">
                <SelectValue>{draft.currency === "USD" ? copy.usd : copy.iqd}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="IQD">{copy.iqd}</SelectItem>
                <SelectItem value="USD">{copy.usd}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {draft.currency === "USD" && (
            <NumberInput label={copy.exchangeRate} hint={copy.exchangeRateHint}
              value={draft.iqdPerUsd} onChange={set("iqdPerUsd")} disabled={!canEdit} required />
          )}
        </Section>
      </Panel>

      <Panel className="border" title={copy.catalogueSettings}>
        <Section>
          <Field label={copy.colorDisplay} htmlFor="store-color-display" hint={copy.colorDisplayHint}>
            <Select value={draft.colorDisplay} disabled={!canEdit} onValueChange={(value) => {
              if (value === "product" || value === "photos" || value === "swatches" || value === "off") set("colorDisplay")(value);
            }}>
              <SelectTrigger id="store-color-display" className="w-full">
                <SelectValue>{colorLabels[draft.colorDisplay]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="product">{copy.perProduct}</SelectItem>
                <SelectItem value="photos">{a.colors.pickerPhotos}</SelectItem>
                <SelectItem value="swatches">{a.colors.pickerSwatches}</SelectItem>
                <SelectItem value="off">{copy.colorOff}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={copy.showColorways} htmlFor="store-colorway-names" hint={copy.showColorwaysHint}>
            <Switch id="store-colorway-names" checked={draft.showColorways} onCheckedChange={set("showColorways")} disabled={!canEdit} />
          </Field>
          <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            <Field label={copy.sellUsed} htmlFor="store-sell-used">
              <Switch id="store-sell-used" checked={draft.sellUsed} onCheckedChange={set("sellUsed")} disabled={!canEdit} />
            </Field>
            <Field label={copy.sellOutlet} htmlFor="store-sell-outlet">
              <Switch id="store-sell-outlet" checked={draft.sellOutlet} onCheckedChange={set("sellOutlet")} disabled={!canEdit} />
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">{copy.conditionsHint}</p>
        </Section>
      </Panel>

      <Panel className="border" title={a.settings.delivery} description={a.settings.deliveryHint}>
        <Section>
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput
              label={a.settings.deliveryFee}
              value={draft.deliveryFee}
              onChange={set("deliveryFee")}
              settings={draft}
              disabled={!canEdit}
            />
            <MoneyInput
              label={a.settings.freeDeliveryFrom}
              hint={a.settings.freeDeliveryHint}
              value={draft.freeDeliveryFrom}
              onChange={set("freeDeliveryFrom")}
              settings={draft}
              disabled={!canEdit}
            />
          </div>
        </Section>
      </Panel>

      {/* Appears once something changed, and stays in view while scrolling. */}
      {canEdit && dirty && (
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 shadow-lg sm:bottom-4">
          <span className="text-sm font-medium">{a.settings.unsaved}</span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDraft(saved)}
            >
              {a.settings.discard}
            </Button>
            <Button type="submit">
              <Save data-icon="inline-start" />
              {a.common.save}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        title={a.settings.restoreTitle}
        body={a.settings.restoreBody}
        icon={<RotateCcw />}
        confirmLabel={a.settings.restoreDefaults}
        onConfirm={() => {
          resetStoreSettings();
          toast.success(a.settings.restored);
        }}
      />
    </form>
  );
}

/**
 * The store logo: click the box or drop an image on it. Empty shows the
 * built-in Lodestar logo, which is what the store uses then too.
 */
function LogoInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { a } = useAdminI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const pickFile = async (file?: File | null) => {
    if (!file || disabled) return;
    if (!file.type.startsWith("image/"))
      return void toast.error(a.settings.logoError);
    setUploading(true);
    try {
      // Shown at header height, so a small file is plenty and fits in localStorage.
      onChange(await compressImageFile(file, 480));
    } catch {
      toast.error(a.settings.logoError);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Field label={a.settings.logo} hint={a.settings.logoHint}>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="relative w-fit">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void pickFile(e.dataTransfer.files?.[0]);
          }}
          disabled={disabled || uploading}
          aria-label={a.settings.uploadLogo}
          title={disabled ? undefined : a.settings.uploadLogo}
          className="group flex h-32 w-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-card p-3 transition-colors hover:border-foreground/40 hover:bg-muted/40 disabled:cursor-default disabled:hover:border-border disabled:hover:bg-card aria-busy:cursor-wait aria-busy:opacity-60"
          aria-busy={uploading}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL; next/image adds nothing here
            <img
              src={value}
              alt=""
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <>
              <Image
                src="/brand/lodestar-wordmark-black.svg"
                alt=""
                width={297}
                height={48}
                className="h-10 w-auto object-contain dark:hidden"
              />
              <Image
                src="/brand/lodestar-wordmark-white.svg"
                alt=""
                width={297}
                height={48}
                className="hidden h-10 w-auto object-contain dark:block"
              />
              {!disabled && (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <ImagePlus className="size-3.5" />
                  {a.settings.uploadLogo}
                </span>
              )}
            </>
          )}
        </button>
        {value && !disabled && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={a.settings.removeLogo}
            title={a.settings.removeLogo}
            className="absolute -inset-e-2 -top-2 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </Field>
  );
}

function LanguagePanel() {
  const { a, locale } = useAdminI18n();
  const router = useRouter();

  const switchLocale = (next: Locale) => {
    try {
      localStorage.setItem("raven.locale", next);
    } catch {
      // Private mode / blocked site-data: the switch still works, it just
      // won't be remembered by the root language gate.
    }
    router.push(`/${next}/admin/settings/`);
  };

  return (
    <Panel className="border" title={a.settings.language} description={a.settings.languageHint}>
      <div className="flex items-center justify-between gap-4 p-4">
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <Languages className="size-4" />
          {a.settings.language}
        </span>
        <Select
          items={LANGUAGES}
          value={locale}
          onValueChange={(v) => v && v !== locale && switchLocale(v as Locale)}
        >
          <SelectTrigger aria-label={a.settings.language} className="min-w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {LANGUAGES.map((l) => (
              <SelectItem key={l.value} value={l.value}>
                {l.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </Panel>
  );
}
