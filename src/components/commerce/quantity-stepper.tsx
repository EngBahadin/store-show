
import { Minus, Plus } from "lucide-react";

import { useI18n } from "@/lib/i18n/provider";

const CONTROL = "flex size-9 items-center justify-center text-foreground transition-colors enabled:cursor-pointer enabled:hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40";

export function QuantityStepper({ quantity, max, onChange }: {
  quantity: number;
  max: number;
  onChange: (quantity: number) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="inline-flex shrink-0 items-center border border-border">
      <button type="button" onClick={() => onChange(quantity - 1)} aria-label={t("cart.decrease")} className={CONTROL}>
        <Minus className="size-3.5" />
      </button>
      <span dir="ltr" className="w-8 text-center text-xs font-bold tabular-nums">{quantity}</span>
      <button type="button" onClick={() => onChange(Math.min(max, quantity + 1))} disabled={quantity >= max} aria-label={t("cart.increase")} className={CONTROL}>
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}
