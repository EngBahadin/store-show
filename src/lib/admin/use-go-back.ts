"use client";

import { useRouter } from "next/navigation";
import { useCallback, type MouseEvent } from "react";

/**
 * Back and Cancel buttons return to the page the user came from (router.back()).
 * A page opened on its own (new tab, pasted link) has nowhere to go back to
 * inside the panel, so it goes to `fallback` instead.
 */
export function useGoBack(fallback: string) {
  const router = useRouter();
  return useCallback(
    (event?: MouseEvent) => {
      // Let ctrl/cmd/shift/middle clicks open the fallback link as usual.
      if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)) return;
      event?.preventDefault();
      if (window.history.length > 1) router.back();
      else router.push(fallback);
    },
    [router, fallback],
  );
}
