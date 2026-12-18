"use client";

import { ArrowLeft, Copy, Pause, Pencil, Play, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { SortHead, useLocalSort } from "@/components/admin/data-table";
import {
  DiscountStatusBadge,
  DiscountValueBadge,
  emptyUsage,
  sizesText,
  useDiscountText,
  useDiscountUsage,
} from "@/components/admin/discount-parts";
import { ConfirmDialog, EmptyRows, PageHeader, Panel, StatCard, StatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { productImage } from "@/data/products";
import { formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSession, useStock } from "@/lib/admin/stores";
import { useBrands } from "@/lib/store/brands";
import { useCategories } from "@/lib/store/categories";
import {
  applyDiscount,
  coveredSizes,
  discountStatus,
  quote,
  useDiscountPricing,
  useDiscounts,
  type Discount,
} from "@/lib/store/discounts";
import { useSeller } from "@/lib/store/seller-store";
import { formatNumber } from "@/lib/format";

import { duplicateDiscount, toggleDiscount } from "./discount-actions";

/** Usage records listed before the rest are cut off. */
const USAGE_ROWS = 25;

/**
 * Everything about one discount: its rules in plain words, each covered
 * product at its sale price (per size when only some sizes are cut, and
 * flagged when a bigger discount wins), and the orders and register sales it
 * has priced.
 */
export function DiscountDetailView({ discount }: { discount: Discount }) {
  const router = useRouter();
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { can } = useSession();
  const { products } = useSeller();
  const { nameOf } = useBrands();
  const { labelOf } = useCategories();
  const { qtyOf } = useStock();
  const { live, now } = useDiscountPricing("website");
  const { usage: allUsage } = useDiscountUsage();
  const text = useDiscountText();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const status = discountStatus(discount, now);
  const usage = allUsage.get(discount.id) ?? emptyUsage;
  const productName = (slug: string) => products.find((p) => p.slug === slug)?.name ?? slug;

  const rows = useMemo(
    () =>
      products
        .map((p) => {
          const sizes = coveredSizes(discount, p);
          if (sizes.length === 0) return null;
          // Is another discount giving this product a bigger cut right now? Then that one is charged.
          const best = status === "active" ? quote(p, sizes[0], live).discount : null;
          return {
            product: p,
            sizes,
            allSizes: sizes.length === p.sizes.length,
            sale: applyDiscount(discount, p.price),
            pairs: sizes.reduce((n, s) => n + qtyOf(p, s), 0),
            beatenBy: best && best.id !== discount.id ? best : null,
          };
        })
        .filter((row) => row !== null),
    [products, discount, status, live, qtyOf],
  );
  const pairs = rows.reduce((n, r) => n + r.pairs, 0);
  const productTable = useLocalSort(rows, {
    product: (r) => r.product.name,
    sizes: (r) => r.sizes.length,
    base: (r) => r.product.price,
    sale: (r) => r.sale,
    pairs: (r) => r.pairs,
  });
  const usageTable = useLocalSort(
    usage.records,
    {
      record: (u) => u.label,
      date: (u) => u.createdAt,
      pairs: (u) => u.pairs,
      revenue: (u) => u.revenue,
      savings: (u) => u.savings,
    },
    { id: "date", desc: true },
  );
  const productSort = { sort: productTable.sort, onSort: productTable.setSort };
  const usageSort = { sort: usageTable.sort, onSort: usageTable.setSort };

  const canEdit = can("discounts", "edit");
  const editHref = `${href("/admin/discounts/edit/")}?id=${encodeURIComponent(discount.id)}`;

  return (
    <>
      <div className="space-y-2">
        <Link
          href={href("/admin/discounts/")}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" />
          {a.discounts.backToDiscounts}
        </Link>
        <PageHeader
          title={discount.name}
          subtitle={discount.note || text.coverage(discount).join(" · ")}
          actions={
            <>
              {canEdit && status !== "expired" && (
                <Button variant="outline" onClick={() => toggleDiscount(discount, a)}>
                  {discount.enabled ? <Pause data-icon="inline-start" /> : <Play data-icon="inline-start" />}
                  {discount.enabled ? a.discounts.pause : a.discounts.resume}
                </Button>
              )}
              {can("discounts", "create") && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const copy = duplicateDiscount(discount, a);
                    router.push(`${href("/admin/discounts/edit/")}?id=${encodeURIComponent(copy.id)}`);
                  }}
                >
                  <Copy data-icon="inline-start" />
                  {a.discounts.duplicate}
                </Button>
              )}
              {can("discounts", "delete") && (
                <Button
                  variant="outline"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 data-icon="inline-start" />
                  {a.common.delete}
                </Button>
              )}
              {canEdit && (
                <Button nativeButton={false} render={<Link href={editHref} />}>
                  <Pencil data-icon="inline-start" />
                  {a.common.edit}
                </Button>
              )}
            </>
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={a.discounts.status}
          value={<DiscountStatusBadge status={status} />}
          hint={`${text.starts(discount)} → ${text.ends(discount)}`}
        />
        <StatCard
          label={a.discounts.coveredProducts}
          value={formatNumber(rows.length)}
          hint={`${formatNumber(pairs)} ${a.discounts.coveredPairs.toLowerCase()}`}
        />
        <StatCard
          label={a.discounts.timesUsed}
          value={formatNumber(usage.uses)}
          hint={`${formatNumber(usage.pairs)} ${a.discounts.pairsSold.toLowerCase()} · ${price(usage.revenue)}`}
        />
        <StatCard label={a.discounts.savingsGiven} value={price(usage.savings)} hint={a.discounts.savingsHint} />
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Covered products */}
        <div className="space-y-5 lg:col-span-7 xl:col-span-8">
          <Panel
            title={a.discounts.coveredProducts}
            description={a.discounts.previewHint}
            action={<Badge variant="secondary">{rows.length}</Badge>}
          >
            {rows.length === 0 ? (
              <EmptyRows title={a.discounts.nothingCovered} description={a.discounts.scopeHints[discount.scope]} />
            ) : (
              <Table>
                <TableHeader className="bg-card">
                  <TableRow className="hover:bg-transparent">
                    <SortHead id="product" {...productSort}>{a.products.product}</SortHead>
                    <SortHead id="sizes" {...productSort} className="hidden sm:table-cell">{a.discounts.sizes}</SortHead>
                    <SortHead id="base" {...productSort} className="text-end">{a.discounts.basePrice}</SortHead>
                    <SortHead id="sale" {...productSort} className="text-end">{a.discounts.salePrice}</SortHead>
                    <SortHead id="pairs" {...productSort} className="hidden text-end md:table-cell">{a.discounts.coveredPairs}</SortHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productTable.rows.map((row) => (
                    <TableRow key={row.product.slug}>
                      <TableCell className="ps-4">
                        <Link
                          href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(row.product.slug)}`}
                          className="flex min-w-[180px] items-center gap-3 hover:underline"
                        >
                          <span className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-white dark:bg-card">
                            <Image src={productImage(row.product)} alt="" fill sizes="40px" className="object-contain p-0.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold">{row.product.name}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {nameOf(row.product.brand)} · {labelOf(row.product.category, locale)} ·{" "}
                              {a.products.genders[row.product.gender]}
                            </span>
                          </span>
                        </Link>
                        {row.beatenBy && (
                          <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                            {a.discounts.beatenBy.replace("{name}", row.beatenBy.name)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell" dir="ltr">
                        {row.allSizes ? a.discounts.allSizes : sizesText(row.sizes, fmtSize, a.discounts.sizesList)}
                      </TableCell>
                      <TableCell className="text-end text-xs tabular-nums text-muted-foreground">
                        {row.product.price > 0 ? price(row.product.price) : "—"}
                      </TableCell>
                      <TableCell className="text-end text-xs font-bold tabular-nums text-foreground">
                        {row.product.price > 0 ? price(row.sale) : "—"}
                      </TableCell>
                      <TableCell className="hidden pe-4 text-end text-xs tabular-nums md:table-cell">
                        {row.pairs}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>

          {/* Usage */}
          <Panel title={a.discounts.usage} description={a.discounts.usageHint}>
            {usage.records.length === 0 ? (
              <EmptyRows title={a.discounts.noUsage} description={a.discounts.noUsageHint} />
            ) : (
              <Table>
                <TableHeader className="bg-card">
                  <TableRow className="hover:bg-transparent">
                    <SortHead id="record" {...usageSort}>{a.discounts.record}</SortHead>
                    <SortHead id="date" {...usageSort} className="hidden sm:table-cell">{a.common.date}</SortHead>
                    <SortHead id="pairs" {...usageSort} className="text-end">{a.common.pairs}</SortHead>
                    <SortHead id="revenue" {...usageSort} className="text-end">{a.discounts.revenue}</SortHead>
                    <SortHead id="savings" {...usageSort} className="text-end">{a.discounts.savingsGiven}</SortHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usageTable.rows.slice(0, USAGE_ROWS).map((use) => (
                    <TableRow key={`${use.kind}-${use.id}`}>
                      <TableCell className="ps-4">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone={use.kind === "order" ? "info" : "neutral"}>
                            {use.kind === "order" ? a.discounts.order : a.discounts.registerSale}
                          </StatusBadge>
                          {use.kind === "order" ? (
                            <Link
                              href={`${href("/admin/orders/view/")}?id=${encodeURIComponent(use.id)}`}
                              className="text-xs font-semibold tabular-nums hover:underline"
                            >
                              {use.label}
                            </Link>
                          ) : (
                            <span className="text-xs font-semibold tabular-nums">{use.label}</span>
                          )}
                        </div>
                        {use.customer && (
                          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{use.customer}</div>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                        {formatDateTime(use.createdAt, locale)}
                      </TableCell>
                      <TableCell className="text-end text-xs tabular-nums">{use.pairs}</TableCell>
                      <TableCell className="text-end text-xs font-semibold tabular-nums">{price(use.revenue)}</TableCell>
                      <TableCell className="pe-4 text-end text-xs tabular-nums text-muted-foreground">
                        {use.savings > 0 ? `−${price(use.savings)}` : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Panel>
        </div>

        {/* Rules */}
        <div className="space-y-5 lg:sticky lg:top-18 lg:col-span-5 xl:col-span-4">
          <Panel title={a.discounts.rules}>
            <dl className="divide-y text-sm">
              <Rule label={a.discounts.value}>
                <div className="flex flex-wrap items-center gap-2">
                  <DiscountValueBadge discount={discount} />
                  <span className="text-xs text-muted-foreground">{a.discounts.kinds[discount.kind]}</span>
                </div>
              </Rule>
              <Rule label={a.discounts.appliesTo}>{a.discounts.scopes[discount.scope]}</Rule>
              {discount.scope === "filters" && (
                <>
                  <Rule label={a.discounts.brands}>
                    <Chips items={discount.brands.map(nameOf)} any={a.discounts.anyOf} />
                  </Rule>
                  <Rule label={a.discounts.categories}>
                    <Chips items={discount.categories.map((c) => labelOf(c, locale))} any={a.discounts.anyOf} />
                  </Rule>
                  <Rule label={a.discounts.genders}>
                    <Chips items={discount.genders.map((g) => a.products.genders[g])} any={a.discounts.anyOf} />
                  </Rule>
                </>
              )}
              {discount.scope === "products" && (
                <Rule label={a.discounts.products}>
                  <Chips items={discount.products.map(productName)} any="—" />
                </Rule>
              )}
              <Rule label={a.discounts.sizes}>
                {discount.sizes.length === 0 ? (
                  a.discounts.allSizes
                ) : (
                  <span dir="ltr">{sizesText(discount.sizes, fmtSize, a.discounts.sizesList)}</span>
                )}
              </Rule>
              {discount.scope !== "products" && discount.excluded.length > 0 && (
                <Rule label={a.discounts.excluded}>
                  <Chips items={discount.excluded.map(productName)} any="—" />
                </Rule>
              )}
              <Rule label={a.discounts.channels}>
                <Chips items={discount.channels.map((c) => a.discounts.channelNames[c])} any="—" />
              </Rule>
              <Rule label={a.discounts.couponCode}>
                {discount.code ? (
                  <span className="font-mono font-semibold" dir="ltr">
                    {discount.code}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{a.discounts.noCode}</span>
                )}
              </Rule>
              <Rule label={a.discounts.startsAt}>{text.starts(discount)}</Rule>
              <Rule label={a.discounts.endsAt}>{text.ends(discount)}</Rule>
              {discount.note && <Rule label={a.discounts.note}>{discount.note}</Rule>}
              <Rule label={a.discounts.created}>{formatDateTime(discount.createdAt, locale)}</Rule>
              <Rule label={a.discounts.updated}>{formatDateTime(discount.updatedAt, locale)}</Rule>
            </dl>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={a.discounts.deleteTitle.replace("{name}", discount.name)}
        body={a.discounts.deleteBody}
        onConfirm={() => {
          useDiscounts.remove(discount.id);
          logActivity({ module: "discounts", action: "delete", target: discount.name, targetId: discount.id });
          toast.success(a.common.deleted);
          router.push(href("/admin/discounts/"));
        }}
      />
    </>
  );
}

function Rule({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 px-4 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-xs font-medium">{children}</dd>
    </div>
  );
}

function Chips({ items, any }: { items: string[]; any: string }) {
  if (items.length === 0) return <span className="text-muted-foreground">{any}</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item, i) => (
        <Badge key={`${item}-${i}`} variant="secondary" className="font-medium">
          {item}
        </Badge>
      ))}
    </div>
  );
}
