import React, { useEffect, useMemo, useRef } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import type { GeocodedPlace } from "../services/locationService";
import type { PropertyListing } from "../types/property";

export type MapBasemapStyle = "streets" | "satellite";

export interface TenantDiscoveryMapWebViewProps {
  listings: PropertyListing[];
  selectedPropertyId: string | null;
  inspectedLocation?: GeocodedPlace | null;
  mapStyle?: MapBasemapStyle;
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

export const TenantDiscoveryMapWebView: React.FC<
  TenantDiscoveryMapWebViewProps
> = ({
  listings,
  selectedPropertyId,
  inspectedLocation = null,
  mapStyle = "streets",
  onSelectProperty,
  onMapCoordinateTap,
}) => {
  const webViewRef = useRef<WebView>(null);

  const initialHtml = useMemo(
    () => `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <style>
      html, body, #map { height: 100%; width: 100%; margin: 0; padding: 0; background: #EAE7DF; }
      .leaflet-control-attribution { font-size: 9px; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
      var map = L.map('map', { zoomControl: true }).setView([0.3476, 32.5825], 12);
      var currentTile = null;
      var propertyGroup = L.layerGroup().addTo(map);
      var probeGroup = L.layerGroup().addTo(map);

      function setBasemap(style) {
        if (currentTile) {
          map.removeLayer(currentTile);
        }
        var url = style === 'satellite'
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        var switched = false;
        currentTile = L.tileLayer(url, {
          maxZoom: 19,
          attribution: style === 'satellite' ? '© Esri' : '© OpenStreetMap'
        });
        if (style !== 'satellite') {
          currentTile.on('tileerror', function() {
            if (switched) return;
            switched = true;
            currentTile.setUrl('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png');
          });
        }
        currentTile.addTo(map);
      }

      setBasemap('streets');

      map.on('click', function(e) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'tapMap',
            latitude: Number(e.latlng.lat.toFixed(6)),
            longitude: Number(e.latlng.lng.toFixed(6))
          }));
        }
      });

      window.__updateMapState = function(payload) {
        if (payload.mapStyle) {
          setBasemap(payload.mapStyle);
        }

        propertyGroup.clearLayers();
        probeGroup.clearLayers();

        var coords = [];
        var selectedCoord = null;

        (payload.pins || []).forEach(function(pin) {
          coords.push([pin.lat, pin.lng]);
          if (pin.selected) selectedCoord = [pin.lat, pin.lng];
          var bg = pin.selected ? '#0F5132' : '#FFFFFF';
          var fg = pin.selected ? '#FFFFFF' : '#0F172A';
          var border = pin.selected ? '#FFFFFF' : '#0F5132';
          var icon = L.divIcon({
            className: 'nyumba-price-pin',
            html: '<div style="display:inline-flex;align-items:center;justify-content:center;padding:5px 10px;border-radius:9999px;background:' + bg + ';color:' + fg + ';border:2px solid ' + border + ';font-family:monospace;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(15,23,42,0.3);">' + pin.label + '</div>',
            iconSize: [64, 28],
            iconAnchor: [32, 14]
          });
          var marker = L.marker([pin.lat, pin.lng], { icon: icon, zIndexOffset: pin.selected ? 600 : 100 }).addTo(propertyGroup);
          marker.on('click', function(e) {
            L.DomEvent.stopPropagation(e);
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'selectProperty', propertyId: pin.id }));
            }
          });
        });

        if (payload.inspected) {
          var probeIcon = L.divIcon({
            className: 'nyumba-probe',
            html: '<div style="width:26px;height:26px;border-radius:9999px;background:rgba(217,119,6,0.28);border:2px solid #D97706;display:flex;align-items:center;justify-content:center;"><div style="width:10px;height:10px;border-radius:9999px;background:#D97706;border:2px solid #FFFFFF;"></div></div>',
            iconSize: [26, 26],
            iconAnchor: [13, 13]
          });
          L.marker([payload.inspected.latitude, payload.inspected.longitude], { icon: probeIcon, zIndexOffset: 500 }).addTo(probeGroup);
          map.flyTo([payload.inspected.latitude, payload.inspected.longitude], Math.max(map.getZoom(), 14), { duration: 0.5 });
        } else if (selectedCoord) {
          map.panTo(selectedCoord, { animate: true });
        } else if (coords.length === 1) {
          map.setView(coords[0], 14);
        } else if (coords.length > 1) {
          map.fitBounds(L.latLngBounds(coords), { padding: [48, 48], maxZoom: 14 });
        }
        setTimeout(function() { map.invalidateSize(); }, 80);
      };
    </script>
  </body>
</html>`,
    []
  );

  const statePayload = useMemo(
    () => ({
      mapStyle,
      pins: listings.map((item) => ({
        id: item.id,
        lat: item.location.latitude,
        lng: item.location.longitude,
        label: formatCompactUgx(item.priceUgx),
        selected: item.id === selectedPropertyId,
      })),
      inspected: inspectedLocation
        ? {
            latitude: inspectedLocation.latitude,
            longitude: inspectedLocation.longitude,
          }
        : null,
    }),
    [listings, selectedPropertyId, inspectedLocation, mapStyle]
  );

  useEffect(() => {
    const serialized = JSON.stringify(statePayload);
    webViewRef.current?.injectJavaScript(
      `window.__updateMapState && window.__updateMapState(${serialized}); true;`
    );
  }, [statePayload]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data);
      if (parsed?.type === "selectProperty") {
        onSelectProperty(
          typeof parsed.propertyId === "string" ? parsed.propertyId : null
        );
      } else if (
        parsed?.type === "tapMap" &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number"
      ) {
        onSelectProperty(null);
        onMapCoordinateTap?.({
          latitude: parsed.latitude,
          longitude: parsed.longitude,
        });
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View className="flex-1 bg-[#EAE7DF]">
      <WebView
        ref={webViewRef}
        source={{ html: initialHtml }}
        onLoadEnd={() => {
          const serialized = JSON.stringify(statePayload);
          webViewRef.current?.injectJavaScript(
            `window.__updateMapState && window.__updateMapState(${serialized}); true;`
          );
        }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={["*"]}
        className="flex-1"
      />
    </View>
  );
};
