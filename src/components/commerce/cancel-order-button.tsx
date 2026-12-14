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
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const tr = (ku: string, ar: string, en: string) =>
    locale === "ku" ? ku : locale === "ar" ? ar : en;

  if (!canCancelOrder(order)) return null;

  const confirm = () => {
    setOpen(false);
    if (cancelOrder(order.id, email)) {
      toast.success(
        tr(
          `داواکاری #${order.number} هەڵوەشێنرایەوە`,
          `تم إلغاء الطلب #${order.number}`,
          `Order #${order.number} cancelled`,
        ),
      );
    } else {
      toast.error(
        tr(
          "ئەم داواکارییە ناتوانرێت هەڵبوەشێنرێتەوە، پێشتر پشتڕاستکراوەتەوە.",
          "لا يمكن إلغاء هذا الطلب، فقد تم تأكيده.",
          "This order can't be cancelled any more: it has already been confirmed.",
        ),
      );
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`h-9 px-4 rounded-lg border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-red-500/10 transition-colors cursor-pointer ${className}`}
      >
        <X className="w-3.5 h-3.5" />
        {tr("هەڵوەشاندنەوە", "إلغاء", "Cancel")}
      </button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <X />
            </AlertDialogMedia>
            <AlertDialogTitle>
              {tr(
                `هەڵوەشاندنەوەی داواکاری #${order.number}؟`,
                `إلغاء الطلب #${order.number}؟`,
                `Cancel order #${order.number}?`,
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr(
                "ئەم کارە ناگەڕێتەوە. ئەگەر دواتر بتەوێت، دەبێت داواکارییەکی نوێ بکەیت.",
                "لا يمكن التراجع عن ذلك. إذا أردتها لاحقاً، ستحتاج إلى طلب جديد.",
                "This can't be undone. If you still want these pairs later, you'll need to place a new order.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("نەخێر", "تراجع", "Keep order")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={confirm}
            >
              {tr("بەڵێ، هەڵیبوەشێنەوە", "نعم، ألغِ الطلب", "Yes, cancel")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
