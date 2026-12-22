import { useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { extensionEnd, type Extension } from "@/lib/mapGuides";

export function useAirportGuides(mapRef: React.RefObject<MapRef | null>) {
  const [centerline, setCenterline] = useState<Extension | null>(null);

  function showCenterline(guide: Extension) {
    setCenterline(guide);
    const map = mapRef.current;
    if (!map) return;
    const { clientHeight, clientWidth } = map.getContainer();
    // On phones the search, layer controls and receiver status occupy three
    // rows above the map, while the clear button sits above the chart key.
    const side = Math.min(110, clientWidth * 0.22);
    const padding = {
      top: Math.min(clientWidth < 740 ? 150 : 110, clientHeight * 0.33),
      bottom: Math.min(clientWidth < 440 ? 125 : 90, clientHeight * 0.27),
      left: side, right: side,
    };
    map.fitBounds([guide.origin, extensionEnd(guide)], {
      padding, maxZoom: 12, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400,
    });
  }

  return { centerline, showCenterline, clear: () => setCenterline(null) };
}

export type AirportGuides = ReturnType<typeof useAirportGuides>;
