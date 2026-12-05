import { toLatinDigits } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { site } from "@/lib/site";

import type { Customer, Order, OrderLocation } from "./types";

export type CityPreset = {
  id: string;
  name: Record<Locale, string>;
  lat: number;
  lng: number;
};

export type BranchCoordinate = {
  id: (typeof site.branches)[number]["id"];
  lat: number;
  lng: number;
  city: string;
};

/** Sulaymaniyah center — default map focus for RAVEN. */
export const DEFAULT_MAP_CENTER = { lat: 35.5613, lng: 45.4309 } as const;

/** Approximate coordinates for RAVEN's two physical Sulaymaniyah branches. */
export const BRANCH_COORDINATES: readonly BranchCoordinate[] = [
  { id: "ashti", lat: 35.5656, lng: 45.4329, city: "Sulaymaniyah" },
  { id: "bazaar", lat: 35.5572, lng: 45.4351, city: "Sulaymaniyah" },
];

export const CITY_PRESETS: readonly CityPreset[] = [
  {
    id: "sulaymaniyah",
    name: { en: "Sulaymaniyah", ku: "سلێمانی", ar: "السليمانية" },
    lat: 35.5613,
    lng: 45.4309,
  },
  {
    id: "erbil",
    name: { en: "Erbil", ku: "هەولێر", ar: "أربيل" },
    lat: 36.1911,
    lng: 44.0092,
  },
  {
    id: "duhok",
    name: { en: "Duhok", ku: "دهۆک", ar: "دهوك" },
    lat: 36.8669,
    lng: 42.9885,
  },
  {
    id: "halabja",
    name: { en: "Halabja", ku: "هەڵەبجە", ar: "حلبجة" },
    lat: 35.1778,
    lng: 45.9861,
  },
  {
    id: "kirkuk",
    name: { en: "Kirkuk", ku: "کەرکووک", ar: "كركوك" },
    lat: 35.4681,
    lng: 44.3922,
  },
  {
    id: "ranya",
    name: { en: "Ranya", ku: "ڕانیە", ar: "رانية" },
    lat: 36.2564,
    lng: 44.8825,
  },
  {
    id: "zakho",
    name: { en: "Zakho", ku: "زاخۆ", ar: "زاخو" },
    lat: 37.1445,
    lng: 42.6819,
  },
  {
    id: "baghdad",
    name: { en: "Baghdad", ku: "بەغدا", ar: "بغداد" },
    lat: 33.3152,
    lng: 44.3661,
  },
];

/** Known district / neighborhood anchors for realistic initial pin placement. */
const LANDMARK_ANCHORS: { keywords: string[]; lat: number; lng: number }[] = [
  { keywords: ["salim", "سالم"], lat: 35.5619, lng: 45.4347 },
  { keywords: ["raparin", "ڕاپەڕین", "رابرين"], lat: 35.5955, lng: 45.3672 },
  { keywords: ["bakhtiari", "بەختیاری", "بختياري"], lat: 35.5698, lng: 45.4055 },
  { keywords: ["sarchinar", "سەرچنار", "سرجنار"], lat: 35.5795, lng: 45.3775 },
  { keywords: ["ashti", "ئاشتی", "آشتي"], lat: 35.5658, lng: 45.4335 },
  { keywords: ["goizha", "گۆیژە", "كويزة"], lat: 35.5735, lng: 45.4525 },
  { keywords: ["empire", "100m", "ئیمپایەر"], lat: 36.2008, lng: 43.9736 },
  { keywords: ["ankawa", "عەنکاوە", "عنكاوا"], lat: 36.2247, lng: 43.9978 },
  { keywords: ["rahimawa", "ڕەحیماوا", "رحيماوا"], lat: 35.4875, lng: 44.3865 },
  { keywords: ["malta", "ماڵتا", "مالتا"], lat: 36.8548, lng: 42.9522 },
  { keywords: ["bazaar", "بازاڕ", "بازار"], lat: 35.5576, lng: 45.4352 },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small deterministic spread (~±600m) so pins in the same area remain individually clickable. */
function deterministicOffset(seed: string, scale = 0.0065): { dLat: number; dLng: number } {
  const h1 = hashString(`${seed}:lat`);
  const h2 = hashString(`${seed}:lng`);
  const u1 = (h1 % 10000) / 10000 - 0.5;
  const u2 = (h2 % 10000) / 10000 - 0.5;
  return {
    dLat: Number((u1 * 2 * scale).toFixed(5)),
    dLng: Number((u2 * 2 * scale).toFixed(5)),
  };
}

function roundCoord(n: number) {
  return Math.round(n * 100000) / 100000;
}

/** Finds the closest matching city or neighborhood anchor for a customer's city/address. */
export function locationForCustomer(
  customer: Pick<Customer, "city" | "address"> | undefined,
  seedKey?: string,
): OrderLocation {
  const cityText = customer?.city?.trim() ?? "";
  const addressText = customer?.address?.trim() ?? "";
  const combined = `${cityText} ${addressText}`.toLowerCase();

  let base: { lat: number; lng: number } | null = null;

  // Check city preset first so "Ranya · Bazaar Road" anchors to Ranya rather than Sulaymaniyah Bazaar.
  const matchedCity = CITY_PRESETS.find(
    (c) =>
      combined.includes(c.id) ||
      combined.includes(c.name.en.toLowerCase()) ||
      combined.includes(c.name.ku) ||
      combined.includes(c.name.ar),
  );

  // Check specific neighborhood landmarks
  const matchedLandmark = LANDMARK_ANCHORS.find((anchor) => {
    // Only use generic "bazaar" anchor if the city is Sulaymaniyah or unspecified
    if (anchor.keywords[0] === "bazaar" && matchedCity && matchedCity.id !== "sulaymaniyah") {
      return false;
    }
    return anchor.keywords.some((kw) => combined.includes(kw));
  });

  if (matchedLandmark) {
    base = { lat: matchedLandmark.lat, lng: matchedLandmark.lng };
  } else if (matchedCity) {
    base = { lat: matchedCity.lat, lng: matchedCity.lng };
  } else {
    base = { lat: DEFAULT_MAP_CENTER.lat, lng: DEFAULT_MAP_CENTER.lng };
  }

  const offset = seedKey ? deterministicOffset(seedKey) : { dLat: 0, dLng: 0 };

  return {
    lat: roundCoord(base.lat + offset.dLat),
    lng: roundCoord(base.lng + offset.dLng),
    city: cityText || matchedCity?.name.en || "Sulaymaniyah",
    address: addressText,
  };
}

/** Picks one of RAVEN's physical branches deterministically for in-store orders. */
export function locationForStoreBranch(seedKey: string): OrderLocation {
  const idx = hashString(seedKey) % BRANCH_COORDINATES.length;
  const branchCoord = BRANCH_COORDINATES[idx];
  const branch = site.branches.find((b) => b.id === branchCoord.id) ?? site.branches[0];
  return {
    lat: branchCoord.lat,
    lng: branchCoord.lng,
    city: branchCoord.city,
    address: branch.name.en,
    label: branch.name.en,
  };
}

export type ResolvedOrderLocation = OrderLocation & {
  /** True when explicitly pinned on the order; false when estimated from customer address. */
  isPinned: boolean;
};

/**
 * Always returns usable map coordinates for an order. Older orders saved in
 * localStorage before map support fall back cleanly to their customer's city/address.
 */
export function resolveOrderLocation(
  order: Pick<Order, "id" | "location" | "channel">,
  customer?: Pick<Customer, "city" | "address">,
): ResolvedOrderLocation {
  if (
    order.location &&
    Number.isFinite(order.location.lat) &&
    Number.isFinite(order.location.lng)
  ) {
    return {
      lat: order.location.lat,
      lng: order.location.lng,
      city: order.location.city || customer?.city || "Sulaymaniyah",
      address: order.location.address ?? customer?.address ?? "",
      label: order.location.label,
      isPinned: true,
    };
  }

  if (order.channel === "store") {
    return { ...locationForStoreBranch(order.id), isPinned: false };
  }

  return { ...locationForCustomer(customer, order.id), isPinned: false };
}

/**
 * Parses plain coordinates ("35.5613, 45.4309"), geo: URIs, OpenStreetMap URLs
 * (#map=z/lat/lng or mlat/mlon), or Google Maps URLs (@lat,lng, q=lat,lng,
 * query=lat,lng, ll=lat,lng, destination=lat,lng, or !3dlat!4dlng).
 */
export function parseLocationInput(raw: string): { lat: number; lng: number } | null {
  const normalized = toLatinDigits(raw).trim();
  if (!normalized) return null;

  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/i,
    /[?&]mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/i,
    /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
    /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/,
  ];

  for (const rx of patterns) {
    const match = rx.exec(normalized);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
  }

  return null;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function googleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function openStreetMapUrl(lat: number, lng: number, zoom = 16): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=${zoom}/${lat.toFixed(6)}/${lng.toFixed(6)}`;
}

/** Straight-line Haversine distance in kilometers. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function nearestBranchDistance(lat: number, lng: number) {
  let best = { branchId: BRANCH_COORDINATES[0].id, km: Infinity };
  for (const b of BRANCH_COORDINATES) {
    const km = distanceKm(lat, lng, b.lat, b.lng);
    if (km < best.km) best = { branchId: b.id, km };
  }
  return best;
}
