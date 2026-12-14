import type { OrderStatus, ReturnKind, ReturnStatus } from "@/lib/admin/types";
import type { Locale } from "@/lib/i18n/config";

/** Storefront wording for an order's status, shown to the shopper. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, Record<Locale, string>> = {
  pending: { ku: "چاوەڕوان", ar: "قيد الانتظار", en: "Pending" },
  confirmed: { ku: "پشتڕاستکراوە", ar: "مؤكد", en: "Confirmed" },
  shipped: { ku: "نێردراوە", ar: "تم الشحن", en: "Shipped" },
  delivered: { ku: "گەیشتووە", ar: "تم التسليم", en: "Delivered" },
  cancelled: { ku: "هەڵوەشێنراوە", ar: "ملغي", en: "Cancelled" },
};

export const ORDER_STATUS_CLASS: Record<OrderStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  confirmed: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  shipped: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  delivered: "bg-green-500/15 text-green-700 dark:text-green-400",
  cancelled: "bg-red-500/15 text-red-700 dark:text-red-400",
};

/** The steps an order moves through, in order. A cancelled order leaves this path. */
export const ORDER_STEPS: Exclude<OrderStatus, "cancelled">[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
];

export const RETURN_KIND_LABEL: Record<ReturnKind, Record<Locale, string>> = {
  return: { ku: "گەڕاندنەوە", ar: "إرجاع", en: "Return" },
  exchange: { ku: "گۆڕینەوە", ar: "استبدال", en: "Exchange" },
};

export const RETURN_STATUS_LABEL: Record<ReturnStatus, Record<Locale, string>> = {
  requested: { ku: "داواکراوە", ar: "مطلوب", en: "Requested" },
  approved: { ku: "پەسەندکراوە", ar: "موافق عليه", en: "Approved" },
  completed: { ku: "تەواوبووە", ar: "مكتمل", en: "Completed" },
  rejected: { ku: "ڕەتکراوەتەوە", ar: "مرفوض", en: "Rejected" },
};

export function orderDateLocale(locale: Locale) {
  return locale === "ku" ? "ckb-IQ" : locale === "ar" ? "ar-IQ" : "en-GB";
}
