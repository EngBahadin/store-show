"use client";

import { History, ShoppingBag, ShoppingCart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { SaleHistory } from "@/components/admin/sale-history";
import { SalePos } from "@/components/admin/sale-pos";
import { LoadingRows, NoAccess, PageHeader } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminI18n } from "@/lib/admin/i18n";
import { usePosCart } from "@/lib/admin/pos-cart";
import { useSales, useSession, useStock } from "@/lib/admin/stores";
import { salePairs } from "@/lib/admin/types";

export default function SalePage() {
  const router = useRouter();
  const { a, href } = useAdminI18n();
  const { can } = useSession();
  const sales = useSales();
  const stock = useStock();
  const cart = usePosCart();

  const canCreate = can("sale", "create");
  // ?tab=history: coming back from a sale's edit page.
  const tabParam = useSearchParams().get("tab");
  const [tab, setTab] = useState<string>(tabParam === "history" || !canCreate ? "history" : "pos");

  if (!can("sale")) return <NoAccess />;
  if (!sales.hydrated || !stock.hydrated || !cart.hydrated)
    return <LoadingRows />;

  const activeTab = !canCreate && tab === "pos" ? "history" : tab;
  const pairs = salePairs({ items: cart.lines });

  return (
    <>
      <PageHeader title={a.nav.sale} />
      <Tabs
        value={activeTab}
        onValueChange={(v) => typeof v === "string" && setTab(v)}
        className="gap-4"
      >
        {/* Tabs first; the POS search sits right under them. */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="sr-only">{a.nav.sale}</h1>
          <TabsList className="h-auto! gap-1.5 p-1.5">
            {canCreate && (
              <TabsTrigger value="pos" className="gap-2 px-4 py-2 text-xs sm:text-sm">
                <ShoppingCart className="size-4" />
                <span>{a.sale.tabPos}</span>
              </TabsTrigger>
            )}
            <TabsTrigger value="history" className="group/tab gap-2 px-4 py-2 text-xs sm:text-sm">
              <History className="size-4" />
              <span>{a.sale.tabHistory}</span>
              <Badge
                variant="secondary"
                className="h-5 px-1.5 text-[10px] tabular-nums group-data-active/tab:bg-primary-foreground/20 group-data-active/tab:text-primary-foreground"
              >
                {sales.items.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
          {canCreate && (
            // Disabled until something is in the cart.
            <Button
              size="lg"
              disabled={pairs === 0}
              onClick={() => router.push(href("/admin/sale/cart/"))}
              aria-label={`${a.sale.goToCart} (${pairs})`}
              className="h-10 px-4"
            >
              <ShoppingBag data-icon="inline-start" />
              {a.sale.goToCart}
              {pairs > 0 && (
                <Badge
                  variant="secondary"
                  className="ms-1 h-5 min-w-5 px-1.5 text-[11px] tabular-nums"
                >
                  {pairs}
                </Badge>
              )}
            </Button>
          )}
        </div>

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
