"use client";

import { ArrowLeft, MapPin, Pencil, Phone, StickyNote } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CustomerForm } from "@/components/admin/customer-form";
import { SortHead, useLocalSort } from "@/components/admin/data-table";
import { NotFoundCard } from "@/components/admin/not-found-card";
import { SaleReceiptSheet } from "@/components/admin/sale-history";
import {
  ConfirmDialog,
  EmptyRows,
  FilterTabs,
  LoadingRows,
  NoAccess,
  PageHeader,
  Panel,
  StatCard,
  StatusBadge,
} from "@/components/admin/ui";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import { logActivity, useCustomers, useOrders, useSales, useSession } from "@/lib/admin/stores";
import { orderStatusTone, saleStatusTone } from "@/lib/admin/tones";
import {
  formatSalePayment,
  orderPairs,
  orderTotal,
  salePairs,
  saleTotal,
  type Sale,
} from "@/lib/admin/types";
import { formatNumber } from "@/lib/format";

type Tab = "sales" | "orders";

export default function ViewCustomerPage() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const { a, locale, href, price } = useAdminI18n();
  const { can } = useSession();
  const customers = useCustomers();
  const { items: allOrders, hydrated: ordersHydrated } = useOrders();
  const { items: allSales, hydrated: salesHydrated } = useSales();

  const [tab, setTab] = useState<Tab>("sales");
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);

  // Newest first.
  const sales = useMemo(
    () => allSales.filter((s) => s.customerId === id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    [allSales, id],
  );
  const orders = useMemo(
    () => allOrders.filter((o) => o.customerId === id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
    [allOrders, id],
  );
  const saleTable = useLocalSort(
    sales,
    {
      number: (s) => s.number,
      date: (s) => s.createdAt,
      items: (s) => salePairs(s),
      payment: (s) => formatSalePayment(s, a.sale.payments),
      cashier: (s) => s.staffName,
      total: (s) => saleTotal(s),
      status: (s) => a.sale.statuses[s.status],
    },
    { id: "date", desc: true },
  );
  const orderTable = useLocalSort(
    orders,
    {
      number: (o) => o.number,
      date: (o) => o.createdAt,
      items: (o) => orderPairs(o),
      channel: (o) => a.orders.channels[o.channel],
      total: (o) => orderTotal(o),
      status: (o) => a.orders.statuses[o.status],
    },
    { id: "date", desc: true },
  );

  if (!can("customers")) return <NoAccess />;
  if (!customers.hydrated || !ordersHydrated || !salesHydrated) return <LoadingRows />;

  const customer = customers.items.find((c) => c.id === id);
  if (!customer) {
    return (
      <NotFoundCard
        title={a.customers.notFound}
        description={a.customers.notFoundHint}
        backHref={href("/admin/customers/")}
        backLabel={a.customers.backToCustomers}
      />
    );
  }

  // Same rule as the list: cancelled orders and voided sales didn't bring money in.
  const countedSales = sales.filter((s) => s.status === "completed");
  const countedOrders = orders.filter((o) => o.status !== "cancelled");
  const spent =
    countedSales.reduce((sum, s) => sum + saleTotal(s), 0) + countedOrders.reduce((sum, o) => sum + orderTotal(o), 0);
  const last = [...countedSales.map((s) => s.createdAt), ...countedOrders.map((o) => o.createdAt)].sort().at(-1);

  const canEdit = can("customers", "edit");
  const canDelete = can("customers", "delete");
  const saleSort = { sort: saleTable.sort, onSort: saleTable.setSort };
  const orderSort = { sort: orderTable.sort, onSort: orderTable.setSort };
  const orderHref = (orderId: string) => `${href("/admin/orders/view/")}?id=${encodeURIComponent(orderId)}`;

  return (
    <>
      <Link
        href={href("/admin/customers/")}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5 rtl:-scale-x-100" />
        {a.customers.backToCustomers}
      </Link>

      <PageHeader
        title={customer.name}
        subtitle={`${a.customers.since} ${formatDate(customer.createdAt, locale)}`}
        actions={
          canEdit && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil data-icon="inline-start" />
              {a.common.edit}
            </Button>
          )
        }
      />

      {/* Contact card */}
      <Card size="sm">
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Avatar size="lg">
              <AvatarFallback className="font-bold">{customer.name.slice(0, 1)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-bold">
                {customer.name}
                {customer.vip && <StatusBadge tone="info">{a.customers.vip}</StatusBadge>}
              </div>
              <a
                href={`tel:${customer.phone}`}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                dir="ltr"
              >
                <Phone className="size-3" />
                {customer.phone}
              </a>
            </div>
          </div>
          <div className="grid flex-1 gap-2 text-xs sm:border-s sm:ps-4">
            <div className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <span>{[customer.city, customer.address].filter(Boolean).join(" · ") || "—"}</span>
            </div>
            {customer.note && (
              <div className="flex items-start gap-1.5 text-muted-foreground">
                <StickyNote className="mt-0.5 size-3.5 shrink-0" />
                <span className="whitespace-pre-line">{customer.note}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={a.customers.purchases} value={formatNumber(countedSales.length + countedOrders.length)} />
        <StatCard label={a.customers.spent} value={price(spent)} />
        <StatCard label={a.customers.tabSales} value={formatNumber(countedSales.length)} />
        <StatCard label={a.customers.lastOrder} value={last ? formatDate(last, locale) : "—"} />
      </div>

      <Panel>
        <FilterTabs
          value={tab}
          onChange={setTab}
          label={a.customers.history}
          options={[
            { id: "sales", label: a.customers.tabSales, count: sales.length },
            { id: "orders", label: a.customers.tabOrders, count: orders.length },
          ]}
        />

        {tab === "sales" ? (
          sales.length === 0 ? (
            <EmptyRows title={a.customers.noSales} description="" />
          ) : (
            <Table className="text-xs [&_td]:px-4 [&_td]:py-3">
              <TableHeader className="bg-card">
                <TableRow className="hover:bg-transparent">
                  <SortHead id="number" {...saleSort}>{a.sale.saleNumber}</SortHead>
                  <SortHead id="date" {...saleSort}>{a.common.date}</SortHead>
                  <SortHead id="items" {...saleSort} className="hidden sm:table-cell">{a.sale.items}</SortHead>
                  <SortHead id="payment" {...saleSort} className="hidden md:table-cell">{a.sale.paymentMethod}</SortHead>
                  <SortHead id="cashier" {...saleSort} className="hidden lg:table-cell">{a.sale.cashier}</SortHead>
                  <SortHead id="total" {...saleSort}>{a.common.total}</SortHead>
                  <SortHead id="status" {...saleSort}>{a.common.status}</SortHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saleTable.rows.map((s) => (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => setReceipt(s)}>
                    <TableCell className="font-mono font-bold" dir="ltr">
                      #S-{s.number}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDate(s.createdAt, locale)}
                    </TableCell>
                    <TableCell className="hidden tabular-nums sm:table-cell">{formatNumber(salePairs(s))}</TableCell>
                    <TableCell className="hidden md:table-cell">{formatSalePayment(s, a.sale.payments)}</TableCell>
                    <TableCell className="hidden lg:table-cell">{s.staffName}</TableCell>
                    <TableCell className="whitespace-nowrap font-semibold tabular-nums">{price(saleTotal(s))}</TableCell>
                    <TableCell>
                      <StatusBadge tone={saleStatusTone[s.status]}>{a.sale.statuses[s.status]}</StatusBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        ) : orders.length === 0 ? (
          <EmptyRows title={a.customers.noOrders} description="" />
        ) : (
          <Table className="text-xs [&_td]:px-4 [&_td]:py-3">
            <TableHeader className="bg-card">
              <TableRow className="hover:bg-transparent">
                <SortHead id="number" {...orderSort}>{a.orders.order}</SortHead>
                <SortHead id="date" {...orderSort}>{a.common.date}</SortHead>
                <SortHead id="items" {...orderSort} className="hidden sm:table-cell">{a.orders.items}</SortHead>
                <SortHead id="channel" {...orderSort} className="hidden md:table-cell">{a.orders.channel}</SortHead>
                <SortHead id="total" {...orderSort}>{a.common.total}</SortHead>
                <SortHead id="status" {...orderSort}>{a.common.status}</SortHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orderTable.rows.map((o) => (
                <TableRow key={o.id} className="cursor-pointer" onClick={() => router.push(orderHref(o.id))}>
                  <TableCell>
                    <Link
                      href={orderHref(o.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono font-bold hover:underline"
                      dir="ltr"
                    >
                      #{o.number}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(o.createdAt, locale)}
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{formatNumber(orderPairs(o))}</TableCell>
                  <TableCell className="hidden md:table-cell">{a.orders.channels[o.channel]}</TableCell>
                  <TableCell className="whitespace-nowrap font-semibold tabular-nums">{price(orderTotal(o))}</TableCell>
                  <TableCell>
                    <StatusBadge tone={orderStatusTone[o.status]}>{a.orders.statuses[o.status]}</StatusBadge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <SaleReceiptSheet sale={receipt} open={receipt !== null} onOpenChange={(open) => !open && setReceipt(null)} />

      {editing && (
        <CustomerForm
          customer={customer}
          onClose={() => setEditing(false)}
          onDelete={
            canDelete
              ? () => {
                  setEditing(false);
                  setConfirmDelete(true);
                }
              : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        body={sales.length + orders.length > 0 ? a.customers.hasOrders : undefined}
        onConfirm={() => {
          customers.removeMany([customer.id]);
          logActivity({ module: "customers", action: "delete", target: customer.name, targetId: customer.id });
          toast.success(a.common.deleted);
          router.push(href("/admin/customers/"));
        }}
      />
    </>
  );
}
