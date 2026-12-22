"use client";

import { Eye, Images, Plus, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  BulkBar,
  ConfirmDialog,
  FilterRow,
  FilterTabs,
  IconAction,
  NoAccess,
  PageHeader,
  Panel,
  RowActions,
  SearchInput,
  StatusBadge,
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
import {
  catalogueDate,
  FRESHNESS_WINDOW_DAYS,
  GENDERS,
  lastUpdated,
  productImage,
  productImages,
  type Product,
} from "@/data/products";
import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useOrders, useSales, useSession, useStock } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import { useMountTime } from "@/lib/store/persisted";
import { colorsOf } from "@/lib/colors";
import { useSeller } from "@/lib/store/seller-store";

/**
 * Filters of the product list; "stale" = not updated within the freshness window.
 * "unpriced" and "stale" have no tab of their own: the overview's cards link to them.
 */
type Filter = "all" | "in-stock" | "sold-out" | "sale" | "featured" | "unpriced" | "stale";

const isSoldOut = (p: Product) =>
  p.stock === 0 || (p.soldOutSizes?.length ?? 0) >= p.sizes.length;
const isOnSale = (p: Product) => Boolean(p.compareAt && p.price > 0 && p.compareAt > p.price);
const discountPercent = (p: Product) =>
  isOnSale(p) ? Math.round(((p.compareAt! - p.price) / p.compareAt!) * 100) : 0;

export default function ProductsPage() {
  const router = useRouter();
  const { a, locale, href, price } = useAdminI18n();
  const { can } = useSession();
  const { products, deleteProduct, bulkDelete } = useSeller();
  const { categories, labelOf } = useCategories();
  const { brands, nameOf: brandName } = useBrands();
  const { totalOf, applyStock } = useStock();
  const { items: orders } = useOrders();
  const { items: sales } = useSales();

  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [confirmSoldOut, setConfirmSoldOut] = useState<string[] | null>(null);

  // Same rule as the overview's "not updated" count, so its link lands on the same rows.
  const now = useMountTime(new Date(catalogueDate).getTime());
  const staleCutoff = now - FRESHNESS_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  // Pairs sold per product: orders (cancelled left out) plus in-store sales (voided left out).
  const soldBySlug = useMemo(() => {
    const map = new Map<string, number>();
    const tally = (slug: string, qty: number) => map.set(slug, (map.get(slug) ?? 0) + qty);
    for (const o of orders) if (o.status !== "cancelled") for (const i of o.items) tally(i.slug, i.qty);
    for (const s of sales) if (s.status !== "voided") for (const i of s.items) tally(i.slug, i.qty);
    return map;
  }, [orders, sales]);

  const counts = useMemo(
    () => ({
      all: products.length,
      "in-stock": products.filter((p) => !isSoldOut(p)).length,
      "sold-out": products.filter(isSoldOut).length,
      sale: products.filter(isOnSale).length,
      featured: products.filter((p) => p.featured).length,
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
          gender: (p, value) => p.gender === value,
          availability: (p, value) =>
            value === "in-stock"
              ? !isSoldOut(p)
              : value === "sold-out"
                ? isSoldOut(p)
                : value === "sale"
                  ? isOnSale(p)
                  : value === "featured"
                    ? Boolean(p.featured)
                    : value === "unpriced"
                    ? p.price <= 0
                    : value === "stale"
                      ? new Date(lastUpdated(p)).getTime() <= staleCutoff
                      : true,
        },
        sorters: {
          product: (p) => p.name,
          brand: (p) => brandName(p.brand),
          category: (p) => labelOf(p.category, locale),
          price: (p) => p.price,
          sizes: (p) => p.sizes.length - (p.soldOutSizes?.length ?? 0),
          stock: (p) => totalOf(p),
          sold: (p) => soldBySlug.get(p.slug) ?? 0,
          updated: (p) => new Date(lastUpdated(p)).getTime(),
        },
      }),
    [products, locale, labelOf, brandName, staleCutoff, totalOf, soldBySlug],
  );
  const table = useServerTable({ source, filterKeys: ["availability", "brand", "category", "gender"] });
  const filter = (table.query.filters.availability ?? "all") as Filter;
  const brand = table.query.filters.brand ?? "all";
  const categoryFilter = table.query.filters.category ?? "all";
  const genderFilter = table.query.filters.gender ?? "all";
  const filtersActive =
    brand !== "all" ||
    categoryFilter !== "all" ||
    genderFilter !== "all" ||
    table.query.search.trim() !== "";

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
            <div className="relative size-11 rounded-lg overflow-hidden border bg-card shrink-0">
              <Image src={productImage(p)} alt="" fill sizes="44px" className="object-cover" />
            </div>
            <div className="min-w-0">
              <div className="font-bold truncate">{p.name}</div>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="font-mono">{p.code}</span>
                {p.featured && (
                  <Star
                    className="size-3 fill-amber-400 text-amber-400"
                    aria-label={a.products.featured}
                  />
                )}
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
      cell: (p) => brandName(p.brand),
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
      // Price after discount on top, original price below, discount % on the side.
      cell: (p) =>
        isOnSale(p) ? (
          <div className="flex items-center gap-2 whitespace-nowrap tabular-nums">
            <div className="flex flex-col items-start leading-tight">
              <span className="font-bold">{price(p.price)}</span>
              <span className="text-xs text-muted-foreground line-through">{price(p.compareAt!)}</span>
            </div>
            <Badge className="h-5 bg-red-600 px-1.5 text-[11px] text-white">-{discountPercent(p)}%</Badge>
          </div>
        ) : (
          <span className="whitespace-nowrap font-bold tabular-nums">
            {p.price > 0 ? price(p.price) : a.products.askPrice}
          </span>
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
      key: "stock",
      header: a.products.stockCol,
      label: a.products.stockCol,
      sortable: true,
      cell: (p) => {
        const pairs = totalOf(p);
        return isSoldOut(p) || pairs === 0 ? (
          <StatusBadge tone="neutral">{a.products.soldOut}</StatusBadge>
        ) : (
          <StatusBadge tone="success">
            <span className="tabular-nums">{pairs}</span> {a.common.pairs}
          </StatusBadge>
        );
      },
    },
    {
      key: "sold",
      header: a.products.sold,
      label: a.products.sold,
      sortable: true,
      cell: (p) => {
        const sold = soldBySlug.get(p.slug) ?? 0;
        return (
          <span className={sold > 0 ? "font-semibold tabular-nums" : "tabular-nums text-muted-foreground"}>
            {sold} <span className="text-xs font-normal text-muted-foreground">{a.common.pairs}</span>
          </span>
        );
      },
    },
    // The overview's "not updated" link shows when each listing was last saved.
    ...(filter === "stale"
      ? [
          {
            key: "updated",
            header: a.products.lastUpdate,
            label: a.products.lastUpdate,
            sortable: true,
            cell: (p: Product) => (
              <span className="whitespace-nowrap tabular-nums text-muted-foreground" dir="ltr">
                {formatDateTime(lastUpdated(p), locale)}
              </span>
            ),
          } satisfies Column<Product>,
        ]
      : []),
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

      {/* Row 1: tabs. Row 2: filters. Each keeps the other when it changes. */}
      <div className="space-y-3">
        <FilterTabs
          label={a.products.availability}
          value={filter}
          onChange={(value) => table.setFilter("availability", value)}
          options={[
            { id: "all", label: a.common.all, count: counts.all },
            { id: "in-stock", label: a.products.inStock, count: counts["in-stock"] },
            { id: "sold-out", label: a.products.soldOut, count: counts["sold-out"] },
            { id: "sale", label: a.products.sale, count: counts.sale },
            { id: "featured", label: a.products.featuredTab, count: counts.featured },
          ]}
        />
        <FilterRow
          onClear={
            filtersActive
              ? () => table.setQuery({ search: "", filters: { brand: "all", category: "all", gender: "all" } })
              : undefined
          }
        >
          <SearchInput value={table.query.search} onChange={table.setSearch} />
          <Select
            items={[
              { value: "all", label: `${a.products.category}: ${a.common.all}` },
              ...categories.map((c) => ({ value: c.id as string, label: c.label[locale] })),
            ]}
            value={categoryFilter}
            onValueChange={(v) => v && table.setFilter("category", v)}
          >
            <SelectTrigger aria-label={a.products.category} className="h-9 w-full bg-card sm:w-auto sm:min-w-44">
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
              { value: "all", label: `${a.products.gender}: ${a.common.all}` },
              ...GENDERS.map((g) => ({ value: g as string, label: a.products.genders[g] })),
            ]}
            value={genderFilter}
            onValueChange={(v) => v && table.setFilter("gender", v)}
          >
            <SelectTrigger aria-label={a.products.gender} className="h-9 w-full bg-card sm:w-auto sm:min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.products.gender}: {a.common.all}
              </SelectItem>
              {GENDERS.map((g) => (
                <SelectItem key={g} value={g}>
                  {a.products.genders[g]}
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
            <SelectTrigger aria-label={a.products.brand} className="h-9 w-full bg-card sm:w-auto sm:min-w-40">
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
        </FilterRow>
      </div>

      <Panel>
        <BulkBar count={selected.length} onClear={() => setSelected([])}>
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmSoldOut(selected)}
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
        open={confirmSoldOut !== null}
        onOpenChange={(open) => !open && setConfirmSoldOut(null)}
        title={a.products.markSoldOut}
        body={a.products.markSoldOutBody.replace(
          "{pairs}",
          String(
            products
              .filter((p) => confirmSoldOut?.includes(p.slug))
              .reduce((sum, p) => sum + totalOf(p), 0),
          ),
        )}
        confirmLabel={a.products.markSoldOut}
        onConfirm={() => {
          if (!confirmSoldOut) return;
          const chosen = products.filter((p) => confirmSoldOut.includes(p.slug));
          // Through the stock log, so Stock shows 0 pairs and the change can be traced.
          applyStock(
            chosen.flatMap((p) => {
              const colors = colorsOf(p);
              return p.sizes.flatMap((size) =>
                colors.length > 0
                  ? colors.map((c) => ({ product: p, size, color: c.id, qty: 0, reason: "correction" as const, note: a.products.markSoldOut }))
                  : [{ product: p, size, qty: 0, reason: "correction" as const, note: a.products.markSoldOut }],
              );
            }),
          );
          for (const p of chosen) {
            logActivity({ module: "products", action: "update", target: p.name, targetId: p.slug, note: a.products.markSoldOut });
          }
          toast.success(a.common.saved);
          setSelected([]);
        }}
      />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        onConfirm={() => {
          if (!confirm) return;
          for (const slug of confirm) {
            const p = products.find((x) => x.slug === slug);
            if (p) logActivity({ module: "products", action: "delete", target: p.name, targetId: slug });
          }
          if (confirm.length === 1) deleteProduct(confirm[0]);
          else bulkDelete(confirm);
          setSelected((prev) => prev.filter((s) => !confirm.includes(s)));
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
