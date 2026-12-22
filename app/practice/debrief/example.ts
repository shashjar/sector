import type { Flight } from "@/lib/practice/debrief";

// Synthetic exercise. Deliberately includes a 90-second interruption and
// a small turn away from the planned line, with no implied cause.
export const example: Flight = {
  plan: [
    { name: "Start", position: [-116.21, 38.2] },
    { name: "Bend", position: [-116.14, 38.24] },
    { name: "End", position: [-116.045, 38.215] },
  ],
  skipped: 0,
  samples: Array.from({ length: 36 }, (_, i) => {
    const t = i / 35;
    const phase = Math.min(1, t / 0.45);
    return {
      position: [
        -116.21 + t * 0.165,
        38.2 + 0.04 * phase - Math.max(0, t - 0.45) * 0.048 - 0.023 * Math.exp(-((i - 21) ** 2) / 17),
      ],
      time: Date.UTC(2025, 5, 1, 16, 0, i * 10 + (i >= 11 ? 80 : 0)),
      elevationM: 1800 + Math.sin(t * Math.PI) * 210,
    };
  }),
};
