import React, { useEffect, useMemo, useRef } from "react";
import { Text, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

export interface LeafletMapPickerWebViewProps {
  latitude: number;
  longitude: number;
  readOnly?: boolean;
  onSelectCoordinates?: (coords: { latitude: number; longitude: number }) => void;
}

export const LeafletMapPickerWebView: React.FC<
  LeafletMapPickerWebViewProps
> = ({ latitude, longitude, readOnly = false, onSelectCoordinates }) => {
  const webViewRef = useRef<WebView>(null);

  const htmlContent = useMemo(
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
      var map = L.map('map', { zoomControl: true }).setView([${latitude}, ${longitude}], 14);
      var switched = false;
      var tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
      });
      tileLayer.on('tileerror', function() {
        if (switched) return;
        switched = true;
        tileLayer.setUrl('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png');
      });
      tileLayer.addTo(map);

      var marker = L.marker([${latitude}, ${longitude}], { draggable: ${readOnly ? "false" : "true"} }).addTo(map);

      if (${readOnly ? "false" : "true"}) {
        function emitCoords(lat, lng) {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              latitude: Number(lat.toFixed(6)),
              longitude: Number(lng.toFixed(6))
            }));
          }
        }

        marker.on('dragend', function(e) {
          var pos = e.target.getLatLng();
          emitCoords(pos.lat, pos.lng);
        });

        map.on('click', function(e) {
          marker.setLatLng(e.latlng);
          emitCoords(e.latlng.lat, e.latlng.lng);
        });
      }

      window.__syncPin = function(lat, lng) {
        marker.setLatLng([lat, lng]);
        map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
        setTimeout(function() { map.invalidateSize(); }, 80);
      };

      setTimeout(function() { map.invalidateSize(); }, 100);
    </script>
  </body>
</html>`,
    [readOnly]
  );

  useEffect(() => {
    webViewRef.current?.injectJavaScript(
      `window.__syncPin && window.__syncPin(${latitude}, ${longitude}); true;`
    );
  }, [latitude, longitude]);

  const handleMessage = (event: WebViewMessageEvent) => {
    if (readOnly || !onSelectCoordinates) return;
    try {
      const parsed = JSON.parse(event.nativeEvent.data);
      if (
        typeof parsed?.latitude === "number" &&
        typeof parsed?.longitude === "number"
      ) {
        onSelectCoordinates({
          latitude: parsed.latitude,
          longitude: parsed.longitude,
        });
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View className="rounded-2xl overflow-hidden border border-[#E6E4DD] bg-[#F7F6F2]">
      <View className={readOnly ? "h-[200px] w-full" : "h-[250px] w-full"}>
        <WebView
          ref={webViewRef}
          source={{ html: htmlContent }}
          onLoadEnd={() => {
            webViewRef.current?.injectJavaScript(
              `window.__syncPin && window.__syncPin(${latitude}, ${longitude}); true;`
            );
          }}
          onMessage={handleMessage}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={["*"]}
          className="flex-1"
        />
      </View>
      <View className="px-3.5 py-2.5 bg-white border-t border-[#E6E4DD] flex-row items-center justify-between">
        <Text className="text-[11px] text-[#475569]">
          {readOnly
            ? "Verified neighbourhood pin"
            : "Tap map or drag pin to place property"}
        </Text>
        <Text className="text-[11px] font-mono font-semibold text-[#0F5132] tabular-nums">
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </Text>
      </View>
    </View>
  );
};
