"use client";

import { History, ShoppingCart } from "lucide-react";
import { useState } from "react";

import { SaleHistory } from "@/components/admin/sale-history";
import { SalePos } from "@/components/admin/sale-pos";
import { LoadingRows, NoAccess, PageHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminI18n } from "@/lib/admin/i18n";
import { useSales, useSession, useStock } from "@/lib/admin/stores";

export default function SalePage() {
  const { a } = useAdminI18n();
  const { can } = useSession();
  const sales = useSales();
  const stock = useStock();

  const canCreate = can("sale", "create");
  const [tab, setTab] = useState<string>(canCreate ? "pos" : "history");

  if (!can("sale")) return <NoAccess />;
  if (!sales.hydrated || !stock.hydrated) return <LoadingRows />;

  const activeTab = !canCreate && tab === "pos" ? "history" : tab;

  return (
    <>
      <PageHeader title={a.nav.sale} subtitle={a.sale.subtitle} />

      <Tabs value={activeTab} onValueChange={(v) => typeof v === "string" && setTab(v)} className="gap-5">
        <TabsList className="h-10 p-1">
          {canCreate && (
            <TabsTrigger value="pos" className="px-4 gap-2">
              <ShoppingCart className="size-4" />
              <span>{a.sale.tabPos}</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="history" className="px-4 gap-2">
            <History className="size-4" />
            <span>{a.sale.tabHistory}</span>
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] tabular-nums">
              {sales.items.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {canCreate && (
          <TabsContent value="pos">
            <SalePos />
          </TabsContent>
        )}

        <TabsContent value="history">
          <SaleHistory />
        </TabsContent>
      </Tabs>
    </>
  );
}
