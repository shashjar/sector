import { useState } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { extensionGeometry, guideBounds, ringGeometry, type Extension, type GuideFeatures, type Rings } from "@/lib/mapGuides";

const empty: { centerline: Extension | null; rings: Rings | null; data: GuideFeatures } = {
  centerline: null, rings: null, data: { type: "FeatureCollection", features: [] },
};

export function useAirportGuides(mapRef: React.RefObject<MapRef | null>) {
  const [guides, setGuides] = useState(empty);

  function show(centerline: Extension | null, rings: Rings | null) {
    const data: GuideFeatures = {
      type: "FeatureCollection",
      features: [
        ...(rings ? ringGeometry(rings).features : []),
        ...(centerline ? extensionGeometry(centerline).features : []),
      ],
    };
    setGuides({ centerline, rings, data });
    const map = mapRef.current;
    const bounds = guideBounds(data);
    if (!map || !bounds) return;
    const { clientHeight, clientWidth } = map.getContainer();
    // On phones the search, layer controls and receiver status occupy three
    // rows above the map, while the clear button sits above the chart key.
    const side = Math.min(110, clientWidth * 0.22);
    const padding = {
      top: Math.min(clientWidth < 740 ? 150 : 110, clientHeight * 0.33),
      bottom: Math.min(clientWidth < 440 ? 125 : 90, clientHeight * 0.27),
      left: side, right: side,
    };
    map.fitBounds(bounds, {
      padding, maxZoom: 12, duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 400,
    });
  }

  // Keep both guides when studying one field. Never carry geometry across
  // airports, where its origin could be mistaken for the newly chosen field.
  return {
    ...guides,
    showCenterline: (axis: Extension) => show(axis, guides.rings?.airport === axis.airport ? guides.rings : null),
    showRings: (rings: Rings) => show(guides.centerline?.airport === rings.airport ? guides.centerline : null, rings),
    hideRings: () => show(guides.centerline, null),
    clear: () => setGuides(empty),
  };
}

export type AirportGuides = ReturnType<typeof useAirportGuides>;
