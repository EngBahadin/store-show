"use client";

import { ImagePlus, Package, PackageX, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { BrandMark, brandMarkKind } from "@/components/brand/brand-mark";
import { DataTable, type Column } from "@/components/admin/data-table";
import { SoldCell } from "@/components/admin/sold-cell";
import {
  ConfirmDialog,
  Field,
  FilterTabs,
  FormDialog,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
  TextInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { BrandItem } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { compressImageFile } from "@/lib/admin/image";
import { useSoldBy } from "@/lib/admin/sold-by";
import { logActivity, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { FALLBACK_BRAND, useBrands } from "@/lib/store/brands";
import { useSeller } from "@/lib/store/seller-store";

type Filter = "all" | "used" | "empty";

const sameName = (x: string, y: string) => x.trim().toLowerCase() === y.trim().toLowerCase();

/** "New Balance" → "NB", "Puma" → "PU": a stand-in for brands without artwork. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join("") : name.trim()).slice(0, 2);
}

export default function BrandsPage() {
  const router = useRouter();
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { brands, hydrated, isBuiltin, removeBrand } = useBrands();
  const { products, bulkDelete, hydrated: productsHydrated } = useSeller();

  const [editing, setEditing] = useState<BrandItem | "new" | null>(null);
  const [confirm, setConfirm] = useState<BrandItem | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) map.set(p.brand, (map.get(p.brand) ?? 0) + 1);
    return map;
  }, [products]);
  const countOf = (id: string) => counts.get(id) ?? 0;
  const sold = useSoldBy("brand");

  const source = useMemo(
    () =>
      createLocalSource(brands, {
        searchText: (b) => `${b.name} ${b.id}`,
        filters: {
          use: (b, value) => (value === "used" ? (counts.get(b.id) ?? 0) > 0 : (counts.get(b.id) ?? 0) === 0),
        },
        sorters: {
          name: (b) => b.name,
          products: (b) => counts.get(b.id) ?? 0,
          sales: (b) => sold.sales.get(b.id) ?? 0,
          orders: (b) => sold.orders.get(b.id) ?? 0,
        },
      }),
    [brands, counts, sold],
  );
  const table = useServerTable({ source, filterKeys: ["use"], defaults: { sort: { id: "name", desc: false } } });
  const filter = (table.query.filters.use ?? "all") as Filter;

  if (!can("brands")) return <NoAccess />;
  if (!hydrated || !productsHydrated || !sold.hydrated) return <LoadingRows />;

  const canEdit = can("brands", "edit");
  const canDelete = can("brands", "delete");
  const productsHref = (b: BrandItem) => `${href("/admin/products/")}?brand=${encodeURIComponent(b.id)}`;

  // Always ask first. A brand that still has products takes them with it,
  // so the dialog says how many will go.
  const requestDelete = (b: BrandItem) => {
    if (b.id === FALLBACK_BRAND) return toast.error(a.brands.fallbackLocked);
    setConfirm(b);
  };
  const confirmCount = confirm ? countOf(confirm.id) : 0;

  const columns: Column<BrandItem>[] = [
    {
      key: "name",
      header: a.common.name,
      sortable: true,
      cell: (b) => {
        const kind = brandMarkKind(b.id, b.image);
        return (
          <div className="flex min-w-[160px] items-center gap-3">
            <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-foreground">
              {kind ? (
                <BrandMark brand={b.id} image={b.image} className={kind === "path" ? "size-6" : "h-6"} />
              ) : (
                <span className="text-sm font-bold uppercase" aria-hidden>
                  {initials(b.name)}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate font-bold">{b.name}</div>
              <div className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                {b.id}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "origin",
      header: a.common.status,
      label: a.common.status,
      hideBelow: "sm",
      cell: (b) => (
        <StatusBadge tone={isBuiltin(b.id) ? "neutral" : "info"}>
          {isBuiltin(b.id) ? a.brands.builtin : a.brands.custom}
        </StatusBadge>
      ),
    },
    {
      key: "products",
      header: a.brands.products,
      label: a.brands.products,
      sortable: true,
      cell: (b) => {
        const n = countOf(b.id);
        return n > 0 ? (
          <Link
            href={productsHref(b)}
            onClick={(e) => e.stopPropagation()}
            className="font-semibold tabular-nums hover:underline"
          >
            {n}
          </Link>
        ) : (
          <span className="tabular-nums text-muted-foreground">0</span>
        );
      },
    },
    {
      key: "sales",
      header: a.brands.sales,
      label: a.brands.sales,
      sortable: true,
      hideBelow: "sm",
      cell: (b) => <SoldCell n={sold.sales.get(b.id) ?? 0} />,
    },
    {
      key: "orders",
      header: a.brands.orders,
      label: a.brands.orders,
      sortable: true,
      hideBelow: "sm",
      cell: (b) => <SoldCell n={sold.orders.get(b.id) ?? 0} />,
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (b) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(b) : undefined}
          onDelete={canDelete && b.id !== FALLBACK_BRAND ? () => requestDelete(b) : undefined}
        >
          {countOf(b.id) > 0 && (
            <IconAction label={a.brands.viewProducts} onClick={() => router.push(productsHref(b))}>
              <Package />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  const used = brands.filter((b) => countOf(b.id) > 0).length;

  return (
    <>
      <PageHeader
        title={a.nav.brands}
        subtitle={a.brands.subtitle}
        actions={
          can("brands", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.brands.add}
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <FilterTabs
          label={a.nav.brands}
          value={filter}
          onChange={(value) => table.setFilter("use", value)}
          options={[
            { id: "all", label: a.common.all, count: brands.length },
            { id: "used", label: a.brands.withProducts, count: used },
            { id: "empty", label: a.brands.empty, count: brands.length - used },
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </div>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(b) => b.id} onRowClick={canEdit ? setEditing : undefined} />
      </Panel>

      {editing && (
        <BrandForm
          brand={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete && editing.id !== FALLBACK_BRAND
              ? () => {
                  setEditing(null);
                  requestDelete(editing);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={a.brands.deleteTitle.replace("{name}", confirm?.name ?? "")}
        body={
          confirmCount > 0
            ? a.brands.deleteWithProducts.replace("{count}", String(confirmCount))
            : a.brands.deleteBody
        }
        icon={confirmCount > 0 ? <PackageX /> : undefined}
        onConfirm={() => {
          if (!confirm) return;
          const doomed = products.filter((p) => p.brand === confirm.id);
          if (doomed.length > 0) {
            for (const p of doomed) {
              logActivity({ module: "products", action: "delete", target: p.name, targetId: p.slug });
            }
            bulkDelete(doomed.map((p) => p.slug));
          }
          removeBrand(confirm.id);
          logActivity({ module: "brands", action: "delete", target: confirm.name, targetId: confirm.id });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function BrandForm({
  brand,
  onClose,
  onDelete,
}: {
  brand: BrandItem | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a } = useAdminI18n();
  const { brands, addBrand, updateBrand } = useBrands();
  const [name, setName] = useState(brand?.name ?? "");
  const [image, setImage] = useState(brand?.image ?? "");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error(a.brands.logoError);
    setUploading(true);
    try {
      // Logos only ever render a few dozen pixels tall, so keep them small.
      setImage(await compressImageFile(file, 320));
    } catch {
      toast.error(a.brands.logoError);
    } finally {
      setUploading(false);
    }
  };

  // What the logo will look like: the upload, else the built-in mark, else initials.
  const kind = brandMarkKind(brand?.id ?? "", image);

  const submit = () => {
    const clean = name.trim();
    if (!clean) return toast.error(a.common.required);
    if (brands.some((b) => b.id !== brand?.id && sameName(b.name, clean))) return toast.error(a.brands.exists);

    if (brand) {
      updateBrand(brand.id, { name: clean, image });
      logActivity({
        module: "brands",
        action: "update",
        target: clean,
        targetId: brand.id,
        ...(brand.name !== clean && { from: brand.name, to: clean }),
      });
      toast.success(a.common.saved);
    } else {
      const created = addBrand(clean, image);
      logActivity({ module: "brands", action: "create", target: created.name, targetId: created.id });
      toast.success(a.common.created);
    }
    onClose();
  };

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={brand ? a.brands.edit : a.brands.add}
      onSubmit={submit}
      onDelete={onDelete}
    >
      <TextInput label={a.common.name} value={name} onChange={setName} required placeholder="New Balance" />

      <Field label={a.brands.logo} hint={a.brands.logoHint}>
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
        {/* The box is the upload: click it or drop an image on it. */}
        <div className="relative w-fit">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void pickFile(e.dataTransfer.files?.[0]);
            }}
            disabled={uploading}
            aria-label={a.brands.uploadLogo}
            title={a.brands.uploadLogo}
            className="flex h-28 w-40 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed bg-muted/40 text-foreground transition-colors hover:border-foreground/40 hover:bg-muted/70 disabled:cursor-wait disabled:opacity-60"
          >
            {kind ? (
              <BrandMark
                brand={brand?.id ?? ""}
                image={image}
                className={kind === "path" ? "size-12" : "h-14 max-w-[85%]"}
              />
            ) : (
              <>
                <ImagePlus className="size-7 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">{a.brands.uploadLogo}</span>
              </>
            )}
          </button>
          {image && (
            <button
              type="button"
              onClick={() => setImage("")}
              aria-label={a.brands.removeLogo}
              title={a.brands.removeLogo}
              className="absolute -inset-e-2 -top-2 flex size-6 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-destructive hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </Field>
    </FormDialog>
  );
}
