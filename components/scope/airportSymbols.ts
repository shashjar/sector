import type { FlightCategory } from "@/lib/metar";

import type { TargetImage } from "./trafficIcon";

// The same 28px paths draw the WebGL sprites and the key. Keep the middle
// open for a receiver badge. An unmarked circle means no current category.
export const AIRPORT_SYMBOLS = {
  VFR: {
    color: "#3fb950",
    path: "M21.5 14a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0Z M3 14h3.5 M21.5 14H25",
    label: "Visual",
  },
  MVFR: {
    color: "#58a6ff",
    path: "M9 7h10q2 0 2 2v10q0 2-2 2H9q-2 0-2-2V9q0-2 2-2Z",
    label: "Marginal visual",
  },
  IFR: {
    color: "#f85149",
    path: "M14 4.5L23.5 14 14 23.5 4.5 14Z",
    label: "Instrument",
  },
  LIFR: {
    color: "#d2a8ff",
    path: "M4 8h20L14 24Z",
    label: "Low instrument",
  },
} satisfies Record<Exclude<FlightCategory, "UNKNOWN">, { color: string; path: string; label: string }>;

export const AIRPORT_RING = "#c8d3dd";

export function buildAirportIcons(): TargetImage[] {
  return Object.entries(AIRPORT_SYMBOLS).flatMap(([category, { path, color }]) =>
    [false, true].map((towered) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 56;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(2, 2);
      const outline = new Path2D(path);
      ctx.lineJoin = ctx.lineCap = "round";
      const weight = towered ? 2.25 : 1.75;
      ctx.strokeStyle = "#070a0e";
      ctx.lineWidth = weight + 2.5;
      ctx.stroke(outline);
      ctx.strokeStyle = color;
      ctx.lineWidth = weight;
      ctx.stroke(outline);
      return {
        id: `airport-${category}${towered ? "-tower" : ""}`,
        pixelRatio: 2,
        data: ctx.getImageData(0, 0, canvas.width, canvas.height),
      };
    }),
  );
}
