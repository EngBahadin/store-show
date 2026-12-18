"use client";

import { SearchX } from "lucide-react";

import { BackButton } from "@/components/admin/back-link";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/** Shown by detail and edit pages when the id in the URL matches nothing. */
export function NotFoundCard({
  title,
  description,
  backHref,
  backLabel,
}: {
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <Empty className="border py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <BackButton fallback={backHref}>{backLabel}</BackButton>
      </EmptyContent>
    </Empty>
  );
}
