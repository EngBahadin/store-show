"use client";

import { toast } from "sonner";

import type { AdminDict } from "@/lib/admin/i18n";
import { logActivity } from "@/lib/admin/stores";
import { newId } from "@/lib/admin/types";
import { useDiscounts, type Discount } from "@/lib/store/discounts";

/* Discount actions shared by the list and the detail page. Each one saves, logs and tells the user. */

/** Pauses a running or scheduled discount, or resumes a paused one. */
export function toggleDiscount(discount: Discount, a: AdminDict) {
  const enabled = !discount.enabled;
  useDiscounts.update(discount.id, { enabled, updatedAt: new Date().toISOString() });
  logActivity({
    module: "discounts",
    action: "status",
    target: discount.name,
    targetId: discount.id,
    from: discount.enabled ? "active" : "paused",
    to: enabled ? "active" : "paused",
  });
  toast.success(enabled ? a.discounts.resumedToast : a.discounts.pausedToast);
}

/**
 * Copies a discount under a new name. The copy starts paused, so prices only
 * change once it has been checked and switched on.
 */
export function duplicateDiscount(discount: Discount, a: AdminDict): Discount {
  const stamp = new Date().toISOString();
  const copy: Discount = {
    ...discount,
    id: newId("dsc"),
    name: `${discount.name} ${a.discounts.copySuffix}`,
    enabled: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  useDiscounts.create(copy);
  logActivity({ module: "discounts", action: "create", target: copy.name, targetId: copy.id });
  toast.success(a.discounts.duplicated);
  return copy;
}
