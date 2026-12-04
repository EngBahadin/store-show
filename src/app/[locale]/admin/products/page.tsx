"use client";

import { Eye, Images, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  BulkBar,
  ConfirmDialog,
  FilterChips,
  IconAction,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
  Toolbar,
} from "@/components/admin/ui";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { brands, productImage, productImages, type Product } from "@/data/products";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { useCategories } from "@/lib/store/categories";
import { useSeller } from "@/lib/store/seller-store";

type Filter = "all" | "in-stock" | "sold-out" | "sale" | "unpriced";

const isSoldOut = (p: Product) =>
  p.stock === 0 || (p.soldOutSizes?.length ?? 0) >= p.sizes.length;
const isOnSale = (p: Product) => Boolean(p.compareAt && p.compareAt > p.price);

export default function ProductsPage() {
  const router = useRouter();
  const { a, locale, href, price } = useAdminI18n();
  const { can } = useSession();
  const { products, deleteProduct, bulkDelete, bulkMarkSoldOut } = useSeller();
  const { categories, labelOf } = useCategories();

  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<string[] | null>(null);

  const counts = useMemo(
    () => ({
      all: products.length,
      "in-stock": products.filter((p) => !isSoldOut(p)).length,
      "sold-out": products.filter(isSoldOut).length,
      sale: products.filter(isOnSale).length,
      unpriced: products.filter((p) => p.price <= 0).length,
    }),
    [products],
  );

  const source = useMemo(
    () =>
      createLocalSource(products, {
        searchText: (p) => `${p.name} ${p.code} ${labelOf(p.category, locale)}`,
        filters: {
          brand: (p, value) => p.brand === value,
          category: (p, value) => p.category === value,
          availability: (p, value) =>
            value === "in-stock"
              ? !isSoldOut(p)
              : value === "sold-out"
                ? isSoldOut(p)
                : value === "sale"
                  ? isOnSale(p)
                  : value === "unpriced"
                    ? p.price <= 0
                    : true,
        },
        sorters: {
          product: (p) => p.name,
          brand: (p) => brands.find((b) => b.id === p.brand)?.name ?? p.brand,
          category: (p) => labelOf(p.category, locale),
          price: (p) => p.price,
          sizes: (p) => p.sizes.length - (p.soldOutSizes?.length ?? 0),
          status: (p) => (isSoldOut(p) ? 2 : p.price <= 0 ? 1 : 0),
        },
      }),
    [products, locale, labelOf],
  );
  const table = useServerTable({ source, filterKeys: ["availability", "brand", "category"] });
  const filter = (table.query.filters.availability ?? "all") as Filter;
  const brand = table.query.filters.brand ?? "all";
  const categoryFilter = table.query.filters.category ?? "all";

  if (!can("products")) return <NoAccess />;

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");

  const openViewPage = (product: Product) => {
    router.push(`${href("/admin/products/view/")}?slug=${encodeURIComponent(product.slug)}`);
  };

  const openEditPage = (product: Product) => {
    router.push(`${href("/admin/products/edit/")}?slug=${encodeURIComponent(product.slug)}`);
  };

  const columns: Column<Product>[] = [
    {
      key: "product",
      header: a.products.product,
      sortable: true,
      cell: (p) => {
        const photoCount = productImages(p).length;
        return (
          <div className="flex items-center gap-3 min-w-[180px]">
            <div className="relative size-11 rounded-lg overflow-hidden border bg-muted shrink-0">
              <Image src={productImage(p)} alt="" fill sizes="44px" className="object-contain p-1" />
            </div>
            <div className="min-w-0">
              <div className="font-bold truncate">{p.name}</div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="font-mono">{p.code}</span>
                {photoCount > 1 && (
                  <span className="inline-flex items-center gap-0.5 tabular-nums">
                    <Images className="size-3" />
                    {photoCount}/5
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: "brand",
      header: a.products.brand,
      label: a.products.brand,
      sortable: true,
      hideBelow: "md",
      cell: (p) => brands.find((b) => b.id === p.brand)?.name ?? p.brand,
    },
    {
      key: "category",
      header: a.products.category,
      label: a.products.category,
      sortable: true,
      hideBelow: "lg",
      cell: (p) => labelOf(p.category, locale),
    },
    {
      key: "price",
      header: a.products.price,
      label: a.products.price,
      sortable: true,
      cell: (p) => (
        <div className="whitespace-nowrap">
          <span className="font-bold tabular-nums">
            {p.price > 0 ? price(p.price) : a.products.askPrice}
          </span>
          {isOnSale(p) && (
            <Badge className="ms-2 h-4 bg-destructive px-1.5 text-[10px] text-white">
              -{Math.round(((p.compareAt! - p.price) / p.compareAt!) * 100)}%
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "sizes",
      header: a.products.sizes,
      label: a.products.sizes,
      sortable: true,
      hideBelow: "sm",
      cell: (p) => (
        <span className="tabular-nums text-muted-foreground whitespace-nowrap">
          {p.sizes.length - (p.soldOutSizes?.length ?? 0)}/{p.sizes.length} {a.products.sizesLeft}
        </span>
      ),
    },
    {
      key: "status",
      header: a.products.availability,
      label: a.products.availability,
      sortable: true,
      cell: (p) =>
        isSoldOut(p) ? (
          <StatusBadge tone="neutral">{a.products.soldOut}</StatusBadge>
        ) : p.price <= 0 ? (
          <StatusBadge tone="warning">{a.products.unpriced}</StatusBadge>
        ) : (
          <StatusBadge tone="success">{a.products.inStock}</StatusBadge>
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (p) => (
        <RowActions
          onEdit={canEdit ? () => openEditPage(p) : undefined}
          onDelete={canDelete ? () => setConfirm([p.slug]) : undefined}
        >
          <IconAction label={a.products.viewProduct} onClick={() => openViewPage(p)}>
            <Eye />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.products}
        subtitle={a.products.subtitle}
        actions={
          can("products", "create") && (
            <Button nativeButton={false} render={<Link href={href("/admin/products/new/")} />}>
              <Plus data-icon="inline-start" />
              {a.products.add}
            </Button>
          )
        }
      />

      <Toolbar>
        <FilterChips
          value={filter}
          onChange={(value) => table.setFilter("availability", value)}
          options={[
            { id: "all", label: a.common.all, count: counts.all },
            { id: "in-stock", label: a.products.inStock, count: counts["in-stock"] },
            { id: "sold-out", label: a.products.soldOut, count: counts["sold-out"] },
            { id: "sale", label: a.products.sale, count: counts.sale },
            { id: "unpriced", label: a.products.unpriced, count: counts.unpriced },
          ]}
        />
        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          <Select
            items={[
              { value: "all", label: `${a.products.category}: ${a.common.all}` },
              ...categories.map((c) => ({ value: c.id as string, label: c.label[locale] })),
            ]}
            value={categoryFilter}
            onValueChange={(v) => v && table.setFilter("category", v)}
          >
            <SelectTrigger aria-label={a.products.category} className="min-w-36 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.products.category}: {a.common.all}
              </SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.label[locale]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            items={[
              { value: "all", label: `${a.products.brand}: ${a.common.all}` },
              ...brands.map((b) => ({ value: b.id as string, label: b.name })),
            ]}
            value={brand}
            onValueChange={(v) => v && table.setFilter("brand", v)}
          >
            <SelectTrigger aria-label={a.products.brand} className="min-w-36 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.products.brand}: {a.common.all}
              </SelectItem>
              {brands.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SearchInput value={table.query.search} onChange={table.setSearch} />
        </div>
      </Toolbar>

      <Panel>
        <BulkBar count={selected.length} onClear={() => setSelected([])}>
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                bulkMarkSoldOut(selected);
                toast.success(a.common.saved);
                setSelected([]);
              }}
            >
              {a.products.markSoldOut}
            </Button>
          )}
          {canDelete && (
            <Button size="sm" variant="destructive" onClick={() => setConfirm(selected)}>
              {a.common.deleteSelected}
            </Button>
          )}
        </BulkBar>
        <DataTable
          table={table}
          columns={columns}
          rowKey={(p) => p.slug}
          selected={canEdit || canDelete ? selected : undefined}
          onSelectedChange={canEdit || canDelete ? setSelected : undefined}
          onRowClick={openViewPage}
        />
      </Panel>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          if (confirm.length === 1) deleteProduct(confirm[0]);
          else bulkDelete(confirm);
          setSelected((prev) => prev.filter((s) => !confirm.includes(s)));
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
