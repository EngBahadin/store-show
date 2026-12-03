"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageHeader, StatCard } from "@/components/admin/ui";
import { DiscountCampaignModal } from "@/components/seller/discount-campaign";
import { ProductEditor } from "@/components/seller/product-editor";
import { SellerDashboard } from "@/components/seller/seller-dashboard";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useCustomers, useOrders, useReturns } from "@/lib/admin/stores";
import { site } from "@/lib/site";

export default function AdminOverviewPage() {
  const { a, href, locale } = useAdminI18n();
  const router = useRouter();
  const [editorOpen, setEditorOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);

  const { items: orders } = useOrders();
  const { items: returns } = useReturns();
  const { items: customers } = useCustomers();

  const pending = orders.filter((o) => o.status === "pending" || o.status === "confirmed").length;
  const openReturns = returns.filter((r) => r.status === "requested" || r.status === "approved").length;

  return (
    <>
      <PageHeader
        title={a.nav.overview}
        subtitle={`${site.name} · ${site.address[locale]}`}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          href={href("/admin/orders/")}
          label={`${a.nav.orders} · ${a.orders.statuses.pending} / ${a.orders.statuses.confirmed}`}
          value={pending}
        />
        <StatCard
          href={href("/admin/returns/")}
          label={`${a.nav.returns} · ${a.returns.statuses.requested} / ${a.returns.statuses.approved}`}
          value={openReturns}
        />
        <StatCard href={href("/admin/customers/")} label={a.nav.customers} value={customers.length} />
      </div>

      <SellerDashboard
        onOpenAddProduct={() => setEditorOpen(true)}
        onOpenDiscountModal={() => setDiscountOpen(true)}
        onNavigateToInventory={() => router.push(href("/admin/products/"))}
      />

      <ProductEditor open={editorOpen} onOpenChange={setEditorOpen} productToEdit={null} />
      <DiscountCampaignModal open={discountOpen} onOpenChange={setDiscountOpen} />
    </>
  );
}
