"use client";

import { Flame, Info } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { productImage } from "@/data/products";
import { formatPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { useSeller, type DiscountCampaign } from "@/lib/store/seller-store";

type CampaignScope = DiscountCampaign["scope"];

interface DiscountCampaignModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DiscountCampaignModal({
  open,
  onOpenChange,
}: DiscountCampaignModalProps) {
  const { locale } = useI18n();
  const { campaign, updateCampaign, products } = useSeller();
  const id = useId();

  const [percentage, setPercentage] = useState(campaign.percentage || 20);
  const [scope, setScope] = useState<CampaignScope>(campaign.scope || "all");
  const [durationDays, setDurationDays] = useState(campaign.durationDays || 3);
  const [isActive, setIsActive] = useState(campaign.active);

  const handleApply = () => {
    updateCampaign({
      active: true,
      percentage,
      scope,
      durationDays,
      startDate: new Date().toISOString(),
    });
    setIsActive(true);
    toast.success(
      locale === "ku"
        ? `داشکاندنی ${percentage}% بە سەرکەوتوویی چالاک کرا`
        : `Store-wide ${percentage}% discount campaign activated!`,
    );
    onOpenChange(false);
  };

  const handlePause = () => {
    updateCampaign({
      ...campaign,
      active: false,
    });
    setIsActive(false);
    toast.info(
      locale === "ku" ? "داشکاندن وەستێنرا" : "Discount paused",
    );
  };

  const previewProducts = products.slice(0, 3);
  const t = (ku: string, en: string, ar = en) => (locale === "ku" ? ku : locale === "ar" ? ar : en);
  const pressed =
    "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground";

  const scopes: { id: CampaignScope; label: string }[] = [
    { id: "all", label: t("هەموو کاڵاکان", "All products", "كل المنتجات") },
    { id: "category", label: t("بەشێکی دیاریکراو", "Specific category", "فئة محددة") },
    { id: "selected", label: t("کاڵاکانی هەڵبژێردراو", "Selected pairs only", "منتجات مختارة فقط") },
  ];

  const durations = [
    { days: 1, label: t("24 کاتژمێر", "24 hours", "24 ساعة") },
    { days: 3, label: t("3 ڕۆژ", "3 days", "3 أيام") },
    { days: 7, label: t("هەفتەیەک", "1 week", "أسبوع") },
    { days: 30, label: t("بێ کۆتایی", "Until stopped", "حتى الإيقاف") },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full max-w-[calc(100%-1.5rem)] sm:max-w-md p-0 gap-0 overflow-hidden max-h-[90vh] flex flex-col">
        <DialogHeader className="p-4 pe-12 border-b">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Flame className="size-4 text-destructive" />
            {t("داشکاندنی گشتی", "Store-wide discount", "تخفيض عام على المتجر")}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t(
              "داشکاندنێک بۆ سەرجەم فرۆشگا دابنێ.",
              "Put a discount on the whole store for a limited time.",
              "طبّق تخفيضاً على المتجر لفترة محددة.",
            )}
          </DialogDescription>
        </DialogHeader>

        <FieldGroup className="flex-1 gap-5 overflow-y-auto p-5">
          {/* Active campaign banner (Screen 14b) */}
          {isActive ? (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/5">
              <Flame className="animate-pulse" />
              <AlertTitle className="text-xs font-bold">
                {t(`داشکاندنی چالاک · ${percentage}%`, `Active campaign · ${percentage}%`, `تخفيض فعّال · ${percentage}%`)}
              </AlertTitle>
              <AlertDescription className="text-[11px]">
                {t(
                  `${products.length} کاڵا · 2 ڕۆژ و 4 کاتژمێر ماوە`,
                  `${products.length} pairs on sale · 2 days remaining`,
                  `${products.length} منتج · متبقي يومان`,
                )}
              </AlertDescription>
              <AlertAction>
                <Button size="xs" variant="outline" onClick={handlePause}>
                  {t("وەستاندن", "Pause", "إيقاف")}
                </Button>
              </AlertAction>
            </Alert>
          ) : (
            <Alert>
              <Info />
              <AlertDescription className="text-xs">
                {t(
                  "هیچ داشکاندنێکی گشتی ئێستا چالاک نییە.",
                  "No active discount campaign at the moment.",
                  "لا يوجد تخفيض فعّال حالياً.",
                )}
              </AlertDescription>
            </Alert>
          )}

          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              {t("ڕێژەی داشکاندن", "Discount percentage", "نسبة التخفيض")}
            </FieldLegend>
            <ToggleGroup
              variant="outline"
              value={[String(percentage)]}
              onValueChange={(next) => next.length > 0 && setPercentage(Number(next[next.length - 1]))}
              className="flex-wrap"
            >
              {[10, 15, 20, 25, 30, 50].map((pct) => (
                <ToggleGroupItem key={pct} value={String(pct)} className={`h-10 w-14 font-bold tabular-nums ${pressed}`}>
                  {pct}%
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </FieldSet>

          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              {t("جێبەجێکردن بۆ", "Apply to", "تطبيق على")}
            </FieldLegend>
            <RadioGroup value={scope} onValueChange={(v) => setScope(v as CampaignScope)} className="gap-2">
              {scopes.map((opt) => (
                <FieldLabel key={opt.id} htmlFor={`${id}-${opt.id}`}>
                  <Field orientation="horizontal">
                    <span className="flex-1 text-xs font-medium">{opt.label}</span>
                    <RadioGroupItem id={`${id}-${opt.id}`} value={opt.id} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
          </FieldSet>

          <FieldSet className="gap-2">
            <FieldLegend variant="label" className="mb-0">
              {t("ماوەی داشکاندن", "Duration", "المدة")}
            </FieldLegend>
            <ToggleGroup
              variant="outline"
              size="sm"
              value={[String(durationDays)]}
              onValueChange={(next) => next.length > 0 && setDurationDays(Number(next[next.length - 1]))}
              className="flex-wrap"
            >
              {durations.map((dur) => (
                <ToggleGroupItem key={dur.days} value={String(dur.days)} className={pressed}>
                  {dur.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200">
              <Info />
              <AlertDescription className="text-[11px] text-current">
                {t(
                  "دوای کۆتایی ماوە، نرخەکان خۆکارانە دەگەڕێنەوە بۆ نرخی پێشوو.",
                  "Original prices will be restored automatically when the campaign ends.",
                  "ستعود الأسعار الأصلية تلقائياً عند انتهاء التخفيض.",
                )}
              </AlertDescription>
            </Alert>
          </FieldSet>

          {/* Live preview (Screen 14b) */}
          <div className="space-y-2">
            <div className="text-sm font-medium">{t("پێشبینین", "Live price preview", "معاينة الأسعار")}</div>
            <div className="flex gap-2.5 overflow-x-auto scrollbar-none pb-1">
              {previewProducts.map((p) => {
                const discounted = Math.round(p.price * (1 - percentage / 100));
                return (
                  <div key={p.slug} className="w-28 flex-none space-y-1">
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg border bg-muted">
                      <Image src={productImage(p)} alt={p.name} fill sizes="112px" className="object-contain p-1.5" />
                      <Badge className="absolute top-1.5 end-1.5 h-4 bg-destructive px-1.5 text-[10px] text-white">
                        {percentage}%
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-bold tabular-nums">
                      <span>{formatPrice(discounted, "").trim()}</span>
                      <span className="text-[10px] font-normal text-muted-foreground line-through">
                        {formatPrice(p.price, "").trim()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </FieldGroup>

        <DialogFooter className="mx-0 mb-0 rounded-none">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("پاشگەزبوونەوە", "Cancel", "إلغاء")}
          </Button>
          <Button onClick={handleApply}>{t("جێبەجێکردنی داشکاندن", "Apply campaign", "تفعيل التخفيض")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
