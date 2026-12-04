"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog, PageHeader, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { StoreSettings } from "@/components/seller/store-settings";
import { useAdminI18n } from "@/lib/admin/i18n";
import {
  resetStock,
  useCustomers,
  useOrders,
  useReturns,
  useRoles,
  useSales,
  useSession,
  useStaff,
} from "@/lib/admin/stores";
import { resetCategories } from "@/lib/store/categories";

export default function SettingsPage() {
  const { a } = useAdminI18n();
  const { role } = useSession();
  const [confirm, setConfirm] = useState(false);

  const resets = [
    useSales().reset,
    useOrders().reset,
    useCustomers().reset,
    useReturns().reset,
    useStaff().reset,
    useRoles().reset,
  ];

  return (
    <>
      <PageHeader title={a.nav.settings} subtitle={a.settings.subtitle} />

      <StoreSettings />

      {/* Only the owner can wipe the panel back to its demo data. */}
      {role?.locked && (
        <Panel title={a.common.resetDemo} className="max-w-2xl">
          <div className="p-4 flex items-center justify-between gap-4">
            <p className="text-xs text-muted-foreground">
              {a.nav.sale}, {a.nav.orders}, {a.nav.customers}, {a.nav.returns}, {a.nav.staff}, {a.nav.permissions}, {a.nav.stock}
            </p>
            <Button variant="destructive" onClick={() => setConfirm(true)}>
              <RotateCcw data-icon="inline-start" />
              {a.common.resetDemo}
            </Button>
          </div>
        </Panel>
      )}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={a.common.resetDemo}
        confirmLabel={a.common.resetDemo}
        onConfirm={() => {
          resets.forEach((reset) => reset());
          resetStock();
          resetCategories();
          toast.success(a.common.resetDone);
        }}
      />
    </>
  );
}
