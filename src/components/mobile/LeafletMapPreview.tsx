import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { isWithinUgandaBounds } from "../../types/sprint2";

interface LeafletMapPreviewProps {
  latitude: number;
  longitude: number;
  readOnly?: boolean;
  heightClassName?: string;
  onSelectCoordinates?: (coords: { latitude: number; longitude: number }) => void;
}

const PIN_ICON = L.divIcon({
  className: "nyumba-custom-pin",
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0F5132;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#D97706;"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

export const LeafletMapPreview: React.FC<LeafletMapPreviewProps> = ({
  latitude,
  longitude,
  readOnly = false,
  heightClassName = "h-[210px]",
  onSelectCoordinates,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const callbackRef = useRef(onSelectCoordinates);
  callbackRef.current = onSelectCoordinates;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [latitude, longitude],
      zoom: 14,
      zoomControl: true,
    });

    let switchedFallback = false;
    const tileLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
      crossOrigin: true,
    });
    tileLayer.on("tileerror", () => {
      if (switchedFallback) return;
      switchedFallback = true;
      tileLayer.setUrl(
        "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
      );
    });
    tileLayer.addTo(map);

    const marker = L.marker([latitude, longitude], {
      icon: PIN_ICON,
      draggable: !readOnly,
    }).addTo(map);

    if (!readOnly) {
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        callbackRef.current?.({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });

      map.on("click", (event: L.LeafletMouseEvent) => {
        marker.setLatLng(event.latlng);
        callbackRef.current?.({
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6)),
        });
      });
    }

    mapRef.current = map;
    markerRef.current = marker;

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && wrapperRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ pan: false });
      });
      resizeObserver.observe(wrapperRef.current);
    }

    const resizeTimer1 = window.setTimeout(() => map.invalidateSize({ pan: false }), 80);
    const resizeTimer2 = window.setTimeout(() => map.invalidateSize({ pan: false }), 260);

    return () => {
      window.clearTimeout(resizeTimer1);
      window.clearTimeout(resizeTimer2);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once; subsequent lat/lng updates sync via second effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const current = marker.getLatLng();
    if (
      Math.abs(current.lat - latitude) > 0.00001 ||
      Math.abs(current.lng - longitude) > 0.00001
    ) {
      marker.setLatLng([latitude, longitude]);
      map.setView([latitude, longitude], Math.max(map.getZoom(), 14), {
        animate: true,
      });
    }
  }, [latitude, longitude]);

  const inUganda = isWithinUgandaBounds(latitude, longitude);

  return (
    <div className="rounded-2xl overflow-hidden border border-[#E6E4DD] bg-[#F7F6F2]">
      <div ref={wrapperRef} className={`relative w-full ${heightClassName}`}>
        <div
          ref={containerRef}
          data-testid="leaflet-map-container"
          className="absolute inset-0 z-0"
        />
      </div>
      <div className="px-3.5 py-2.5 bg-white border-t border-[#E6E4DD] flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#475569]">
          {readOnly
            ? "Verified neighbourhood pin"
            : inUganda
              ? "Tap map or drag pin"
              : "Outside Uganda bounds"}
        </span>
        <span
          className={`text-[11px] font-mono font-semibold tabular-nums ${
            inUganda ? "text-[#0F5132]" : "text-[#B91C1C]"
          }`}
        >
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
      </div>
    </div>
  );
};
