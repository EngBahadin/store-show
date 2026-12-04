"use client";

import "leaflet/dist/leaflet.css";

import type L from "leaflet";
import {
  ChevronDown,
  Copy,
  Crosshair,
  ExternalLink,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Pencil,
  Phone,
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
import { cn } from "@/lib/utils";

const TILE_LIGHT = "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
const TILE_ATTR =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>';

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

function buildOrderPinHtml(orderNumber: number, status: OrderStatus, selected: boolean) {
  const color = STATUS_HEX[status];
  const bg = selected ? "#E01B24" : "#0A0A0A";
  const ring = selected ? "0 0 0 4px rgba(224,27,36,0.28), 0 6px 18px rgba(0,0,0,0.35)" : "0 3px 10px rgba(0,0,0,0.28)";
  const scale = selected ? "transform: scale(1.12);" : "";
  return `
    <div style="display:flex;flex-direction:column;align-items:center;${scale}transition:transform 140ms ease;pointer-events:auto;">
      <div style="display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:9999px;background:${bg};color:#ffffff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:800;line-height:1;white-space:nowrap;border:2px solid #ffffff;box-shadow:${ring};">
        <span style="width:7px;height:7px;border-radius:9999px;background:${color};flex-shrink:0;"></span>
        <span>#${orderNumber}</span>
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></div>
    </div>
  `;
}

function buildBranchPinHtml(name: string) {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
      <div style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;background:#ffffff;color:#0A0A0A;font-size:10px;font-weight:800;line-height:1;white-space:nowrap;border:2px solid #E01B24;box-shadow:0 3px 10px rgba(0,0,0,0.22);">
        <span style="width:7px;height:7px;border-radius:2px;background:#E01B24;flex-shrink:0;"></span>
        <span>RAVEN · ${escapeHtml(name)}</span>
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #E01B24;margin-top:-1px;"></div>
    </div>
  `;
}

function buildDraggablePinHtml() {
  return `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div style="width:30px;height:30px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#E01B24;border:3px solid #ffffff;box-shadow:0 4px 14px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
        <div style="width:9px;height:9px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div>
      </div>
    </div>
  `;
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

  const [coordInput, setCoordInput] = useState("");
  const [locating, setLocating] = useState(false);

  // Mount Leaflet map once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let cancelled = false;
    let observer: ResizeObserver | null = null;

    void import("leaflet").then((leafletMod) => {
      if (cancelled || !hostRef.current) return;
      const Leaf = leafletMod.default ?? leafletMod;

      const initial = latestValueRef.current;
      const map = Leaf.map(hostRef.current, {
        center: [initial.lat, initial.lng],
        zoom: 13,
        zoomControl: true,
        attributionControl: true,
      });

      const tile = Leaf.tileLayer(isDark ? TILE_DARK : TILE_LIGHT, {
        attribution: TILE_ATTR,
        maxZoom: 19,
        subdomains: "abcd",
      }).addTo(map);

      const icon = Leaf.divIcon({
        className: "leaflet-div-icon",
        html: buildDraggablePinHtml(),
        iconSize: [30, 38],
        iconAnchor: [15, 36],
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
        const lat = Math.round(ev.latlng.lat * 100000) / 100000;
        const lng = Math.round(ev.latlng.lng * 100000) / 100000;
        marker.setLatLng([lat, lng]);
        latestOnChangeRef.current({
          ...latestValueRef.current,
          lat,
          lng,
        });
      });

      mapRef.current = map;
      markerRef.current = marker;
      tileRef.current = tile;

      // Ensure dialog transitions don't leave partially rendered tiles
      requestAnimationFrame(() => map.invalidateSize());
      setTimeout(() => map.invalidateSize(), 200);

      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(hostRef.current);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        tileRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap tile theme smoothly when dark/light mode changes
  useEffect(() => {
    if (!tileRef.current) return;
    tileRef.current.setUrl(isDark ? TILE_DARK : TILE_LIGHT);
  }, [isDark]);

  // Keep marker & viewport synced when coordinates change externally (preset / customer / paste)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const current = marker.getLatLng();
    const changed =
      Math.abs(current.lat - value.lat) > 0.00001 ||
      Math.abs(current.lng - value.lng) > 0.00001;

    if (changed) {
      marker.setLatLng([value.lat, value.lng]);
      map.panTo([value.lat, value.lng], { animate: true, duration: 0.35 });
    }
  }, [value.lat, value.lng]);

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
      <div className="raven-leaflet-host relative h-[230px] w-full overflow-hidden rounded-lg border bg-muted">
        <div ref={hostRef} dir="ltr" className="h-full w-full" />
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
  const { a, locale, href, price, size: fmtSize } = useAdminI18n();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [cityFilter, setCityFilter] = useState<string>("all");
  const [showBranches, setShowBranches] = useState(true);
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

  const visibleEntries = useMemo(() => {
    if (cityFilter === "all") return entries;
    return entries.filter((e) => e.loc.city === cityFilter);
  }, [entries, cityFilter]);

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

    void import("leaflet").then((leafletMod) => {
      if (cancelled || !hostRef.current) return;
      const Leaf = leafletMod.default ?? leafletMod;
      leafletRef.current = Leaf;

      const map = Leaf.map(hostRef.current, {
        center: [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
        zoom: 12,
        zoomControl: true,
        attributionControl: true,
      });

      const tile = Leaf.tileLayer(isDark ? TILE_DARK : TILE_LIGHT, {
        attribution: TILE_ATTR,
        maxZoom: 19,
        subdomains: "abcd",
      }).addTo(map);

      const branchLayer = Leaf.layerGroup().addTo(map);
      const orderLayer = Leaf.layerGroup().addTo(map);

      mapRef.current = map;
      tileRef.current = tile;
      branchLayerRef.current = branchLayer;
      orderLayerRef.current = orderLayer;
      setMapReady(true);

      requestAnimationFrame(() => map.invalidateSize());
      setTimeout(() => map.invalidateSize(), 200);

      observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(hostRef.current);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileRef.current = null;
        orderLayerRef.current = null;
        branchLayerRef.current = null;
        setMapReady(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap map tiles when theme changes
  useEffect(() => {
    if (!tileRef.current) return;
    tileRef.current.setUrl(isDark ? TILE_DARK : TILE_LIGHT);
  }, [isDark]);

  // Render RAVEN branch markers
  useEffect(() => {
    const Leaf = leafletRef.current;
    const layer = branchLayerRef.current;
    if (!mapReady || !Leaf || !layer) return;

    layer.clearLayers();
    if (!showBranches) return;

    for (const bc of BRANCH_COORDINATES) {
      const label = branchLabel(bc.id, bc.id, locale);
      const shortName = bc.id === "ashti" ? "Ashti" : "Bazaar";
      const marker = Leaf.marker([bc.lat, bc.lng], {
        zIndexOffset: 200,
        icon: Leaf.divIcon({
          className: "leaflet-div-icon",
          html: buildBranchPinHtml(shortName),
          iconSize: [110, 30],
          iconAnchor: [55, 28],
        }),
      });
      marker.bindTooltip(label, { direction: "top", offset: [0, -24] });
      marker.addTo(layer);
    }
  }, [mapReady, showBranches, locale]);

  // Render order pins
  useEffect(() => {
    const Leaf = leafletRef.current;
    const layer = orderLayerRef.current;
    if (!mapReady || !Leaf || !layer) return;

    layer.clearLayers();
    const activeId = activeEntry?.order.id ?? null;

    for (const { order, loc } of visibleEntries) {
      const isSelected = order.id === activeId;
      const marker = Leaf.marker([loc.lat, loc.lng], {
        zIndexOffset: isSelected ? 1000 : 100,
        icon: Leaf.divIcon({
          className: "leaflet-div-icon",
          html: buildOrderPinHtml(order.number, order.status, isSelected),
          iconSize: [74, 30],
          iconAnchor: [37, 29],
        }),
      });

      marker.on("click", () => {
        onSelectRef.current(order.id);
      });
      marker.addTo(layer);
    }
  }, [mapReady, visibleEntries, activeEntry?.order.id]);

  // Fly to explicitly selected order (e.g. from clicking a row's "Show on map" or clicking a list item)
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !selectedOrderId) return;
    const entry = entries.find((e) => e.order.id === selectedOrderId);
    if (!entry) return;
    map.flyTo([entry.loc.lat, entry.loc.lng], Math.max(map.getZoom(), 14), {
      duration: 0.45,
    });
  }, [mapReady, selectedOrderId, entries]);

  // Fit bounds on initial mount, city filter change, or explicit "Fit all" click
  useEffect(() => {
    const map = mapRef.current;
    const Leaf = leafletRef.current;
    if (!mapReady || !map || !Leaf) return;
    if (selectedOrderId && fitVersion === 0) return;

    const points: [number, number][] = visibleEntries.map((e) => [e.loc.lat, e.loc.lng]);
    if (points.length === 0) {
      map.setView([DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 12);
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
      return;
    }
    const bounds = Leaf.latLngBounds(points);
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14, animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, cityFilter, fitVersion]);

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
            value={cityFilter}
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
          <div className="raven-leaflet-host relative h-[440px] lg:h-[600px] w-full overflow-hidden rounded-xl border bg-muted shadow-xs">
            <div ref={hostRef} dir="ltr" className="h-full w-full" />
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
