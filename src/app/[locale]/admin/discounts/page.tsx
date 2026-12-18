"use client";

import { Copy, Eye, Pause, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { duplicateDiscount, toggleDiscount } from "@/components/admin/discount-actions";
import {
  DiscountStatusBadge,
  DiscountValueBadge,
  emptyUsage,
  useDiscountText,
  useDiscountUsage,
} from "@/components/admin/discount-parts";
import { DataTable, type Column } from "@/components/admin/data-table";
import { dayBounds, DateRangeFilter } from "@/components/admin/date-range-filter";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { useServerTable } from "@/lib/admin/use-server-table";
import {
  coveredSizes,
  DISCOUNT_STATUSES,
  discountStatus,
  useDiscountPricing,
  useDiscounts,
  type Discount,
  type DiscountStatus,
} from "@/lib/store/discounts";
import { formatNumber } from "@/lib/format";
import { useSeller } from "@/lib/store/seller-store";

type Filter = "all" | DiscountStatus;

/** Running first, then the ones still to come, paused, and finally the finished ones. */
const statusOrder: Record<DiscountStatus, number> = { active: 0, scheduled: 1, paused: 2, expired: 3 };

export default function DiscountsPage() {
  const router = useRouter();
  const { a, href, price } = useAdminI18n();
  const { can } = useSession();
  const { items: discounts, hydrated, remove } = useDiscounts();
  const { products, hydrated: productsHydrated } = useSeller();
  const { now } = useDiscountPricing("website");
  const { usage } = useDiscountUsage();
  const text = useDiscountText();
  const [confirm, setConfirm] = useState<Discount | null>(null);

  const statusOf = (d: Discount) => discountStatus(d, now);

  /** Products each discount covers in at least one size. */
  const coverage = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of discounts) map.set(d.id, products.filter((p) => coveredSizes(d, p).length > 0).length);
    return map;
  }, [discounts, products]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: discounts.length, active: 0, scheduled: 0, paused: 0, expired: 0 };
    for (const d of discounts) c[discountStatus(d, now)] += 1;
    return c;
  }, [discounts, now]);

  const source = useMemo(
    () =>
      createLocalSource(discounts, {
        searchText: (d) => `${d.name} ${d.note}`,
        filters: {
          status: (d, value) => discountStatus(d, now) === value,
          // A discount matches when the window it runs in overlaps the picked days.
          from: (d, value) => {
            const { start } = dayBounds(value, undefined);
            return start === null || !d.endsAt || new Date(d.endsAt).getTime() >= start;
          },
          to: (d, value) => {
            const { end } = dayBounds(undefined, value);
            return end === null || !d.startsAt || new Date(d.startsAt).getTime() <= end;
          },
        },
        sorters: {
          name: (d) => d.name,
          status: (d) => statusOrder[discountStatus(d, now)],
          products: (d) => coverage.get(d.id) ?? 0,
          schedule: (d) => d.startsAt ?? d.createdAt,
          used: (d) => usage.get(d.id)?.uses ?? 0,
        },
      }),
    [discounts, now, coverage, usage],
  );
  const table = useServerTable({
    source,
    filterKeys: ["status", "from", "to"],
    defaults: { sort: { id: "status", desc: false } },
  });
  const filter = (table.query.filters.status ?? "all") as Filter;

  if (!can("discounts")) return <NoAccess />;
  if (!hydrated || !productsHydrated) return <LoadingRows />;

  const canEdit = can("discounts", "edit");
  const canCreate = can("discounts", "create");
  const canDelete = can("discounts", "delete");
  const viewHref = (d: Discount) => `${href("/admin/discounts/view/")}?id=${encodeURIComponent(d.id)}`;
  const editHref = (d: Discount) => `${href("/admin/discounts/edit/")}?id=${encodeURIComponent(d.id)}`;

  const columns: Column<Discount>[] = [
    {
      key: "name",
      header: a.discounts.name,
      sortable: true,
      cell: (d) => (
        <div className="min-w-[180px] max-w-xs">
          <div className="flex items-center gap-2">
            <DiscountValueBadge discount={d} />
            <span className="truncate font-bold">{d.name}</span>
          </div>
          <div className="mt-1 truncate text-[11px] text-muted-foreground">{text.coverage(d).join(" · ")}</div>
        </div>
      ),
    },
    {
      key: "channels",
      header: a.discounts.channels,
      label: a.discounts.channels,
      hideBelow: "lg",
      cell: (d) => (
        <div className="flex flex-wrap gap-1">
          {d.channels.map((c) => (
            <Badge key={c} variant="secondary" className="font-medium">
              {a.discounts.channelNames[c]}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "products",
      header: a.discounts.coveredProducts,
      label: a.discounts.coveredProducts,
      sortable: true,
      hideBelow: "sm",
      cell: (d) => <span className="font-semibold tabular-nums">{coverage.get(d.id) ?? 0}</span>,
    },
    {
      key: "schedule",
      header: a.discounts.schedule,
      label: a.discounts.schedule,
      sortable: true,
      hideBelow: "md",
      cell: (d) => (
        <div className="whitespace-nowrap text-xs">
          <div>{text.starts(d)}</div>
          <div className="text-muted-foreground">→ {text.ends(d)}</div>
        </div>
      ),
    },
    {
      key: "used",
      header: a.discounts.timesUsed,
      label: a.discounts.timesUsed,
      sortable: true,
      hideBelow: "lg",
      cell: (d) => {
        const u = usage.get(d.id) ?? emptyUsage;
        return (
          <div className="text-xs tabular-nums">
            <div className="font-semibold">{formatNumber(u.uses)}</div>
            {u.savings > 0 && <div className="text-muted-foreground">−{price(u.savings)}</div>}
          </div>
        );
      },
    },
    {
      key: "status",
      header: a.discounts.status,
      label: a.discounts.status,
      sortable: true,
      cell: (d) => <DiscountStatusBadge status={statusOf(d)} />,
    },
    {
      key: "actions",
      header: <span className="sr-only">{a.common.actions}</span>,
      cell: (d) => (
        <RowActions
          onEdit={canEdit ? () => router.push(editHref(d)) : undefined}
          onDelete={canDelete ? () => setConfirm(d) : undefined}
        >
          {canEdit && statusOf(d) !== "expired" && (
            <IconAction
              label={d.enabled ? a.discounts.pause : a.discounts.resume}
              onClick={() => toggleDiscount(d, a)}
            >
              {d.enabled ? <Pause /> : <Play />}
            </IconAction>
          )}
          {canCreate && (
            <IconAction
              label={a.discounts.duplicate}
              onClick={() => router.push(editHref(duplicateDiscount(d, a)))}
            >
              <Copy />
            </IconAction>
          )}
          <IconAction label={a.common.view} onClick={() => router.push(viewHref(d))}>
            <Eye />
          </IconAction>
        </RowActions>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.discounts}
        subtitle={a.discounts.subtitle}
        actions={
          canCreate && (
            <Button nativeButton={false} render={<Link href={href("/admin/discounts/new/")} />}>
              <Plus data-icon="inline-start" />
              {a.discounts.add}
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <FilterTabs
          label={a.nav.discounts}
          value={filter}
          onChange={(value) => table.setFilter("status", value)}
          options={[
            { id: "all" as Filter, label: a.common.all, count: counts.all },
            ...DISCOUNT_STATUSES.map((s) => ({ id: s as Filter, label: a.discounts.statuses[s], count: counts[s] })),
          ]}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput value={table.query.search} onChange={table.setSearch} />
          <DateRangeFilter
            from={table.query.filters.from ?? ""}
            to={table.query.filters.to ?? ""}
            onChange={(range) => table.setQuery({ filters: range })}
          />
        </div>
      </div>

      <Panel>
        <DataTable table={table} columns={columns} rowKey={(d) => d.id} onRowClick={(d) => router.push(viewHref(d))} />
      </Panel>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={a.discounts.deleteTitle.replace("{name}", confirm?.name ?? "")}
        body={a.discounts.deleteBody}
        onConfirm={() => {
          if (!confirm) return;
          remove(confirm.id);
          logActivity({ module: "discounts", action: "delete", target: confirm.name, targetId: confirm.id });
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
