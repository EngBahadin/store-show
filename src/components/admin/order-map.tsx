"use client";

import "leaflet/dist/leaflet.css";

import type L from "leaflet";
import {
  AlertTriangle,
  ChevronDown,
  Copy,
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Store,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { branchLabel } from "@/components/admin/sale-history";
import { StatusBadge } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { formatDate, useAdminI18n } from "@/lib/admin/i18n";
import {
  BRANCH_COORDINATES,
  CITY_PRESETS,
  DEFAULT_MAP_CENTER,
  distanceKm,
  formatCoords,
  googleMapsDirectionsUrl,
  googleMapsUrl,
  nearestBranchDistance,
  parseLocationInput,
  resolveOrderLocation,
} from "@/lib/admin/locations";
import { orderStatusTone } from "@/lib/admin/tones";
import {
  orderPairs,
  orderSubtotal,
  orderTotal,
  type Customer,
  type Order,
  type OrderLocation,
  type OrderStatus,
} from "@/lib/admin/types";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

type MapLayerStyle = "clean" | "osm" | "satellite";

const TILE_CONFIGS = {
  cleanLight: {
    url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    options: {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      maxZoom: 20,
      subdomains: "abcd",
    },
  },
  cleanDark: {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    options: {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      maxZoom: 20,
      subdomains: "abcd",
    },
  },
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      maxZoom: 19,
    },
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    options: {
      attribution: "Tiles &copy; Esri",
      maxZoom: 19,
    },
  },
} as const;

const BRANCH_SHORT_LABELS: Record<string, Record<Locale, string>> = {
  ashti: { en: "Ashti", ku: "ئاشتی", ar: "آشتي" },
  bazaar: { en: "Bazaar", ku: "بازاڕ", ar: "البازار" },
};

const STATUS_HEX: Record<OrderStatus, string> = {
  pending: "#d97706",
  confirmed: "#2563eb",
  shipped: "#7c3aed",
  delivered: "#16a34a",
  cancelled: "#dc2626",
};

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
];

function escapeHtml(input: string) {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function resolveTileSpec(style: MapLayerStyle, isDark: boolean) {
  if (style === "osm") return TILE_CONFIGS.osm;
  if (style === "satellite") return TILE_CONFIGS.satellite;
  return isDark ? TILE_CONFIGS.cleanDark : TILE_CONFIGS.cleanLight;
}

/**
 * Safely clears a stale Leaflet container marker left behind by React StrictMode
 * or Fast Refresh so `L.map()` never throws "Map container is already initialized".
 */
function prepareLeafletContainer(container: HTMLDivElement) {
  const host = container as HTMLDivElement & { _leaflet_id?: number };
  if (host._leaflet_id !== undefined) {
    delete host._leaflet_id;
    host.innerHTML = "";
  }
}

/**
 * Attaches a tile layer with automatic CARTO -> OpenStreetMap fallback when tiles
 * fail to load (e.g. due to ad-blockers, proxies, or regional CARTO blocks).
 */
function attachTileLayer(
  Leaf: typeof L,
  map: L.Map,
  style: MapLayerStyle,
  isDark: boolean,
  callbacks: {
    onTileLoaded: () => void;
    onFallbackToOsm: () => void;
    onTileFailed: () => void;
  },
): L.TileLayer {
  const spec = resolveTileSpec(style, isDark);
  let loadedAny = false;
  let errorCount = 0;
  let handledError = false;

  const layer = Leaf.tileLayer(spec.url, spec.options);

  layer.on("tileload", () => {
    loadedAny = true;
    errorCount = 0;
    callbacks.onTileLoaded();
  });

  layer.on("tileerror", () => {
    if (loadedAny || handledError) return;
    errorCount += 1;
    if (errorCount < 2) return;
    handledError = true;
    if (style === "clean") {
      callbacks.onFallbackToOsm();
    } else {
      callbacks.onTileFailed();
    }
  });

  layer.addTo(map);
  return layer;
}

function buildOrderPinHtml(orderNumber: number, status: OrderStatus, selected: boolean) {
  const color = STATUS_HEX[status];
  const bg = selected ? "#E01B24" : "#0A0A0A";
  const ring = selected
    ? "0 0 0 4px rgba(224,27,36,0.28), 0 6px 18px rgba(0,0,0,0.35)"
    : "0 3px 10px rgba(0,0,0,0.28)";
  const scale = selected ? " scale(1.12)" : "";
  return `
    <div style="position:absolute;left:0;top:0;transform:translate(-50%,-100%)${scale};transform-origin:50% 100%;display:flex;flex-direction:column;align-items:center;transition:transform 140ms ease;pointer-events:auto;">
      <div style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:9999px;background:${bg};color:#ffffff;font-size:11px;font-weight:800;line-height:1;white-space:nowrap;border:2px solid #ffffff;box-shadow:${ring};">
        <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
        <span class="raven-pin-mono" dir="ltr">#${orderNumber}</span>
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></div>
    </div>
  `;
}

function buildBranchPinHtml(name: string, dir: "ltr" | "rtl") {
  return `
    <div dir="${dir}" style="position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
      <div style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:8px;background:#ffffff;color:#0A0A0A;font-size:10px;font-weight:800;line-height:1.15;white-space:nowrap;border:2px solid #E01B24;box-shadow:0 3px 10px rgba(0,0,0,0.24);">
        <span style="width:7px;height:7px;border-radius:2px;background:#E01B24;flex-shrink:0;"></span>
        <span>RAVEN · ${escapeHtml(name)}</span>
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #E01B24;margin-top:-1px;"></div>
    </div>
  `;
}

function buildDraggablePinHtml() {
  return `
    <div style="position:absolute;left:0;top:0;transform:translate(-50%,-100%);pointer-events:auto;cursor:grab;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.35));">
      <svg width="32" height="42" viewBox="0 0 32 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M16 1.5C7.99187 1.5 1.5 7.99187 1.5 16C1.5 26.6 14.3 39.2 15.18 40.04C15.64 40.48 16.36 40.48 16.82 40.04C17.7 39.2 30.5 26.6 30.5 16C30.5 7.99187 24.0081 1.5 16 1.5Z" fill="#E01B24" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="16" cy="16" r="5" fill="#FFFFFF"/>
      </svg>
    </div>
  `;
}

/**
 * Separates co-located order pins (e.g. multiple in-store pickup orders pinned at
 * the exact same store branch) into a tight ring (~40m) for display so every order
 * pin remains visible and clickable without mutating its stored coordinates.
 */
function computeDisplayPositions<
  T extends { order: Order; loc: { lat: number; lng: number } },
>(entries: T[], branchCoords: readonly { lat: number; lng: number }[]) {
  const buckets = new Map<string, T[]>();
  for (const entry of entries) {
    const key = `${entry.loc.lat.toFixed(4)},${entry.loc.lng.toFixed(4)}`;
    const list = buckets.get(key);
    if (list) list.push(entry);
    else buckets.set(key, [entry]);
  }

  const branchKeys = new Set(
    branchCoords.map((b) => `${b.lat.toFixed(4)},${b.lng.toFixed(4)}`),
  );

  const positions = new Map<string, { lat: number; lng: number }>();

  for (const [key, group] of buckets) {
    const onBranch = branchKeys.has(key);
    if (group.length === 1 && !onBranch) {
      const only = group[0];
      positions.set(only.order.id, { lat: only.loc.lat, lng: only.loc.lng });
      continue;
    }

    // Small deterministic ring around the shared anchor (~45m radius)
    const count = group.length;
    const baseRadius = count <= 4 ? 0.00042 : 0.00058;
    group.forEach((entry, idx) => {
      const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
      const ring = Math.floor(idx / 8);
      const radius = baseRadius + ring * 0.00032;
      positions.set(entry.order.id, {
        lat: entry.loc.lat + Math.sin(angle) * radius,
        lng: entry.loc.lng + Math.cos(angle) * radius * 1.18,
      });
    });
  }

  return positions;
}

function MapLayerToggle({
  value,
  onChange,
  compact,
}: {
  value: MapLayerStyle;
  onChange: (style: MapLayerStyle) => void;
  compact?: boolean;
}) {
  const { a } = useAdminI18n();
  const options: { id: MapLayerStyle; label: string }[] = [
    { id: "clean", label: a.orders.mapLayerClean },
    { id: "osm", label: a.orders.mapLayerOsm },
    { id: "satellite", label: a.orders.mapLayerSatellite },
  ];

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg border bg-background/95 p-0.5 shadow-xs backdrop-blur-xs",
        compact ? "gap-0.5" : "gap-0.5",
      )}
      role="group"
      aria-label={a.orders.tabMap}
    >
      <Layers className="mx-1.5 size-3 text-muted-foreground shrink-0" aria-hidden />
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={cn(
            "rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap",
            value === opt.id
              ? "bg-primary text-primary-foreground shadow-2xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* ==========================================================================
   1. OrderLocationPicker — Interactive map pin selector inside OrderForm
   ========================================================================== */

export function OrderLocationPicker({
  value,
  onChange,
  customer,
  onUseCustomerAddress,
}: {
  value: OrderLocation;
  onChange: (next: OrderLocation) => void;
  customer?: Customer;
  onUseCustomerAddress?: () => void;
}) {
  const { a, locale } = useAdminI18n();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const hostRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const latestValueRef = useRef(value);
  const latestOnChangeRef = useRef(onChange);

  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  useEffect(() => {
    latestOnChangeRef.current = onChange;
  }, [onChange]);

  const [mapReady, setMapReady] = useState(false);
  const [layerStyle, setLayerStyle] = useState<MapLayerStyle>("clean");
  const [tileError, setTileError] = useState(false);
  const [tileRetryKey, setTileRetryKey] = useState(0);
  const [coordInput, setCoordInput] = useState("");
  const [locating, setLocating] = useState(false);

  // Mount Leaflet map once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let rafId = 0;
    const timers: number[] = [];

    void import("leaflet").then((leafletMod) => {
      if (cancelled || !hostRef.current) return;
      const Leaf = leafletMod.default ?? leafletMod;
      leafletRef.current = Leaf;

      prepareLeafletContainer(hostRef.current);

      const initial = latestValueRef.current;
      const map = Leaf.map(hostRef.current, {
        center: [initial.lat, initial.lng],
        zoom: 13,
        zoomControl: true,
        attributionControl: true,
        // Avoid trapping wheel scroll while scrolling inside FormDialog;
        // wheel zoom activates once the user clicks/focuses the map.
        scrollWheelZoom: false,
      });

      const icon = Leaf.divIcon({
        className: "leaflet-div-icon",
        html: buildDraggablePinHtml(),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = Leaf.marker([initial.lat, initial.lng], {
        draggable: true,
        icon,
      }).addTo(map);

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        latestOnChangeRef.current({
          ...latestValueRef.current,
          lat: Math.round(pos.lat * 100000) / 100000,
          lng: Math.round(pos.lng * 100000) / 100000,
        });
      });

      map.on("click", (ev: L.LeafletMouseEvent) => {
        map.scrollWheelZoom.enable();
        const lat = Math.round(ev.latlng.lat * 100000) / 100000;
        const lng = Math.round(ev.latlng.lng * 100000) / 100000;
        marker.setLatLng([lat, lng]);
        latestOnChangeRef.current({
          ...latestValueRef.current,
          lat,
          lng,
        });
      });

      map.on("focus", () => map.scrollWheelZoom.enable());
      map.on("blur", () => map.scrollWheelZoom.disable());
      map.on("mouseout", () => map.scrollWheelZoom.disable());

      mapRef.current = map;
      markerRef.current = marker;
      setMapReady(true);

      const safeInvalidate = () => {
        if (!cancelled && mapRef.current === map) {
          map.invalidateSize({ animate: false });
        }
      };

      // Handle dialog zoom-in-95 animation & layout settling cleanly
      rafId = requestAnimationFrame(safeInvalidate);
      timers.push(window.setTimeout(safeInvalidate, 150));
      timers.push(window.setTimeout(safeInvalidate, 350));

      observer = new ResizeObserver(safeInvalidate);
      observer.observe(hostRef.current);
    });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((t) => window.clearTimeout(t));
      observer?.disconnect();
      if (tileRef.current) {
        tileRef.current.remove();
        tileRef.current = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  // Mount / swap tile layer whenever mapReady, theme, layerStyle, or retry changes
  useEffect(() => {
    const Leaf = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !Leaf || !map) return;

    let active = true;
    if (tileRef.current) {
      tileRef.current.off();
      tileRef.current.remove();
      tileRef.current = null;
    }

    const layer = attachTileLayer(Leaf, map, layerStyle, isDark, {
      onTileLoaded: () => {
        if (active) setTileError(false);
      },
      onFallbackToOsm: () => {
        if (!active) return;
        setTileError(false);
        setLayerStyle("osm");
      },
      onTileFailed: () => {
        if (active) setTileError(true);
      },
    });

    tileRef.current = layer;

    return () => {
      active = false;
      layer.off();
      layer.remove();
      if (tileRef.current === layer) tileRef.current = null;
    };
  }, [mapReady, layerStyle, isDark, tileRetryKey]);

  // Keep marker & viewport synced when coordinates change externally (preset / customer / paste)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!mapReady || !map || !marker) return;

    const current = marker.getLatLng();
    const changed =
      Math.abs(current.lat - value.lat) > 0.00001 ||
      Math.abs(current.lng - value.lng) > 0.00001;

    if (changed) {
      marker.setLatLng([value.lat, value.lng]);
      const dist = distanceKm(current.lat, current.lng, value.lat, value.lng);
      if (dist > 15) {
        map.setView([value.lat, value.lng], 13, { animate: true });
      } else {
        map.panTo([value.lat, value.lng], { animate: true, duration: 0.35 });
      }
    }
  }, [mapReady, value.lat, value.lng]);

  const applyParsedInput = () => {
    const parsed = parseLocationInput(coordInput);
    if (!parsed) {
      toast.error(a.orders.invalidCoords);
      return;
    }
    onChange({ ...value, lat: parsed.lat, lng: parsed.lng });
    mapRef.current?.setView([parsed.lat, parsed.lng], 15, { animate: true });
    setCoordInput("");
    toast.success(a.orders.locationFound);
  };

  const handleGeolocate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error(a.orders.geoUnsupported);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 100000) / 100000;
        const lng = Math.round(pos.coords.longitude * 100000) / 100000;
        onChange({ ...value, lat, lng });
        mapRef.current?.setView([lat, lng], 15, { animate: true });
        setLocating(false);
        toast.success(a.orders.locationFound);
      },
      () => {
        setLocating(false);
        toast.error(a.orders.geoUnsupported);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  return (
    <div className="rounded-xl border bg-muted/20 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          <MapPin className="size-4 text-raven-red" />
          <span>{a.orders.deliveryLocation}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="font-mono text-[10px] tabular-nums" dir="ltr">
            {formatCoords(value.lat, value.lng)}
          </Badge>
          <Button
            type="button"
            size="xs"
            variant="outline"
            nativeButton={false}
            render={
              <a
                href={googleMapsUrl(value.lat, value.lng)}
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <ExternalLink className="size-3 rtl:-scale-x-100" />
            {a.orders.openGoogleMaps}
          </Button>
        </div>
      </div>

      {/* Quick actions: City presets + Use customer + My location */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CITY_PRESETS.slice(0, 6).map((city) => {
          const active =
            value.city?.toLowerCase() === city.name.en.toLowerCase() ||
            value.city === city.name[locale];
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => {
                onChange({
                  ...value,
                  lat: city.lat,
                  lng: city.lng,
                  city: city.name.en,
                });
                mapRef.current?.setView([city.lat, city.lng], 13, { animate: true });
              }}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted",
              )}
            >
              {city.name[locale]}
            </button>
          );
        })}

        <div className="ms-auto flex items-center gap-1.5">
          {customer && onUseCustomerAddress && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={onUseCustomerAddress}
            >
              <UserCheck className="size-3" />
              {a.orders.useCustomerAddress}
            </Button>
          )}
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={locating}
            onClick={handleGeolocate}
          >
            <LocateFixed className={cn("size-3", locating && "animate-spin")} />
            {a.orders.myLocation}
          </Button>
        </div>
      </div>

      {/* Paste coordinates or Google Maps link */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
          <Input
            value={coordInput}
            onChange={(e) => setCoordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyParsedInput();
              }
            }}
            placeholder={a.orders.coordsPlaceholder}
            className="h-8 ps-8 text-xs bg-card"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!coordInput.trim()}
          onClick={applyParsedInput}
          className="h-8"
        >
          <Crosshair className="size-3.5" />
          {a.orders.applyCoords}
        </Button>
      </div>

      {/* Interactive Map Canvas */}
      <div
        className={cn(
          "raven-leaflet-host relative h-[230px] w-full overflow-hidden rounded-lg border bg-muted",
          layerStyle === "osm" && isDark && "raven-leaflet-osm-dark",
        )}
      >
        <div ref={hostRef} dir="ltr" className="h-full w-full" />

        <div className="pointer-events-auto absolute top-2 right-2 z-1001">
          <MapLayerToggle
            compact
            value={layerStyle}
            onChange={(next) => {
              setTileError(false);
              setLayerStyle(next);
            }}
          />
        </div>

        {!mapReady && (
          <div className="pointer-events-none absolute inset-0 z-1001 flex items-center justify-center gap-2 bg-muted/75 text-xs text-muted-foreground backdrop-blur-[1px]">
            <Loader2 className="size-4 animate-spin" />
            <span>{a.orders.mapLoading}</span>
          </div>
        )}

        {tileError && (
          <div className="absolute bottom-2 left-2 z-1001 flex items-center gap-2 rounded-lg border bg-popover/95 px-2.5 py-1.5 text-[11px] text-popover-foreground shadow-sm">
            <AlertTriangle className="size-3.5 text-amber-500 shrink-0" />
            <span>{a.orders.mapTileError}</span>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                setTileError(false);
                setTileRetryKey((k) => k + 1);
              }}
            >
              <RefreshCw className="size-3" />
              {a.orders.retryMap}
            </Button>
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">{a.orders.deliveryMapHint}</p>

      {/* City, Address & Landmark inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">
            {a.common.city}
          </label>
          <Input
            value={value.city ?? ""}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
            placeholder="Sulaymaniyah"
            className="h-8 text-xs bg-card"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label className="text-xs font-medium text-muted-foreground">
            {a.common.address}
          </label>
          <Input
            value={value.address ?? ""}
            onChange={(e) => onChange({ ...value, address: e.target.value })}
            placeholder="Salim St, Building 4…"
            className="h-8 text-xs bg-card"
          />
        </div>
        <div className="space-y-1 sm:col-span-3">
          <label className="text-xs font-medium text-muted-foreground">
            {a.orders.pinLabel} ({a.common.optional})
          </label>
          <Input
            value={value.label ?? ""}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
            className="h-8 text-xs bg-card"
          />
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. OrdersMapView — Full interactive orders map + selected order inspector
   ========================================================================== */

export function OrdersMapView({
  orders,
  customerById,
  selectedOrderId,
  onSelectOrder,
  onEditOrder,
  onChangeStatus,
  canEdit,
}: {
  orders: Order[];
  customerById: Map<string, Customer>;
  selectedOrderId: string | null;
  onSelectOrder: (id: string | null) => void;
  onEditOrder?: (order: Order) => void;
  onChangeStatus?: (orderId: string, status: OrderStatus) => void;
  canEdit?: boolean;
}) {
  const { a, dir, locale, href, price, size: fmtSize } = useAdminI18n();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [cityFilter, setCityFilter] = useState<string>("all");
  const [showBranches, setShowBranches] = useState(true);
  const [layerStyle, setLayerStyle] = useState<MapLayerStyle>("clean");
  const [tileError, setTileError] = useState(false);
  const [tileRetryKey, setTileRetryKey] = useState(0);
  const [fitVersion, setFitVersion] = useState(0);

  // Resolve every order to its coordinates + customer
  const entries = useMemo(() => {
    return orders.map((order) => {
      const customer = customerById.get(order.customerId);
      const loc = resolveOrderLocation(order, customer);
      return { order, customer, loc };
    });
  }, [orders, customerById]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.loc.city) set.add(e.loc.city);
    }
    return Array.from(set).sort((x, y) => x.localeCompare(y));
  }, [entries]);

  // Avoid getting stuck on a city that has no orders after status/search filter changes
  const effectiveCityFilter =
    cityFilter === "all" || cities.includes(cityFilter) ? cityFilter : "all";

  const visibleEntries = useMemo(() => {
    if (effectiveCityFilter === "all") return entries;
    return entries.filter((e) => e.loc.city === effectiveCityFilter);
  }, [entries, effectiveCityFilter]);

  const displayPositions = useMemo(
    () =>
      computeDisplayPositions(
        visibleEntries,
        showBranches ? BRANCH_COORDINATES : [],
      ),
    [visibleEntries, showBranches],
  );

  const activeEntry = useMemo(() => {
    if (!selectedOrderId) return visibleEntries[0] ?? null;
    return (
      visibleEntries.find((e) => e.order.id === selectedOrderId) ??
      entries.find((e) => e.order.id === selectedOrderId) ??
      visibleEntries[0] ??
      null
    );
  }, [selectedOrderId, visibleEntries, entries]);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof L | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const orderLayerRef = useRef<L.LayerGroup | null>(null);
  const branchLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectOrder);
  const lastFlownKeyRef = useRef<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelectOrder;
  }, [onSelectOrder]);

  // Mount Leaflet map once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let rafId = 0;
    const timers: number[] = [];

    void import("leaflet").then((leafletMod) => {
      if (cancelled || !hostRef.current) return;
      const Leaf = leafletMod.default ?? leafletMod;
      leafletRef.current = Leaf;

      prepareLeafletContainer(hostRef.current);

      const map = Leaf.map(hostRef.current, {
        center: [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
        zoom: 12,
        zoomControl: true,
        attributionControl: true,
      });

      const branchLayer = Leaf.layerGroup().addTo(map);
      const orderLayer = Leaf.layerGroup().addTo(map);

      mapRef.current = map;
      branchLayerRef.current = branchLayer;
      orderLayerRef.current = orderLayer;

      const safeInvalidate = () => {
        if (!cancelled && mapRef.current === map) {
          map.invalidateSize({ animate: false });
        }
      };

      safeInvalidate();
      setMapReady(true);

      rafId = requestAnimationFrame(safeInvalidate);
      timers.push(window.setTimeout(safeInvalidate, 180));
      timers.push(window.setTimeout(safeInvalidate, 400));

      observer = new ResizeObserver(safeInvalidate);
      observer.observe(hostRef.current);
    });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      timers.forEach((t) => window.clearTimeout(t));
      observer?.disconnect();
      if (tileRef.current) {
        tileRef.current.remove();
        tileRef.current = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        orderLayerRef.current = null;
        branchLayerRef.current = null;
      }
      lastFlownKeyRef.current = null;
    };
  }, []);

  // Mount / swap tile layer whenever mapReady, theme, layerStyle, or retry changes
  useEffect(() => {
    const Leaf = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !Leaf || !map) return;

    let active = true;
    if (tileRef.current) {
      tileRef.current.off();
      tileRef.current.remove();
      tileRef.current = null;
    }

    const layer = attachTileLayer(Leaf, map, layerStyle, isDark, {
      onTileLoaded: () => {
        if (active) setTileError(false);
      },
      onFallbackToOsm: () => {
        if (!active) return;
        setTileError(false);
        setLayerStyle("osm");
      },
      onTileFailed: () => {
        if (active) setTileError(true);
      },
    });

    tileRef.current = layer;

    return () => {
      active = false;
      layer.off();
      layer.remove();
      if (tileRef.current === layer) tileRef.current = null;
    };
  }, [mapReady, layerStyle, isDark, tileRetryKey]);

  // Render RAVEN branch markers
  useEffect(() => {
    const Leaf = leafletRef.current;
    const layer = branchLayerRef.current;
    if (!mapReady || !Leaf || !layer) return;

    layer.clearLayers();
    if (!showBranches) return;

    for (const bc of BRANCH_COORDINATES) {
      const label = branchLabel(bc.id, bc.id, locale);
      const shortName = BRANCH_SHORT_LABELS[bc.id]?.[locale] ?? bc.id;
      const marker = Leaf.marker([bc.lat, bc.lng], {
        zIndexOffset: 150,
        icon: Leaf.divIcon({
          className: "leaflet-div-icon",
          html: buildBranchPinHtml(shortName, dir),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      });
      marker.bindTooltip(`<div dir="${dir}">${escapeHtml(label)}</div>`, {
        direction: "top",
        offset: [0, -34],
      });
      marker.addTo(layer);
    }
  }, [mapReady, showBranches, locale, dir]);

  // Render order pins
  useEffect(() => {
    const Leaf = leafletRef.current;
    const layer = orderLayerRef.current;
    if (!mapReady || !Leaf || !layer) return;

    layer.clearLayers();
    const activeId = activeEntry?.order.id ?? null;

    for (const { order, customer, loc } of visibleEntries) {
      const isSelected = order.id === activeId;
      const pos = displayPositions.get(order.id) ?? loc;
      const marker = Leaf.marker([pos.lat, pos.lng], {
        zIndexOffset: isSelected ? 1000 : 300,
        icon: Leaf.divIcon({
          className: "leaflet-div-icon",
          html: buildOrderPinHtml(order.number, order.status, isSelected),
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      });

      const tooltipTitle = `#${order.number} · ${customer?.name ?? a.customers.unknown}`;
      marker.bindTooltip(`<div dir="${dir}">${escapeHtml(tooltipTitle)}</div>`, {
        direction: "top",
        offset: [0, -34],
      });

      marker.on("click", () => {
        onSelectRef.current(order.id);
      });
      marker.addTo(layer);
    }
  }, [mapReady, visibleEntries, displayPositions, activeEntry?.order.id, a.customers.unknown, dir]);

  // Fly to explicitly selected order only when selection or its coordinates actually change
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    if (!selectedOrderId) {
      lastFlownKeyRef.current = null;
      return;
    }

    const entry = visibleEntries.find((e) => e.order.id === selectedOrderId);
    if (!entry) return;

    const pos = displayPositions.get(entry.order.id) ?? entry.loc;
    const flyKey = `${entry.order.id}:${pos.lat.toFixed(5)}:${pos.lng.toFixed(5)}`;
    if (lastFlownKeyRef.current === flyKey) return;
    lastFlownKeyRef.current = flyKey;

    map.invalidateSize({ animate: false });
    map.flyTo([pos.lat, pos.lng], Math.max(map.getZoom(), 14), {
      duration: 0.45,
    });
  }, [mapReady, selectedOrderId, visibleEntries, displayPositions]);

  // Fit bounds on initial mount, city filter change, or explicit "Fit all" click
  useEffect(() => {
    const map = mapRef.current;
    const Leaf = leafletRef.current;
    if (!mapReady || !map || !Leaf) return;
    if (selectedOrderId && fitVersion === 0) return;

    map.stop();
    map.invalidateSize({ animate: false });

    const points: [number, number][] = visibleEntries.map((e) => {
      const pos = displayPositions.get(e.order.id) ?? e.loc;
      return [pos.lat, pos.lng];
    });

    if (points.length === 0 && showBranches) {
      BRANCH_COORDINATES.forEach((b) => points.push([b.lat, b.lng]));
    }

    if (points.length === 0) {
      map.setView([DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 12);
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
      return;
    }
    const bounds = Leaf.latLngBounds(points);
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, effectiveCityFilter, fitVersion]);

  const nearest = activeEntry
    ? nearestBranchDistance(activeEntry.loc.lat, activeEntry.loc.lng)
    : null;

  const copyCoords = async (lat: number, lng: number) => {
    try {
      await navigator.clipboard.writeText(formatCoords(lat, lng));
      toast.success(a.common.copied);
    } catch {
      toast.error(a.common.copy);
    }
  };

  return (
    <div className="space-y-4">
      {/* Map Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="gap-1.5 tabular-nums">
            <MapPin className="size-3.5 text-raven-red" />
            <span>
              {formatNumber(visibleEntries.length)} {a.orders.ordersOnMap}
            </span>
          </Badge>

          <Select
            items={[
              { value: "all", label: `${a.common.city}: ${a.orders.allCities}` },
              ...cities.map((c) => ({ value: c, label: c })),
            ]}
            value={effectiveCityFilter}
            onValueChange={(v) => {
              if (!v) return;
              setCityFilter(v);
              onSelectOrder(null);
            }}
          >
            <SelectTrigger size="sm" className="min-w-36 bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {a.common.city}: {a.orders.allCities}
              </SelectItem>
              {cities.map((city) => (
                <SelectItem key={city} value={city}>
                  {city}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MapLayerToggle
            value={layerStyle}
            onChange={(next) => {
              setTileError(false);
              setLayerStyle(next);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant={showBranches ? "secondary" : "outline"}
            onClick={() => setShowBranches((prev) => !prev)}
          >
            <Store data-icon="inline-start" />
            {a.orders.showBranches}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setFitVersion((v) => v + 1)}
          >
            <Maximize2 data-icon="inline-start" />
            {a.orders.fitAll}
          </Button>
        </div>
      </div>

      {/* Main Split: Map (8 cols) + Selected Order & List (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-2.5">
          <div
            className={cn(
              "raven-leaflet-host relative h-[440px] lg:h-[600px] w-full overflow-hidden rounded-xl border bg-muted shadow-xs",
              layerStyle === "osm" && isDark && "raven-leaflet-osm-dark",
            )}
          >
            <div ref={hostRef} dir="ltr" className="h-full w-full" />

            {!mapReady && (
              <div className="pointer-events-none absolute inset-0 z-1001 flex items-center justify-center gap-2 bg-muted/75 text-xs text-muted-foreground backdrop-blur-[1px]">
                <Loader2 className="size-4 animate-spin" />
                <span>{a.orders.mapLoading}</span>
              </div>
            )}

            {tileError && (
              <div className="absolute bottom-3 left-3 z-1001 flex items-center gap-2 rounded-lg border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-sm">
                <AlertTriangle className="size-4 text-amber-500 shrink-0" />
                <span>{a.orders.mapTileError}</span>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setTileError(false);
                    setTileRetryKey((k) => k + 1);
                  }}
                >
                  <RefreshCw className="size-3" />
                  {a.orders.retryMap}
                </Button>
              </div>
            )}
          </div>

          {/* Status Color Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-[11px] text-muted-foreground">
            {ALL_STATUSES.map((status) => (
              <span key={status} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: STATUS_HEX[status] }}
                  aria-hidden
                />
                <span>{a.orders.statuses[status]}</span>
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-raven-red" aria-hidden />
              <span>{a.orders.storeBranches}</span>
            </span>
          </div>
        </div>

        {/* Side Column: Selected Order Details + Scrollable Pins List */}
        <div className="lg:col-span-4 space-y-4">
          {activeEntry ? (
            <Card className="overflow-hidden">
              <CardHeader className="border-b pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <span className="font-mono">#{activeEntry.order.number}</span>
                      <span className="text-[11px] font-normal text-muted-foreground">
                        {formatDate(activeEntry.order.createdAt, locale)}
                      </span>
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {a.orders.channels[activeEntry.order.channel]} ·{" "}
                      {orderPairs(activeEntry.order)}{" "}
                      {orderPairs(activeEntry.order) === 1 ? a.common.pair : a.common.pairs}
                    </p>
                  </div>

                  {canEdit && onChangeStatus ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <button
                            type="button"
                            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                          >
                            <StatusBadge tone={orderStatusTone[activeEntry.order.status]}>
                              {a.orders.statuses[activeEntry.order.status]}
                              <ChevronDown className="size-3 opacity-60" />
                            </StatusBadge>
                          </button>
                        }
                      />
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuGroup>
                          <DropdownMenuLabel>{a.common.status}</DropdownMenuLabel>
                          <DropdownMenuRadioGroup
                            value={activeEntry.order.status}
                            onValueChange={(next) =>
                              onChangeStatus(activeEntry.order.id, next as OrderStatus)
                            }
                          >
                            {ALL_STATUSES.map((s) => (
                              <DropdownMenuRadioItem key={s} value={s}>
                                {a.orders.statuses[s]}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <StatusBadge tone={orderStatusTone[activeEntry.order.status]}>
                      {a.orders.statuses[activeEntry.order.status]}
                    </StatusBadge>
                  )}
                </div>
              </CardHeader>

              <CardContent className="pt-3.5 space-y-3.5 text-xs">
                {/* Customer info */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate flex items-center gap-1.5">
                      {activeEntry.customer?.name ?? a.customers.unknown}
                      {activeEntry.customer?.vip && (
                        <StatusBadge tone="info">{a.customers.vip}</StatusBadge>
                      )}
                    </div>
                    {activeEntry.customer?.phone && (
                      <a
                        href={`tel:${activeEntry.customer.phone.replace(/\s+/g, "")}`}
                        dir="ltr"
                        className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground mt-0.5"
                      >
                        <Phone className="size-3" />
                        {activeEntry.customer.phone}
                      </a>
                    )}
                  </div>
                  {canEdit && onEditOrder && (
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => onEditOrder(activeEntry.order)}
                    >
                      <Pencil className="size-3" />
                      {a.common.edit}
                    </Button>
                  )}
                </div>

                {/* Location card */}
                <div className="rounded-lg border bg-muted/40 p-2.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <MapPin className="size-3.5 text-raven-red shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">
                          {activeEntry.loc.city || "—"}
                        </div>
                        {activeEntry.loc.address && (
                          <div className="text-muted-foreground break-words">
                            {activeEntry.loc.address}
                          </div>
                        )}
                        {activeEntry.loc.label &&
                          activeEntry.loc.label !== activeEntry.loc.address && (
                            <div className="text-[11px] text-muted-foreground italic">
                              {activeEntry.loc.label}
                            </div>
                          )}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] shrink-0">
                      {activeEntry.order.channel === "store"
                        ? a.orders.inStorePickup
                        : activeEntry.loc.isPinned
                          ? a.orders.exactPin
                          : a.orders.estimatedPin}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-border/60 text-[11px] text-muted-foreground">
                    <button
                      type="button"
                      onClick={() =>
                        void copyCoords(activeEntry.loc.lat, activeEntry.loc.lng)
                      }
                      title={a.orders.copyCoords}
                      className="inline-flex items-center gap-1 font-mono hover:text-foreground cursor-pointer"
                      dir="ltr"
                    >
                      <span>{formatCoords(activeEntry.loc.lat, activeEntry.loc.lng)}</span>
                      <Copy className="size-3" />
                    </button>
                    {nearest && Number.isFinite(nearest.km) && (
                      <span className="tabular-nums">
                        {nearest.km < 1
                          ? `${Math.round(nearest.km * 1000)} m`
                          : `${nearest.km.toFixed(1)} km`}{" "}
                        {a.orders.distanceFromStore}
                      </span>
                    )}
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted-foreground">
                    {a.orders.items}
                  </div>
                  <ul className="rounded-lg border divide-y">
                    {activeEntry.order.items.map((item, idx) => (
                      <li
                        key={`${item.slug}-${item.size}-${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`${href("/admin/products/view/")}?slug=${encodeURIComponent(item.slug)}`}
                            className="font-semibold hover:underline truncate block"
                          >
                            {item.name}
                          </Link>
                          <div className="text-[10px] text-muted-foreground tabular-nums">
                            EU {fmtSize(item.size)} × {item.qty}
                          </div>
                        </div>
                        <span className="font-bold tabular-nums whitespace-nowrap">
                          {price(item.price * item.qty)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Totals */}
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{a.orders.subtotal}</span>
                    <span className="tabular-nums font-medium text-foreground">
                      {price(orderSubtotal(activeEntry.order))}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>{a.orders.deliveryFee}</span>
                    <span className="tabular-nums font-medium text-foreground">
                      {price(activeEntry.order.deliveryFee)}
                    </span>
                  </div>
                  {activeEntry.order.discount > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>{a.orders.discount}</span>
                      <span className="tabular-nums font-medium text-foreground">
                        − {price(activeEntry.order.discount)}
                      </span>
                    </div>
                  )}
                  <Separator className="my-1" />
                  <div className="flex justify-between text-sm font-extrabold">
                    <span>{a.orders.total}</span>
                    <span className="tabular-nums">{price(orderTotal(activeEntry.order))}</span>
                  </div>
                </div>

                {activeEntry.order.note && (
                  <p className="rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                    {activeEntry.order.note}
                  </p>
                )}

                {/* External Map Links */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <a
                        href={googleMapsUrl(activeEntry.loc.lat, activeEntry.loc.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                  >
                    <ExternalLink data-icon="inline-start" className="rtl:-scale-x-100" />
                    {a.orders.openGoogleMaps}
                  </Button>
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <a
                        href={googleMapsDirectionsUrl(
                          activeEntry.loc.lat,
                          activeEntry.loc.lng,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                  >
                    <Navigation data-icon="inline-start" />
                    {a.orders.directions}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-10 text-center text-xs text-muted-foreground">
                {a.orders.selectPinHint}
              </CardContent>
            </Card>
          )}

          {/* Compact scrollable order pins list */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b py-2.5 px-3.5">
              <div className="flex items-center justify-between text-xs">
                <CardTitle className="text-xs font-semibold">{a.nav.orders}</CardTitle>
                <span className="text-muted-foreground tabular-nums">
                  {formatNumber(visibleEntries.length)}
                </span>
              </div>
            </CardHeader>
            <div className="max-h-[250px] overflow-y-auto divide-y">
              {visibleEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  {a.common.noResults}
                </div>
              ) : (
                visibleEntries.map(({ order, customer, loc }) => {
                  const selected = activeEntry?.order.id === order.id;
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => onSelectOrder(order.id)}
                      className={cn(
                        "w-full px-3.5 py-2.5 text-start flex items-center justify-between gap-2 transition-colors cursor-pointer",
                        selected ? "bg-primary/5" : "hover:bg-muted/50",
                      )}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className="size-2 rounded-full shrink-0"
                          style={{ backgroundColor: STATUS_HEX[order.status] }}
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-mono font-bold">#{order.number}</span>
                            <span className="font-medium truncate">
                              {customer?.name ?? a.customers.unknown}
                            </span>
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {[loc.city, loc.address].filter(Boolean).join(" · ") || "—"}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-bold tabular-nums whitespace-nowrap">
                        {price(orderTotal(order))}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
