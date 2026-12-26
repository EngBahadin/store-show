"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HEADING, LABEL } from "@/components/commerce/storefront-styles";
import { formatSize } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

interface SizeGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SizeGuideDialog({ open, onOpenChange }: SizeGuideDialogProps) {
  const { t } = useI18n();

  const chart = [
    { eu: 36, cm: "22.5 cm" },
    { eu: 37, cm: "23.2 cm" },
    { eu: 38, cm: "24.0 cm" },
    { eu: 39, cm: "24.8 cm" },
    { eu: 40, cm: "25.5 cm" },
    { eu: 41, cm: "26.0 cm" },
    { eu: 42, cm: "26.8 cm" },
    { eu: 43, cm: "27.5 cm" },
    { eu: 44, cm: "28.2 cm" },
    { eu: 45, cm: "29.0 cm" },
    { eu: 46, cm: "29.8 cm" },
    { eu: 47, cm: "30.5 cm" },
    { eu: 48, cm: "31.2 cm" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="inset-x-0 top-auto bottom-0 mx-auto flex max-h-[85dvh] w-full max-w-md translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border border-border bg-background p-0 text-foreground shadow-2xl [&_[data-slot=dialog-close]]:rounded-none sm:mx-0 sm:inset-x-auto sm:start-1/2 sm:top-1/2 sm:bottom-auto sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rtl:translate-x-1/2">
        <DialogHeader className="p-5 pe-12 text-start">
          <DialogTitle className={HEADING}>{t("product.sizeGuide")}</DialogTitle>
        </DialogHeader>
        <table className="block overflow-y-auto">
          <thead className="block border-t border-border">
            <tr className={`${LABEL} flex justify-between gap-3 px-5 py-3 text-muted-foreground`}>
              <th scope="col">{t("product.sizeEu")}</th>
              <th scope="col">{t("product.footLength")}</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-border border-t border-border">
            {chart.map((row) => (
              <tr key={row.eu} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <th scope="row" className="font-bold tabular-nums">{formatSize(row.eu)}</th>
                <td className="text-muted-foreground tabular-nums"><bdi>{row.cm}</bdi></td>
              </tr>
            ))}
          </tbody>
        </table>
      </DialogContent>
    </Dialog>
  );
}
