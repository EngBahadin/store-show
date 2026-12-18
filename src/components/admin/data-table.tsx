"use client";

import {
  columnVisibilityFeature,
  functionalUpdate,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type Column as TanColumn,
  type ColumnDef,
  type ColumnVisibilityState,
  type PaginationState,
  type RowData,
  type RowSelectionState,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  Columns3,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { EmptyRows } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminI18n } from "@/lib/admin/i18n";
import { PAGE_SIZES, sortRows, type Comparable, type SortState } from "@/lib/admin/table-query";
import type { ServerTable } from "@/lib/admin/use-server-table";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/* A server-driven data table: TanStack Table holds sorting, pagination,
   selection and column visibility in manual mode, the `ServerTable` from
   useServerTable() fetches each page, and every element is a shadcn/ui
   primitive. Pages describe columns; they never sort or slice rows. */

export type Column<T> = {
  /** Column id; also the sort key sent to the data source. */
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide on narrow screens to keep the table readable. */
  hideBelow?: "sm" | "md" | "lg";
  /** Lets the header sort by this column (the source needs a sorter for `key`). */
  sortable?: boolean;
  /** Plain-text name for the column menu. Columns without one can't be hidden. */
  label?: string;
};

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
});
type Features = typeof features;

const hideClass = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

export function DataTable<T extends RowData>({
  table: server,
  columns,
  rowKey,
  selected,
  onSelectedChange,
  onRowClick,
  empty,
}: {
  table: ServerTable<T>;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  selected?: string[];
  onSelectedChange?: (keys: string[]) => void;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
}) {
  const { a } = useAdminI18n();
  const selectable = Boolean(selected && onSelectedChange);
  const { query, setQuery } = server;

  // Column definitions only carry what TanStack needs (id + capabilities), so
  // they stay stable across renders; cells are rendered from `columns` below.
  const signature = JSON.stringify(columns.map((c) => [c.key, Boolean(c.sortable), Boolean(c.label)]));
  const defs = useMemo(
    () =>
      (JSON.parse(signature) as [string, boolean, boolean][]).map(
        ([id, sortable, hideable]): ColumnDef<Features, T> => ({
          id,
          // TanStack only lets accessor columns sort; the value is unused
          // because the data source does the actual sorting.
          accessorFn: () => 0,
          enableSorting: sortable,
          enableHiding: hideable,
        }),
      ),
    [signature],
  );
  const byKey = new Map(columns.map((c) => [c.key, c]));

  const sorting: SortingState = query.sort ? [{ id: query.sort.id, desc: query.sort.desc }] : [];
  const pagination: PaginationState = { pageIndex: query.page, pageSize: query.pageSize };
  const rowSelection: RowSelectionState = Object.fromEntries((selected ?? []).map((k) => [k, true]));
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});

  const table = useTable<Features, T>({
    features,
    columns: defs,
    data: server.rows,
    getRowId: rowKey,
    rowCount: server.total,
    manualPagination: true,
    manualSorting: true,
    enableMultiSort: false,
    enableRowSelection: selectable,
    state: { sorting, pagination, rowSelection, columnVisibility },
    onSortingChange: (updater: Updater<SortingState>) => {
      const next = functionalUpdate(updater, sorting)[0];
      setQuery({ sort: next ? { id: next.id, desc: next.desc } : null });
    },
    onPaginationChange: (updater: Updater<PaginationState>) => {
      const next = functionalUpdate(updater, pagination);
      setQuery(
        next.pageSize !== pagination.pageSize
          ? { pageSize: next.pageSize }
          : { page: next.pageIndex },
      );
    },
    onRowSelectionChange: (updater: Updater<RowSelectionState>) => {
      const next = functionalUpdate(updater, rowSelection);
      onSelectedChange?.(Object.keys(next).filter((k) => next[k]));
    },
    onColumnVisibilityChange: setColumnVisibility,
  });

  const visibleColumns = table.getVisibleLeafColumns();
  const colSpan = visibleColumns.length + (selectable ? 1 : 0);
  const refetching = server.loading && !server.initialLoading;

  let body: ReactNode;
  if (server.error) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={colSpan} className="p-0">
          <Empty className="py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TriangleAlert />
              </EmptyMedia>
              <EmptyTitle>{a.table.error}</EmptyTitle>
              <EmptyDescription>{server.error.message}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" variant="outline" onClick={server.refresh}>
                <RotateCcw data-icon="inline-start" />
                {a.table.retry}
              </Button>
            </EmptyContent>
          </Empty>
        </TableCell>
      </TableRow>
    );
  } else if (server.initialLoading) {
    body = Array.from({ length: Math.min(query.pageSize, 8) }, (_, i) => (
      <TableRow key={i} className="hover:bg-transparent">
        {selectable && (
          <TableCell className="ps-4">
            <Skeleton className="size-4" />
          </TableCell>
        )}
        {visibleColumns.map((column) => (
          <TableCell
            key={column.id}
            className={cn("px-4 py-3.5", byKey.get(column.id)?.hideBelow && hideClass[byKey.get(column.id)!.hideBelow!])}
          >
            <Skeleton className="h-4 w-full max-w-32" />
          </TableCell>
        ))}
      </TableRow>
    ));
  } else if (server.rows.length === 0) {
    body = (
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={colSpan} className="p-0 whitespace-normal">
          {empty ?? <EmptyRows />}
        </TableCell>
      </TableRow>
    );
  } else {
    body = table.getRowModel().rows.map((row) => (
      <TableRow
        key={row.id}
        data-state={row.getIsSelected() ? "selected" : undefined}
        onClick={onRowClick ? () => onRowClick(row.original) : undefined}
        className={cn(onRowClick && "cursor-pointer")}
      >
        {selectable && (
          <TableCell className="ps-4" onClick={(e) => e.stopPropagation()}>
            <Checkbox
              checked={row.getIsSelected()}
              onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
              aria-label={a.table.selectRow}
            />
          </TableCell>
        )}
        {row.getVisibleCells().map((cell) => {
          const col = byKey.get(cell.column.id);
          return (
            <TableCell
              key={cell.id}
              className={cn("px-4 py-3 whitespace-normal", col?.hideBelow && hideClass[col.hideBelow], col?.className)}
            >
              {col?.cell(row.original)}
            </TableCell>
          );
        })}
      </TableRow>
    ));
  }

  return (
    <div aria-busy={server.loading} className="overflow-hidden rounded-lg border">
      <Table className="text-xs" containerClassName="rounded-none! border-0!">
        <TableHeader className="bg-card">
          <TableRow className="hover:bg-transparent">
            {selectable && (
              <TableHead className="w-10 ps-4">
                <Checkbox
                  checked={table.getIsAllPageRowsSelected()}
                  indeterminate={table.getIsSomePageRowsSelected()}
                  onCheckedChange={(value) => table.toggleAllPageRowsSelected(Boolean(value))}
                  disabled={server.rows.length === 0}
                  aria-label={a.table.selectAll}
                />
              </TableHead>
            )}
            {visibleColumns.map((column) => {
              const col = byKey.get(column.id);
              const sorted = column.getIsSorted();
              return (
                <TableHead
                  key={column.id}
                  scope="col"
                  aria-sort={
                    column.getCanSort()
                      ? sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : "none"
                      : undefined
                  }
                  className={cn(
                    "px-4 text-xs font-semibold text-muted-foreground",
                    col?.hideBelow && hideClass[col.hideBelow],
                    col?.className,
                  )}
                >
                  {column.getCanSort() ? (
                    <SortableHeader column={column} title={col?.header} />
                  ) : (
                    col?.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody className={cn("transition-opacity", refetching && "opacity-60")}>{body}</TableBody>
      </Table>

      <DataTablePagination
        server={server}
        canPrevious={table.getCanPreviousPage()}
        canNext={table.getCanNextPage()}
        onPage={(page) => table.setPageIndex(page)}
        onPageSize={(size) => table.setPageSize(size)}
        selectedCount={selected?.length ?? 0}
        columnsMenu={
          <ColumnsMenu
            columns={table.getAllLeafColumns().filter((c) => c.getCanHide())}
            labelOf={(id) => byKey.get(id)?.label ?? id}
          />
        }
      />
    </div>
  );
}

/* ------------------------------------------------------------- header */

function SortableHeader<T extends RowData>({ column, title }: { column: TanColumn<Features, T>; title: ReactNode }) {
  return (
    <SortMenu
      title={title}
      sorted={column.getIsSorted()}
      onSort={(desc) => (desc === null ? column.clearSorting() : column.toggleSorting(desc))}
    />
  );
}

/** The column-header sort menu every admin table shares (ascending / descending / clear). */
export function SortMenu({
  title,
  sorted,
  onSort,
}: {
  title: ReactNode;
  sorted: false | "asc" | "desc";
  /** `null` clears the sort. */
  onSort: (desc: boolean | null) => void;
}) {
  const { a } = useAdminI18n();
  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ChevronsUpDown;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "-ms-2 h-7 px-2 text-xs font-semibold text-muted-foreground data-popup-open:bg-muted",
              sorted && "text-foreground",
            )}
          />
        }
      >
        {title}
        <Icon data-icon="inline-end" className={cn(!sorted && "opacity-50")} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuItem onClick={() => onSort(false)}>
          <ArrowUp />
          {a.table.sortAsc}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onSort(true)}>
          <ArrowDown />
          {a.table.sortDesc}
        </DropdownMenuItem>
        {sorted && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onSort(null)}>
              <X />
              {a.table.clearSort}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------------------------- small in-page tables */

/** Sort state + sorted rows for a plain (non-paginated) table that uses `SortHead`. */
export function useLocalSort<T>(
  rows: readonly T[],
  sorters: Record<string, (row: T) => Comparable>,
  initial: SortState = null,
) {
  const [sort, setSort] = useState<SortState>(initial);
  const sorted = sortRows(rows, sort, sorters);
  return { sort, setSort, rows: sorted };
}

/** A `TableHead` with the shared sort menu, for plain tables driven by `useLocalSort`. */
export function SortHead({
  id,
  sort,
  onSort,
  className,
  children,
}: {
  id: string;
  sort: SortState;
  onSort: (sort: SortState) => void;
  className?: string;
  children: ReactNode;
}) {
  const sorted = sort?.id === id ? (sort.desc ? "desc" : "asc") : false;
  return (
    <TableHead
      scope="col"
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
      className={cn("px-4 text-xs font-semibold text-muted-foreground", className)}
    >
      <SortMenu title={children} sorted={sorted} onSort={(desc) => onSort(desc === null ? null : { id, desc })} />
    </TableHead>
  );
}

/* ------------------------------------------------------------- footer */

function ColumnsMenu<T extends RowData>({
  columns,
  labelOf,
}: {
  columns: TanColumn<Features, T>[];
  labelOf: (id: string) => string;
}) {
  const { a } = useAdminI18n();
  if (columns.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
        <Columns3 data-icon="inline-start" />
        <span className="hidden sm:inline">{a.table.columns}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{a.table.columns}</DropdownMenuLabel>
          {columns.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={column.getIsVisible()}
              onCheckedChange={(value) => column.toggleVisibility(Boolean(value))}
            >
              {labelOf(column.id)}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DataTablePagination<T>({
  server,
  canPrevious,
  canNext,
  onPage,
  onPageSize,
  selectedCount,
  columnsMenu,
}: {
  server: ServerTable<T>;
  canPrevious: boolean;
  canNext: boolean;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  selectedCount: number;
  columnsMenu?: ReactNode;
}) {
  const { a } = useAdminI18n();
  const { query, total, pageCount } = server;
  const from = total === 0 ? 0 : query.page * query.pageSize + 1;
  const to = Math.min(total, (query.page + 1) * query.pageSize);
  const sizes = PAGE_SIZES.map((n) => ({ value: n, label: String(n) }));

  return (
    <div className="flex flex-col-reverse gap-3 border-t px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3 text-muted-foreground">
        {columnsMenu}
        <span className="tabular-nums" aria-live="polite">
          {server.initialLoading
            ? a.table.loading
            : fill(a.table.showing, { from: formatNumber(from), to: formatNumber(to), total: formatNumber(total) })}
          {selectedCount > 0 && ` · ${selectedCount} ${a.common.selected}`}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{a.table.rowsPerPage}</span>
          <Select items={sizes} value={query.pageSize} onValueChange={(v) => v && onPageSize(Number(v))}>
            <SelectTrigger size="sm" className="w-18" aria-label={a.table.rowsPerPage}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top">
              {sizes.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span className="font-medium tabular-nums">
          {fill(a.table.pageOf, { page: formatNumber(query.page + 1), pages: formatNumber(pageCount) })}
        </span>
        <div className="flex items-center gap-1">
          <PageButton label={a.table.firstPage} disabled={!canPrevious} onClick={() => onPage(0)} className="hidden sm:inline-flex">
            <ChevronsLeft />
          </PageButton>
          <PageButton label={a.table.previousPage} disabled={!canPrevious} onClick={() => onPage(query.page - 1)}>
            <ChevronLeft />
          </PageButton>
          <PageButton label={a.table.nextPage} disabled={!canNext} onClick={() => onPage(query.page + 1)}>
            <ChevronRight />
          </PageButton>
          <PageButton label={a.table.lastPage} disabled={!canNext} onClick={() => onPage(pageCount - 1)} className="hidden sm:inline-flex">
            <ChevronsRight />
          </PageButton>
        </div>
      </div>
    </div>
  );
}

function PageButton({
  label,
  disabled,
  onClick,
  className,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("rtl:[&_svg]:rotate-180", className)}
    >
      {children}
    </Button>
  );
}
