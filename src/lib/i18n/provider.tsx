"use client";

import { createContext, useContext, useMemo } from "react";

import { formatSize } from "@/lib/format";
import { currencyTools } from "@/lib/store/money";
import { useStoreSettings } from "@/lib/store/store-settings";

import { dirOf, localePath, type Locale } from "./config";
import {
  createTranslator,
  getDictionary,
  type Translator,
} from "./dictionaries";

type I18nValue = ReturnType<typeof currencyTools> & {
  locale: Locale;
  dir: "ltr" | "rtl";
  t: Translator;
  /** Prefixes a path with the active locale: href("/shop") -> "/ku/shop". */
  href: (path: string) => string;
  size: (value: number) => string;
};

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const { settings: { currency, iqdPerUsd } } = useStoreSettings();
  const value = useMemo<I18nValue>(() => {
    const t = createTranslator(getDictionary(locale));
    return {
      locale,
      dir: dirOf(locale),
      t,
      href: (path) => localePath(path, locale),
      ...currencyTools({ currency, iqdPerUsd }, locale),
      size: (value) => formatSize(value),
    };
  }, [currency, iqdPerUsd, locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
