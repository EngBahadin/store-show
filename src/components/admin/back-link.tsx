"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useGoBack } from "@/lib/admin/use-go-back";

/** The small "← Back to …" link above a page header: goes back to the previous page, else to `fallback`. */
export function BackLink({ fallback, children }: { fallback: string; children: ReactNode }) {
  const goBack = useGoBack(fallback);
  return (
    <Link
      href={fallback}
      onClick={goBack}
      className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5 rtl:rotate-180" />
      {children}
    </Link>
  );
}

/** Outlined button version of BackLink, for empty states and page-header actions. */
export function BackButton({ fallback, children }: { fallback: string; children: ReactNode }) {
  const goBack = useGoBack(fallback);
  return (
    <Button variant="outline" nativeButton={false} render={<Link href={fallback} onClick={goBack} />}>
      <ArrowLeft data-icon="inline-start" className="rtl:rotate-180" />
      {children}
    </Button>
  );
}
