"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Prints one document without the admin UI. While `printing` is set, render a
 * `[data-sale-print-portal]` element into `document.body`; globals.css hides the rest.
 */
export function usePrintJob<T extends object>() {
  const [printing, setPrinting] = useState<T | null>(null);

  useEffect(() => {
    if (!printing) return;
    const html = document.documentElement;
    html.setAttribute("data-sale-print-active", "true");

    let cancelled = false;
    const cleanup = () => {
      html.removeAttribute("data-sale-print-active");
      setPrinting(null);
    };

    window.addEventListener("afterprint", cleanup, { once: true });

    // Wait two animation frames so the portal DOM and images settle before window.print().
    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled) window.print();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      window.removeEventListener("afterprint", cleanup);
      html.removeAttribute("data-sale-print-active");
    };
  }, [printing]);

  const print = useCallback((doc: T) => setPrinting({ ...doc }), []);

  return { printing, print };
}
