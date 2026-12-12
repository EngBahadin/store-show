"use client";

import { useMemo } from "react";

import type { Locale } from "@/lib/i18n/config";
import { site } from "@/lib/site";
import { createPersistedStore, usePersistedStore } from "@/lib/store/persisted";

export type LocalizedText = Record<Locale, string>;

/**
 * The store details the owner can change under Admin → Settings. The
 * defaults come from src/lib/site.ts; saved changes live in this browser's
 * localStorage, and the storefront (footer, contact, about, cart, checkout)
 * reads them from here. Build-time metadata keeps using site.ts.
 */
export type StoreSettings = {
  name: string;
  /** Uploaded logo as a data URL; empty uses the built-in RAVEN logo. */
  logo: string;
  /** Human-readable phone, also used for WhatsApp links. */
  phone: string;
  email: string;
  /** Instagram handle, without the @. */
  instagram: string;
  address: LocalizedText;
  hours: LocalizedText;
  /** Order total (IQD) at or above which delivery is free; 0 means never free. */
  freeDeliveryFrom: number;
  /** Flat delivery fee (IQD) below that threshold. */
  deliveryFee: number;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: site.name,
  logo: "",
  phone: site.phone,
  email: site.email,
  instagram: site.instagram.handle,
  address: { ...site.address },
  hours: { ...site.hours },
  freeDeliveryFrom: site.freeDeliveryFrom,
  deliveryFee: site.deliveryFee,
};

const isText = (v: unknown): v is string => typeof v === "string";
const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isLocalized = (v: unknown): v is LocalizedText =>
  !!v && typeof v === "object" && ["en", "ku", "ar"].every((l) => isText((v as Record<string, unknown>)[l]));

const store = createPersistedStore<StoreSettings>({
  key: "raven.settings",
  version: 1,
  initial: DEFAULT_STORE_SETTINGS,
  // Field by field, so one bad value falls back alone instead of wiping the rest.
  parse: (p) => ({
    name: isText(p.name) && p.name.trim() ? p.name : DEFAULT_STORE_SETTINGS.name,
    logo: isText(p.logo) && (p.logo === "" || p.logo.startsWith("data:image/")) ? p.logo : DEFAULT_STORE_SETTINGS.logo,
    phone: isText(p.phone) ? p.phone : DEFAULT_STORE_SETTINGS.phone,
    email: isText(p.email) ? p.email : DEFAULT_STORE_SETTINGS.email,
    instagram: isText(p.instagram) ? p.instagram : DEFAULT_STORE_SETTINGS.instagram,
    address: isLocalized(p.address) ? p.address : DEFAULT_STORE_SETTINGS.address,
    hours: isLocalized(p.hours) ? p.hours : DEFAULT_STORE_SETTINGS.hours,
    freeDeliveryFrom: isAmount(p.freeDeliveryFrom) ? p.freeDeliveryFrom : DEFAULT_STORE_SETTINGS.freeDeliveryFrom,
    deliveryFee: isAmount(p.deliveryFee) ? p.deliveryFee : DEFAULT_STORE_SETTINGS.deliveryFee,
  }),
});

export function saveStoreSettings(next: StoreSettings) {
  store.update(() => next);
}

export function resetStoreSettings() {
  store.update(() => DEFAULT_STORE_SETTINGS);
}

/** Digits for wa.me links: "+964 750 000 0000" → "9647500000000", "0750…" → "964750…". */
export function whatsappDigits(phone: string) {
  return phone.replace(/\D/g, "").replace(/^0/, "964");
}

export function instagramUrl(handle: string) {
  return `https://www.instagram.com/${handle.replace(/^@/, "").trim()}/`;
}

/** Delivery fee for a cart subtotal under the current settings. */
export function deliveryFeeFor(subtotal: number, settings: Pick<StoreSettings, "freeDeliveryFrom" | "deliveryFee">) {
  if (settings.freeDeliveryFrom > 0 && subtotal >= settings.freeDeliveryFrom) return 0;
  return settings.deliveryFee;
}

/** For code outside React (e.g. placing an order, or a form's initial state). */
export function getStoreSettings(): StoreSettings {
  return store.peek();
}

/**
 * The store details, with the saved changes applied. Renders the site.ts
 * values on the server and through hydration, then the saved ones.
 */
export function useStoreSettings() {
  const { value, hydrated } = usePersistedStore(store);
  return useMemo(
    () => ({
      settings: value,
      hydrated,
      whatsapp: whatsappDigits(value.phone),
      instagramUrl: instagramUrl(value.instagram),
    }),
    [value, hydrated],
  );
}
