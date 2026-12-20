"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { useI18n } from "@/lib/i18n/provider";
import { useHydrated } from "@/lib/store/persisted";

export function ThemeToggle({ className = "", storefront = false }: { className?: string; storefront?: boolean }) {
  const { t } = useI18n();
  const { theme, setTheme, resolvedTheme } = useTheme();
  // The resolved theme is unknowable until next-themes has read the DOM, so the
  // button renders an empty placeholder through hydration.
  const mounted = useHydrated();

  if (!mounted) {
    return (
      <button
        aria-label={storefront ? t("theme.toggle") : "Toggle theme"}
        className={`w-9 h-9 flex items-center justify-center text-foreground/80 ${storefront ? "" : "rounded-full"} ${className}`}
      >
        <span className="w-4 h-4" />
      </button>
    );
  }

  const isDark = resolvedTheme === "dark" || theme === "dark";

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={storefront ? t("theme.toggle") : "Toggle theme"}
      className={`w-9 h-9 flex items-center justify-center text-foreground transition-colors ${storefront ? "hover:text-muted-foreground" : "rounded-full hover:bg-secondary"} ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-foreground transition-transform hover:rotate-45" />
      ) : (
        <Moon className="w-4 h-4 text-foreground transition-transform hover:-rotate-12" />
      )}
    </button>
  );
}
