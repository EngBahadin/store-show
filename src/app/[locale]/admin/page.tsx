"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageHeader, StatCard } from "@/components/admin/ui";
import { DiscountCampaignModal } from "@/components/seller/discount-campaign";
import { SellerDashboard } from "@/components/seller/seller-dashboard";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useReturns, useSession } from "@/lib/admin/stores";
import type { OrderStatus, ReturnStatus } from "@/lib/admin/types";
import { site } from "@/lib/site";

export default function AdminOverviewPage() {
  const { a, href, locale } = useAdminI18n();
  const router = useRouter();
  const { can } = useSession();
  const [discountOpen, setDiscountOpen] = useState(false);

  const { items: orders } = useOrders();
  const { items: returns } = useReturns();
  const { items: customers } = useCustomers();

  const orderCount = (status: OrderStatus) => orders.filter((o) => o.status === status).length;
  const returnCount = (status: ReturnStatus) => returns.filter((r) => r.status === status).length;

  // Each card opens its list already on the tab it counts.
  const orderLink = (status: OrderStatus) => `${href("/admin/orders/")}?status=${status}`;
  const returnLink = (status: ReturnStatus) => `${href("/admin/returns/")}?status=${status}`;

  return (
    <>
      <PageHeader
        title={a.nav.overview}
        subtitle={`${site.name} · ${site.address[locale]}`}
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard
          href={can("orders") ? orderLink("pending") : undefined}
          label={`${a.nav.orders} · ${a.orders.statuses.pending}`}
          value={orderCount("pending")}
        />
        <StatCard
          href={can("orders") ? orderLink("confirmed") : undefined}
          label={`${a.nav.orders} · ${a.orders.statuses.confirmed}`}
          value={orderCount("confirmed")}
        />
        <StatCard
          href={can("returns") ? returnLink("requested") : undefined}
          label={`${a.nav.returns} · ${a.returns.statuses.requested}`}
          value={returnCount("requested")}
        />
        <StatCard
          href={can("returns") ? returnLink("approved") : undefined}
          label={`${a.nav.returns} · ${a.returns.statuses.approved}`}
          value={returnCount("approved")}
        />
        <StatCard
          href={can("customers") ? href("/admin/customers/") : undefined}
          label={a.nav.customers}
          value={customers.length}
        />
      </div>

      <SellerDashboard
        onOpenAddProduct={() => router.push(href("/admin/products/new/"))}
        onOpenDiscountModal={() => setDiscountOpen(true)}
        onNavigateToInventory={(tab) =>
          router.push(`${href("/admin/products/")}${tab ? `?availability=${tab}` : ""}`)
        }
      />

      <DiscountCampaignModal open={discountOpen} onOpenChange={setDiscountOpen} />
    </>
  );
}
