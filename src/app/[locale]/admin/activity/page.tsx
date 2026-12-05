"use client";

import { ArrowRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { DataTable, type Column } from "@/components/admin/data-table";
import {
  ConfirmDialog,
  EmptyRows,
  FilterRow,
  FilterTabs,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  SearchInput,
  StatusBadge,
} from "@/components/admin/ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { activityHref, describeActivity, formatDateTime, useAdminI18n } from "@/lib/admin/i18n";
import { useActivity, useSession } from "@/lib/admin/stores";
import { createLocalSource } from "@/lib/admin/table-query";
import { activityTone } from "@/lib/admin/tones";
import { modules, type ActivityAction, type ActivityEntry } from "@/lib/admin/types";
import { useServerTable } from "@/lib/admin/use-server-table";

const actionList: ActivityAction[] = ["create", "update", "status", "delete", "void", "stock"];

export default function ActivityPage() {
  const { a, locale, href } = useAdminI18n();
  const { can, staff } = useSession();
  const activity = useActivity();
  const [clearing, setClearing] = useState(false);

  const source = useMemo(
    () =>
      createLocalSource(activity.items, {
        searchText: (e) =>
          `${e.target} ${e.staffName} ${a.nav[e.module]} ${a.activity.actions[e.action]} ${e.note ?? ""}`,
        filters: {
          action: (e, value) => e.action === value,
          module: (e, value) => e.module === value,
          staff: (e, value) => e.staffId === value,
        },
        sorters: {
          date: (e) => e.createdAt,
          staff: (e) => e.staffName,
          action: (e) => actionList.indexOf(e.action),
          module: (e) => a.nav[e.module],
          target: (e) => e.target,
        },
      }),
    [activity.items, a],
  );
  const table = useServerTable({
    source,
    filterKeys: ["action", "module", "staff"],
    defaults: { sort: { id: "date", desc: true }, pageSize: 20 },
  });

  const actionFilter = (table.query.filters.action ?? "all") as ActivityAction | "all";
  const moduleFilter = table.query.filters.module ?? "all";
  const staffFilter = table.query.filters.staff ?? "all";
  const filtersActive =
    moduleFilter !== "all" || staffFilter !== "all" || table.query.search.trim() !== "";

  // Everyone who appears in the log, including members removed since.
  const people = useMemo(() => {
    const map = new Map<string, string>(staff.map((s) => [s.id, s.name]));
    for (const e of activity.items) if (!map.has(e.staffId)) map.set(e.staffId, e.staffName);
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [staff, activity.items]);

  if (!can("activity")) return <NoAccess />;
  if (!activity.hydrated) return <LoadingRows />;

  const columns: Column<ActivityEntry>[] = [
    {
      key: "date",
      header: a.activity.when,
      sortable: true,
      cell: (e) => (
        <span className="whitespace-nowrap text-muted-foreground tabular-nums" dir="ltr">
          {formatDateTime(e.createdAt, locale)}
        </span>
      ),
    },
    {
      key: "staff",
      header: a.activity.who,
      label: a.activity.who,
      sortable: true,
      cell: (e) => (
        <div className="flex items-center gap-2 min-w-[120px]">
          <Avatar size="sm">
            <AvatarFallback className="text-[10px] font-bold">{e.staffName.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <span className="font-semibold truncate">{e.staffName}</span>
        </div>
      ),
    },
    {
      key: "action",
      header: a.activity.action,
      label: a.activity.action,
      sortable: true,
      cell: (e) => <StatusBadge tone={activityTone[e.action]}>{a.activity.actions[e.action]}</StatusBadge>,
    },
    {
      key: "module",
      header: a.activity.section,
      label: a.activity.section,
      sortable: true,
      hideBelow: "md",
      cell: (e) => <span className="whitespace-nowrap">{a.nav[e.module]}</span>,
    },
    {
      key: "target",
      header: a.activity.record,
      label: a.activity.record,
      sortable: true,
      cell: (e) => {
        const link = activityHref(e);
        return link ? (
          <Link href={href(link)} onClick={(ev) => ev.stopPropagation()} className="font-semibold hover:underline">
            {e.target}
          </Link>
        ) : (
          <span className="font-semibold">{e.target}</span>
        );
      },
    },
    {
      key: "details",
      header: a.activity.details,
      label: a.activity.details,
      hideBelow: "lg",
      cell: (e) => {
        const detail = describeActivity(e, a, locale);
        if (!detail) return <span className="text-muted-foreground">—</span>;
        return typeof detail === "string" ? (
          <span className="text-muted-foreground">{detail}</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
            {detail.label && <span className="me-1">{detail.label}</span>}
            {detail.from}
            <ArrowRight className="size-3 rtl:rotate-180" />
            <span className="font-semibold text-foreground">{detail.to}</span>
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={a.nav.activity}
        subtitle={a.activity.subtitle}
        actions={
          can("activity", "delete") &&
          activity.items.length > 0 && (
            <Button variant="destructive" onClick={() => setClearing(true)}>
              <Trash2 data-icon="inline-start" />
              {a.activity.clear}
            </Button>
          )
        }
      />

      <div className="space-y-3">
        <FilterTabs
          label={a.activity.action}
          value={actionFilter}
          onChange={(value) => table.setFilter("action", value)}
          options={[
            { id: "all" as const, label: a.common.all, count: activity.items.length },
            ...actionList.map((act) => ({
              id: act,
              label: a.activity.actions[act],
              count: activity.items.filter((e) => e.action === act).length,
            })),
          ]}
        />
        <FilterRow
          onClear={
            filtersActive
              ? () => table.setQuery({ search: "", filters: { module: "all", staff: "all" } })
              : undefined
          }
        >
          <Select
            items={[
              { value: "all", label: `${a.activity.section}: ${a.common.all}` },
              ...modules.filter((m) => m !== "activity").map((m) => ({ value: m as string, label: a.nav[m] })),
            ]}
            value={moduleFilter}
            onValueChange={(v) => v && table.setFilter("module", v)}
          >
            <SelectTrigger aria-label={a.activity.section} className="h-9 w-full bg-card sm:w-auto sm:min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.activity.section}: {a.common.all}
              </SelectItem>
              {modules
                .filter((m) => m !== "activity")
                .map((m) => (
                  <SelectItem key={m} value={m}>
                    {a.nav[m]}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Select
            items={[
              { value: "all", label: `${a.activity.who}: ${a.common.all}` },
              ...people.map((p) => ({ value: p.id, label: p.name })),
            ]}
            value={staffFilter}
            onValueChange={(v) => v && table.setFilter("staff", v)}
          >
            <SelectTrigger aria-label={a.activity.who} className="h-9 w-full bg-card sm:w-auto sm:min-w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.activity.who}: {a.common.all}
              </SelectItem>
              {people.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SearchInput value={table.query.search} onChange={table.setSearch} />
        </FilterRow>
      </div>

      <Panel>
        <DataTable
          table={table}
          columns={columns}
          rowKey={(e) => e.id}
          empty={<EmptyRows title={a.activity.empty} description={a.activity.emptyHint} />}
        />
      </Panel>

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title={a.activity.clearTitle}
        body={a.activity.clearBody}
        confirmLabel={a.activity.clear}
        onConfirm={() => {
          activity.clear();
          toast.success(a.common.deleted);
        }}
      />
    </>
  );
}
