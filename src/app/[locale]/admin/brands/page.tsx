"use client";

import { Package, PackageX, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { BrandMark, brandMarkKind } from "@/components/brand/brand-mark";
import { BrandForm } from "@/components/admin/brand-form";
import { DataTable, type Column } from "@/components/admin/data-table";
import { SoldCell } from "@/components/admin/sold-cell";
import {
  ConfirmDialog,
  FilterTabs,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { BrandItem } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSoldBy } from "@/lib/admin/sold-by";
import { logActivity, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { FALLBACK_BRAND, useBrands } from "@/lib/store/brands";
import { useSeller } from "@/lib/store/seller-store";

type Filter = "all" | "used" | "empty";

/** "New Balance" → "NB", "Puma" → "PU": a stand-in for brands without artwork. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join("") : name.trim()).slice(0, 2);
}

export default function BrandsPage() {
  const router = useRouter();
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const { brands, hydrated, removeBrand } = useBrands();
  const { products, updateProduct, hydrated: productsHydrated } = useSeller();

  const [editing, setEditing] = useState<BrandItem | "new" | null>(null);
  const [confirm, setConfirm] = useState<BrandItem | null>(null);
  /** Where a deleted brand's products move: "Other" unless the owner picks another. */
  const [moveTo, setMoveTo] = useState<string>(FALLBACK_BRAND);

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

  // Always ask first. A brand that still has products hands them to another brand.
  const requestDelete = (b: BrandItem) => {
    if (b.id === FALLBACK_BRAND) return toast.error(a.brands.fallbackLocked);
    setMoveTo(FALLBACK_BRAND);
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
            <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-md border bg-card text-foreground">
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
            </div>
          </div>
        );
      },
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
          confirmCount > 0 ? (
            <>
              {a.brands.deleteWithProducts.replace("{count}", String(confirmCount))}
              <select
                value={moveTo}
                onChange={(e) => setMoveTo(e.target.value)}
                aria-label={a.brands.moveProductsTo}
                className="mt-2 block h-9 w-full border bg-background px-2 text-sm text-foreground"
              >
                {brands
                  .filter((b) => b.id !== confirm?.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </>
          ) : (
            a.brands.deleteBody
          )
        }
        icon={confirmCount > 0 ? <PackageX /> : undefined}
        onConfirm={() => {
          if (!confirm) return;
          // Products are kept: they move to the chosen brand instead of being deleted.
          const target = moveTo !== confirm.id ? moveTo : FALLBACK_BRAND;
          for (const p of products.filter((x) => x.brand === confirm.id)) {
            updateProduct(p.slug, { brand: target });
          }
          removeBrand(confirm.id);
          logActivity({ module: "brands", action: "delete", target: confirm.name, targetId: confirm.id });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
