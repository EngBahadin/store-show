"use client";

import { Package, PackageX, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import { SoldCell } from "@/components/admin/sold-cell";
import {
  ConfirmDialog,
  FilterTabs,
  FormDialog,
  IconAction,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  TextInput,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import type { CategoryItem, Localized } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useDirty } from "@/lib/admin/use-dirty";
import { useSoldBy } from "@/lib/admin/sold-by";
import { logActivity, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import type { Locale } from "@/lib/i18n/config";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";

type Filter = "all" | "used" | "empty";

const LOCALES: Locale[] = ["en", "ku", "ar"];
const norm = (s: string) => s.trim().toLowerCase();

export default function CategoriesPage() {
  const router = useRouter();
  const { a, locale, href } = useAdminI18n();
  const { can } = useSession();
  const { categories, hydrated, removeCategory } = useCategories();
  const { products, updateProduct, hydrated: productsHydrated } = useSeller();

  const [editing, setEditing] = useState<CategoryItem | "new" | null>(null);
  const [confirm, setConfirm] = useState<CategoryItem | null>(null);
  /** Where a deleted category's products move. */
  const [moveTo, setMoveTo] = useState<string>("");

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) map.set(p.category, (map.get(p.category) ?? 0) + 1);
    return map;
  }, [products]);
  const countOf = (id: string) => counts.get(id) ?? 0;
  const sold = useSoldBy("category");

  const source = useMemo(
    () =>
      createLocalSource(categories, {
        searchText: (c) => `${c.label.en} ${c.label.ku} ${c.label.ar} ${c.id}`,
        filters: {
          use: (c, value) => (value === "used" ? (counts.get(c.id) ?? 0) > 0 : (counts.get(c.id) ?? 0) === 0),
        },
        sorters: {
          name: (c) => c.label[locale],
          products: (c) => counts.get(c.id) ?? 0,
          sales: (c) => sold.sales.get(c.id) ?? 0,
          orders: (c) => sold.orders.get(c.id) ?? 0,
        },
      }),
    [categories, counts, sold, locale],
  );
  const table = useServerTable({ source, filterKeys: ["use"] });
  const filter = (table.query.filters.use ?? "all") as Filter;

  if (!can("categories")) return <NoAccess />;
  if (!hydrated || !productsHydrated || !sold.hydrated) return <LoadingRows />;

  const canEdit = can("categories", "edit");
  const canDelete = can("categories", "delete");
  const productsHref = (c: CategoryItem) => `${href("/admin/products/")}?category=${encodeURIComponent(c.id)}`;

  // Always ask first. A category that still has products takes them with it,
  // so the dialog says how many will go.
  const requestDelete = (c: CategoryItem) => {
    setMoveTo(categories.find((x) => x.id !== c.id)?.id ?? "");
    setConfirm(c);
  };
  const confirmCount = confirm ? countOf(confirm.id) : 0;
  const confirmName = confirm?.label[locale] ?? "";

  const columns: Column<CategoryItem>[] = [
    {
      key: "name",
      header: a.common.name,
      sortable: true,
      cell: (c) => {
        // The other two languages, so a missing translation is easy to spot.
        const others = LOCALES.filter((l) => l !== locale).map((l) => c.label[l]);
        return (
          <div className="min-w-[160px]">
            <div className="truncate font-bold">{c.label[locale]}</div>
            <div className="truncate text-[11px] text-muted-foreground">{others.join(" · ")}</div>
          </div>
        );
      },
    },
    {
      key: "products",
      header: a.categories.products,
      label: a.categories.products,
      sortable: true,
      cell: (c) => {
        const n = countOf(c.id);
        return n > 0 ? (
          <Link
            href={productsHref(c)}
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
      header: a.categories.sales,
      label: a.categories.sales,
      sortable: true,
      hideBelow: "sm",
      cell: (c) => <SoldCell n={sold.sales.get(c.id) ?? 0} />,
    },
    {
      key: "orders",
      header: a.categories.orders,
      label: a.categories.orders,
      sortable: true,
      hideBelow: "sm",
      cell: (c) => <SoldCell n={sold.orders.get(c.id) ?? 0} />,
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (c) => (
        <RowActions
          onEdit={canEdit ? () => setEditing(c) : undefined}
          onDelete={canDelete ? () => requestDelete(c) : undefined}
        >
          {countOf(c.id) > 0 && (
            <IconAction label={a.categories.viewProducts} onClick={() => router.push(productsHref(c))}>
              <Package />
            </IconAction>
          )}
        </RowActions>
      ),
    },
  ];

  const used = categories.filter((c) => countOf(c.id) > 0).length;

  return (
    <>
      <PageHeader
        title={a.nav.categories}
        subtitle={a.categories.subtitle}
        actions={
          can("categories", "create") && (
            <Button onClick={() => setEditing("new")}>
              <Plus data-icon="inline-start" />
              {a.categories.add}
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <FilterTabs
          label={a.nav.categories}
          value={filter}
          onChange={(value) => table.setFilter("use", value)}
          options={[
            { id: "all", label: a.common.all, count: categories.length },
            { id: "used", label: a.categories.withProducts, count: used },
            { id: "empty", label: a.categories.empty, count: categories.length - used },
          ]}
        />
        <SearchInput value={table.query.search} onChange={table.setSearch} />
      </div>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(c) => c.id} onRowClick={canEdit ? setEditing : undefined} />
      </Panel>

      {editing && (
        <CategoryForm
          category={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onDelete={
            editing !== "new" && canDelete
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
        title={a.categories.deleteTitle.replace("{name}", confirmName)}
        body={
          confirmCount > 0 ? (
            <>
              {a.categories.deleteWithProducts.replace("{count}", String(confirmCount))}
              <select
                value={moveTo}
                onChange={(e) => setMoveTo(e.target.value)}
                aria-label={a.categories.moveProductsTo}
                className="mt-2 block h-9 w-full border bg-background px-2 text-sm text-foreground"
              >
                {categories
                  .filter((c) => c.id !== confirm?.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label[locale]}
                    </option>
                  ))}
              </select>
            </>
          ) : (
            a.categories.deleteBody
          )
        }
        icon={confirmCount > 0 ? <PackageX /> : undefined}
        onConfirm={() => {
          if (!confirm) return;
          // Products are kept: they move to the chosen category instead of being deleted.
          const doomed = products.filter((p) => p.category === confirm.id);
          if (doomed.length > 0) {
            if (!moveTo || moveTo === confirm.id) return;
            for (const p of doomed) updateProduct(p.slug, { category: moveTo });
          }
          removeCategory(confirm.id);
          logActivity({
            module: "categories",
            action: "delete",
            target: confirm.label[locale],
            targetId: confirm.id,
          });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}

function CategoryForm({
  category,
  onClose,
  onDelete,
}: {
  category: CategoryItem | null;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { a, locale } = useAdminI18n();
  const { categories, addCategory, updateCategory } = useCategories();
  const [label, setLabel] = useState<Localized>(category?.label ?? { en: "", ku: "", ar: "" });
  // Editing: Save stays off until something is changed.
  const { dirty } = useDirty(label);
  const set = (l: Locale) => (value: string) => setLabel((prev) => ({ ...prev, [l]: value }));

  const submit = () => {
    // The panel's own language first, so an admin working in Kurdish only
    // has to fill the Kurdish name.
    const fallback = [label[locale], label.en, label.ku, label.ar].map((s) => s.trim()).find(Boolean);
    if (!fallback) return toast.error(a.common.required);

    const clash = categories.some(
      (c) => c.id !== category?.id && LOCALES.some((l) => label[l].trim() && norm(c.label[l]) === norm(label[l])),
    );
    if (clash) return toast.error(a.categories.exists);

    if (category) {
      updateCategory(category.id, { ...label, fallback });
      const before = category.label[locale];
      const after = label[locale].trim() || fallback;
      logActivity({
        module: "categories",
        action: "update",
        target: after,
        targetId: category.id,
        ...(before !== after && { from: before, to: after }),
      });
      toast.success(a.common.saved);
    } else {
      const created = addCategory({ ...label, fallback });
      logActivity({ module: "categories", action: "create", target: created.label[locale], targetId: created.id });
      toast.success(a.common.created);
    }
    onClose();
  };

  const fields: { l: Locale; label: string; dir: "ltr" | "rtl"; placeholder: string }[] = [
    { l: "en", label: a.categories.nameEn, dir: "ltr", placeholder: "Trail" },
    { l: "ku", label: a.categories.nameKu, dir: "rtl", placeholder: "شاخ" },
    { l: "ar", label: a.categories.nameAr, dir: "rtl", placeholder: "جبلي" },
  ];
  // The panel's language goes first: it's the required one.
  fields.sort((x, y) => Number(y.l === locale) - Number(x.l === locale));

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={category ? a.categories.edit : a.categories.add}
      onSubmit={submit}
      onDelete={onDelete}
      submitDisabled={Boolean(category) && !dirty}
    >
      {fields.map((f) => (
        <TextInput
          key={f.l}
          label={f.label}
          value={label[f.l]}
          onChange={set(f.l)}
          dir={f.dir}
          placeholder={f.placeholder}
          required={f.l === locale}
          hint={f.l === locale ? a.categories.nameHint : undefined}
        />
      ))}
    </FormDialog>
  );
}
