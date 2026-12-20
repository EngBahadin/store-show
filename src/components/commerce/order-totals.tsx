
import { useI18n } from "@/lib/i18n/provider";

export function OrderTotals({ subtotal, deliveryFee, total }: {
  subtotal: number;
  deliveryFee: number;
  total: number;
}) {
  const { t, price } = useI18n();
  return (
    <dl className="space-y-3 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-muted-foreground">{t("cart.subtotal")}</dt>
        <dd className="font-bold tabular-nums">{price(subtotal)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-muted-foreground">{t("cart.delivery")}</dt>
        <dd className="font-bold tabular-nums">{deliveryFee === 0 ? t("cart.deliveryFree") : price(deliveryFee)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-3 border-t border-border pt-4 text-lg font-black">
        <dt>{t("cart.total")}</dt>
        <dd className="text-end tabular-nums">{price(total)}</dd>
      </div>
    </dl>
  );
}
