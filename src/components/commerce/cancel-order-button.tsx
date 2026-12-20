"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SECONDARY, TEXT_LINK } from "@/components/commerce/storefront-styles";
import type { Order } from "@/lib/admin/types";
import { useI18n } from "@/lib/i18n/provider";
import { cancelOrder, canCancelOrder } from "@/lib/store/checkout";

/**
 * "Cancel order" for the shopper, behind a confirm dialog. Renders nothing
 * once the order can no longer be cancelled (the seller confirmed it).
 */
export function CancelOrderButton({
  order,
  email,
  className = "",
}: {
  order: Order;
  email: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  if (!canCancelOrder(order)) return null;

  const confirm = () => {
    setOpen(false);
    if (cancelOrder(order.id, email)) {
      toast.success(
        t("order.cancelled", { number: order.number }),
      );
    } else {
      toast.error(
        t("order.cancelError"),
      );
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${TEXT_LINK} min-h-9 cursor-pointer text-destructive ${className}`}
      >
        <X className="w-3.5 h-3.5" />
        {t("order.cancel")}
      </button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="rounded-none border border-border bg-background p-5 text-foreground shadow-xl">
          <AlertDialogHeader className="place-items-start text-start">
            <AlertDialogTitle className="text-start font-heading text-2xl font-black font-stretch-condensed">
              {t("order.cancelTitle", { number: order.number })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("order.cancelLead")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="m-0 rounded-none bg-background p-0 pt-4">
            <AlertDialogCancel className={`${SECONDARY} rounded-none`}>{t("order.keep")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="h-12 rounded-none bg-destructive px-4 font-bold text-white hover:bg-destructive/90"
              onClick={confirm}
            >
              {t("order.confirmCancel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
