import { useI18n } from "@/lib/i18n/provider";

export function FreeDeliveryProgress({ subtotal, threshold }: { subtotal: number; threshold: number }) {
  const { t, price } = useI18n();
  const progress = Math.min(100, Math.round((subtotal / threshold) * 100));

  return (
    <div className="space-y-2">
      <div className="flex justify-between gap-3 text-sm">
        <span>{subtotal >= threshold
          ? t("cart.freeDeliveryEarned")
          : t("cart.freeDeliveryLeft", { amount: price(threshold - subtotal) })}</span>
        <span className="font-bold tabular-nums">{progress}%</span>
      </div>
      <div className="h-1 w-full bg-secondary" aria-hidden="true">
        <div className="h-full bg-foreground transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
