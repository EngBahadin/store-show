"use client";

import { ArrowDown, ArrowUp, ChevronRight, Minus, Plus, Tag } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FRESHNESS_WINDOW_DAYS, productImage } from "@/data/products";
import { useI18n } from "@/lib/i18n/provider";
import { useSeller } from "@/lib/store/seller-store";
import { cn } from "@/lib/utils";

/** Product-list tabs the dashboard can open directly. */
export type InventoryTab = "stale" | "unpriced" | "sold-out";

interface SellerDashboardProps {
  onOpenAddProduct: () => void;
  onOpenDiscountModal: () => void;
  /** Opens the product list, on the tab that matches the clicked item. */
  onNavigateToInventory: (tab?: InventoryTab) => void;
}

type Period = "7d" | "30d" | "90d";

// Mock period stats matching design Screen 08
const periodStats: Record<Period, { visits: string; views: string; waClicks: string; shares: string }> = {
  "7d": { visits: "1,240", views: "3,810", waClicks: "146", shares: "28" },
  "30d": { visits: "5,420", views: "14,300", waClicks: "580", shares: "112" },
  "90d": { visits: "18,600", views: "46,200", waClicks: "1,940", shares: "340" },
};

function Trend({ value }: { value: number }) {
  const Icon = value > 0 ? ArrowUp : value < 0 ? ArrowDown : Minus;
  return (
    <Badge
      variant="outline"
      className={cn(
        "tabular-nums",
        value > 0 && "border-success/40 text-success",
        value < 0 && "border-destructive/40 text-destructive",
        value === 0 && "text-muted-foreground",
      )}
    >
      <Icon />
      {Math.abs(value)}%
    </Badge>
  );
}

export function SellerDashboard({
  onOpenAddProduct,
  onOpenDiscountModal,
  onNavigateToInventory,
}: SellerDashboardProps) {
  const { locale } = useI18n();
  const t = (ku: string, en: string, ar = en) => (locale === "ku" ? ku : locale === "ar" ? ar : en);
  const { products, healthScore, staleCount, unpricedCount, soldOutCount } = useSeller();
  const [period, setPeriod] = useState<Period>("7d");

  const totalProducts = products.length;
  const updatedCount = Math.max(0, totalProducts - staleCount);
  const stats = periodStats[period];
  const topProducts = products.slice(0, 5);

  const healthLabel =
    healthScore >= 90
      ? t("باش", "Good", "جيد")
      : healthScore >= 60
        ? t("مامناوەند", "Fair", "متوسط")
        : t("پێویستی بە سەرنجە", "Needs attention", "يحتاج إلى اهتمام");

  const actions: { count: number; label: string; tab: InventoryTab }[] = [
    {
      tab: "stale",
      count: staleCount,
      label: t(
        `کاڵا ${FRESHNESS_WINDOW_DAYS} ڕۆژە نوێ نەکراونەتەوە`,
        `products not updated for ${FRESHNESS_WINDOW_DAYS} days`,
        `منتجات لم يتم تحديثها منذ ${FRESHNESS_WINDOW_DAYS} يوماً`,
      ),
    },
    {
      tab: "unpriced",
      count: unpricedCount,
      label: t("کاڵا نرخیان نییە (داوای نرخ)", "products have no fixed price", "منتجات بلا سعر محدد"),
    },
    {
      tab: "sold-out",
      count: soldOutCount,
      label: t("کاڵا هەموو قەبارەکانیان فرۆشراوە", "products have all sizes sold out", "منتجات نفدت كل مقاساتها"),
    },
  ];

  const traffic = [
    { label: t("سەردانی فرۆشگا", "Store visits", "زيارات المتجر"), value: stats.visits, trend: 18 },
    { label: t("چاولێکردنی کاڵا", "Product views", "مشاهدات المنتجات"), value: stats.views, trend: 9 },
    { label: t("کرتە لە واتسئاپ", "WhatsApp clicks", "نقرات واتساب"), value: stats.waClicks, trend: -6 },
    { label: t("هاوبەشکردن", "Shares", "المشاركات"), value: stats.shares, trend: 0 },
  ];

  const today = [
    { value: 15, label: t("زیادکراو", "Added", "أُضيف") },
    { value: 3, label: t("فرۆشراو", "Sold", "بيع") },
    { value: 12, label: t("ماوە", "Remaining", "متبقي") },
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* Left column: health, needs action, traffic */}
      <div className="space-y-6 lg:col-span-7">
        <Card>
          <CardHeader>
            <CardDescription className="text-xs">
              {t("تەندروستی فرۆشگا", "Store health", "صحة المتجر")} — {healthLabel}
            </CardDescription>
            <CardTitle className="text-4xl font-extrabold tracking-tight tabular-nums">
              {healthScore}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Progress
              value={healthScore}
              aria-label={t("تەندروستی فرۆشگا", "Store health", "صحة المتجر")}
              className={cn(
                "*:data-[slot=progress-track]:h-2",
                healthScore < 60 && "**:data-[slot=progress-indicator]:bg-destructive",
                healthScore >= 60 && healthScore < 85 && "**:data-[slot=progress-indicator]:bg-muted-foreground",
              )}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t(
                `${updatedCount} لە ${totalProducts} کاڵا لە 14 ڕۆژی ڕابردوودا نوێکراونەتەوە`,
                `${updatedCount} of ${totalProducts} products updated in the last 14 days`,
                `${updatedCount} من أصل ${totalProducts} منتج تم تحديثها خلال آخر 14 يوماً`,
              )}
            </p>
          </CardContent>
        </Card>

        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-3">
            <CardTitle className="text-sm font-semibold">
              {t("پێویستی بە چارەسەرە", "Needs action", "يحتاج إلى إجراء")}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            {actions.map((item, i) => (
              <div key={i}>
                {i > 0 && <Separator />}
                <Button
                  variant="ghost"
                  onClick={() => onNavigateToInventory(item.tab)}
                  className="h-auto w-full justify-start gap-3.5 rounded-none px-4 py-3.5 text-start font-normal"
                >
                  <span className="w-6 text-center text-base font-extrabold tabular-nums">{item.count}</span>
                  <span className="flex-1 whitespace-normal text-xs text-foreground/80">{item.label}</span>
                  <ChevronRight className="text-muted-foreground rtl:rotate-180" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">
              {t("چاولێکردن و داواکاری", "Traffic & orders", "المشاهدات والطلبات")}
            </span>
            <ToggleGroup
              variant="outline"
              size="sm"
              value={[period]}
              onValueChange={(next) => next.length > 0 && setPeriod(next[next.length - 1] as Period)}
            >
              {(["7d", "30d", "90d"] as const).map((p) => (
                <ToggleGroupItem
                  key={p}
                  value={p}
                  className="aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground"
                >
                  {locale === "ku" ? `${parseInt(p)} ڕۆژ` : p}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {traffic.map((stat) => (
              <Card key={stat.label} size="sm">
                <CardHeader>
                  <CardDescription className="text-xs">{stat.label}</CardDescription>
                  <CardTitle className="text-xl font-extrabold tabular-nums">{stat.value}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Trend value={stat.trend} />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Right column: today, most viewed, actions */}
      <div className="space-y-6 lg:col-span-5">
        <Card size="sm" className="gap-2">
          <CardHeader>
            <CardDescription className="text-xs font-semibold">
              {t("چالاکییەکانی ئەمڕۆ", "Today's pulse", "نشاط اليوم")}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-stretch">
            {today.map((item, i) => (
              <div key={item.label} className="flex flex-1 items-stretch">
                {i > 0 && <Separator orientation="vertical" />}
                <div className="flex-1 py-1 text-center">
                  <div className="text-lg font-extrabold tabular-nums">{item.value}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{item.label}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-semibold">
              {t("زۆرترین سەیرکراو", "Most viewed pairs", "الأكثر مشاهدة")}
            </CardTitle>
            <CardAction>
              <Button variant="link" size="xs" onClick={() => onNavigateToInventory()} className="text-muted-foreground">
                {t("تەواوی ببینە", "View all", "عرض الكل")}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ol className="divide-y">
              {topProducts.map((p, idx) => (
                <li key={p.slug} className="flex items-center gap-3 py-2.5 text-xs">
                  <span className="w-4 text-center font-bold text-muted-foreground tabular-nums">{idx + 1}</span>
                  <div className="relative size-9 shrink-0 overflow-hidden rounded-md border bg-muted">
                    <Image src={productImage(p)} alt={p.name} fill sizes="36px" className="object-contain p-0.5" />
                  </div>
                  <span className="flex-1 truncate font-medium">{p.name}</span>
                  <span className="font-bold tabular-nums">{Math.round(p.popularity * 8.5)}</span>
                  <Trend value={Math.round(p.popularity / 5)} />
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Button size="lg" onClick={onOpenAddProduct} className="h-11 w-full">
            <Plus data-icon="inline-start" />
            {t("زیادکردنی پێڵاوی نوێ", "Add new product", "إضافة منتج جديد")}
          </Button>
          <Button size="lg" variant="destructive" onClick={onOpenDiscountModal} className="h-11 w-full">
            <Tag data-icon="inline-start" />
            {t("داشکاندنی سەرجەم فرۆشگا", "Store-wide discount", "تخفيض شامل")}
          </Button>
        </div>
      </div>
    </div>
  );
}
