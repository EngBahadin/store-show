import { formatNumber, toLatinDigits } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";

export type StoreCurrency = "IQD" | "USD";

export type CurrencySettings = {
  currency: StoreCurrency;
  iqdPerUsd: number;
};

/** The catalog and transaction records store IQD, including when the register uses USD. */
export function currencyTools(settings: CurrencySettings, locale: Locale) {
  const usd = settings.currency === "USD" && Number.isFinite(settings.iqdPerUsd) && settings.iqdPerUsd > 0;
  const currency = usd ? "USD" : locale === "en" ? "IQD" : "د.ع";
  const toCurrency = (amount: number) =>
    usd ? Math.sign(amount) * Math.round(Math.abs(amount) * 100 / settings.iqdPerUsd) / 100 : amount;
  const fromCurrency = (amount: number) =>
    Math.round(usd ? amount * settings.iqdPerUsd : amount);

  return {
    currency,
    currencyCode: (usd ? "USD" : "IQD") as StoreCurrency,
    toCurrency,
    fromCurrency,
    price(value: number, includeCurrency = true) {
      const amount = toCurrency(value);
      const [whole, fraction] = Math.abs(amount).toFixed(usd ? 2 : 0).split(".");
      const formatted = `${amount < 0 ? "-" : ""}${formatNumber(Number(whole))}${fraction ? `.${fraction}` : ""}`;
      return includeCurrency ? `${formatted} ${currency}` : formatted;
    },
  };
}

/** Normalize Latin and Arabic keyboard input while retaining a decimal being typed. */
export function moneyDigits(input: string, decimals: boolean): string {
  const digits = toLatinDigits(input).replace(/٫/g, ".");
  if (!decimals) return digits.replace(/\D/g, "");
  const [whole, ...fractions] = digits.replace(/[^\d.]/g, "").split(".");
  return fractions.length ? `${whole}.${fractions.join("").slice(0, 2)}` : whole;
}
