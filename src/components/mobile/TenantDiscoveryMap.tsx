import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { GeocodedPlace } from "../../services/locationService";
import type { PropertyListing } from "../../types/sprint2";

export type MapBasemapStyle = "streets" | "satellite";

interface TenantDiscoveryMapProps {
  listings: PropertyListing[];
  selectedPropertyId: string | null;
  inspectedLocation?: GeocodedPlace | null;
  mapStyle?: MapBasemapStyle;
  fitAllTrigger?: number;
  onSelectProperty: (propertyId: string | null) => void;
  onMapCoordinateTap?: (coords: { latitude: number; longitude: number }) => void;
}

function formatCompactUgx(priceUgx: number): string {
  if (priceUgx >= 1_000_000) {
    const millions = priceUgx / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M`;
  }
  return `${Math.round(priceUgx / 1_000)}K`;
}

function createPricePinIcon(priceUgx: number, isSelected: boolean): L.DivIcon {
  const label = formatCompactUgx(priceUgx);
  const bg = isSelected ? "#0F5132" : "#FFFFFF";
  const fg = isSelected ? "#FFFFFF" : "#0F172A";
  const border = isSelected ? "#FFFFFF" : "#0F5132";
  const scale = isSelected ? "transform:scale(1.1);" : "";
  return L.divIcon({
    className: "nyumba-price-pin",
    html: `<div style="display:inline-flex;align-items:center;justify-content:center;padding:5px 10px;border-radius:9999px;background:${bg};color:${fg};border:2px solid ${border};font-family:ui-monospace,monospace;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 4px 14px rgba(15,23,42,0.32);cursor:pointer;${scale}">${label}</div>`,
    iconSize: [64, 28],
    iconAnchor: [32, 14],
  });
}

function createLocationInspectorIcon(): L.DivIcon {
  return L.divIcon({
    className: "nyumba-location-probe",
    html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
      <span style="position:absolute;width:28px;height:28px;border-radius:9999px;background:rgba(217,119,6,0.28);border:2px solid rgba(217,119,6,0.75);"></span>
      <span style="position:relative;width:12px;height:12px;border-radius:9999px;background:#D97706;border:2.5px solid #FFFFFF;box-shadow:0 2px 8px rgba(15,23,42,0.45);"></span>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export const TenantDiscoveryMap: React.FC<TenantDiscoveryMapProps> = ({
  listings,
  selectedPropertyId,
  inspectedLocation = null,
  mapStyle = "streets",
  fitAllTrigger = 0,
  onSelectProperty,
  onMapCoordinateTap,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const propertyLayerRef = useRef<L.LayerGroup | null>(null);
  const locationLayerRef = useRef<L.LayerGroup | null>(null);

  const onSelectRef = useRef(onSelectProperty);
  onSelectRef.current = onSelectProperty;

  const onTapRef = useRef(onMapCoordinateTap);
  onTapRef.current = onMapCoordinateTap;

  // Initialize Leaflet map + ResizeObserver so container never renders 0px or blank tiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [0.3476, 32.5825],
      zoom: 12,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const propertyGroup = L.layerGroup().addTo(map);
    const locationGroup = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      onSelectRef.current(null);
      onTapRef.current?.({
        latitude: Number(e.latlng.lat.toFixed(6)),
        longitude: Number(e.latlng.lng.toFixed(6)),
      });
    });

    mapRef.current = map;
    propertyLayerRef.current = propertyGroup;
    locationLayerRef.current = locationGroup;

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && wrapperRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      resizeObserver.observe(wrapperRef.current);
    }

    const timer1 = window.setTimeout(() => map.invalidateSize({ pan: false }), 60);
    const timer2 = window.setTimeout(() => map.invalidateSize({ pan: false }), 280);

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      propertyLayerRef.current = null;
      locationLayerRef.current = null;
    };
  }, []);

  // Switch tile basemap cleanly + auto-fallback if primary OSM CDN stalls
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const primaryUrl =
      mapStyle === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    const attribution =
      mapStyle === "satellite"
        ? "&copy; Esri"
        : "&copy; OpenStreetMap contributors";

    let switchedFallback = false;
    const layer = L.tileLayer(primaryUrl, {
      maxZoom: 19,
      attribution,
      crossOrigin: true,
    });

    if (mapStyle === "streets") {
      layer.on("tileerror", () => {
        if (switchedFallback || !mapRef.current) return;
        switchedFallback = true;
        layer.setUrl(
          "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        );
      });
    }

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [mapStyle]);

  // Render property price pins
  useEffect(() => {
    const map = mapRef.current;
    const group = propertyLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const coords: L.LatLngExpression[] = [];
    listings.forEach((listing) => {
      const { latitude, longitude } = listing.location;
      coords.push([latitude, longitude]);
      const isSelected = listing.id === selectedPropertyId;
      const marker = L.marker([latitude, longitude], {
        icon: createPricePinIcon(listing.priceUgx, isSelected),
        zIndexOffset: isSelected ? 600 : 100,
      }).addTo(group);

      marker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        onSelectRef.current(listing.id);
      });
    });

    if (selectedPropertyId) {
      const selected = listings.find((l) => l.id === selectedPropertyId);
      if (selected) {
        map.panTo(
          [selected.location.latitude, selected.location.longitude],
          { animate: true }
        );
      }
      return;
    }

    if (!inspectedLocation) {
      if (coords.length === 1) {
        map.setView(coords[0], 14, { animate: true });
      } else if (coords.length > 1) {
        map.fitBounds(L.latLngBounds(coords), { padding: [56, 56], maxZoom: 14 });
      } else {
        map.setView([0.3476, 32.5825], 12);
      }
    }
  }, [listings, selectedPropertyId, inspectedLocation, fitAllTrigger]);

  // Render inspected / searched / GPS location pin and fly to it
  useEffect(() => {
    const map = mapRef.current;
    const group = locationLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (!inspectedLocation) return;

    const { latitude, longitude, name, parishZone, districtLabel } =
      inspectedLocation;
    const marker = L.marker([latitude, longitude], {
      icon: createLocationInspectorIcon(),
      zIndexOffset: 500,
    }).addTo(group);

    marker.bindTooltip(
      `<div style="font-family:sans-serif;font-size:11px;font-weight:600;color:#0F172A;">
        <div>${name}</div>
        <div style="color:#475569;font-weight:500;">${parishZone} · ${districtLabel}</div>
        <div style="font-family:monospace;font-size:10px;color:#0F5132;margin-top:2px;">${latitude.toFixed(5)}, ${longitude.toFixed(5)}</div>
      </div>`,
      { direction: "top", offset: [0, -14] }
    );

    map.flyTo([latitude, longitude], Math.max(map.getZoom(), 14), {
      duration: 0.6,
    });
  }, [inspectedLocation]);

  return (
    <div
      ref={wrapperRef}
      className="relative w-full h-full min-h-[320px] bg-[#EAE7DF]"
    >
      <div
        ref={containerRef}
        data-testid="tenant-discovery-map"
        className="absolute inset-0 z-0"
      />
    </div>
  );
};
