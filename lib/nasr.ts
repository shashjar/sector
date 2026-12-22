import chart from "@/public/data/chart/manifest.json";
import frequencies from "@/public/data/frequencies.meta.json";
import nextChart from "@/public/data/next/chart/manifest.json";
import nextFrequencies from "@/public/data/next/frequencies.meta.json";

function snapshot(base: string, overlay: typeof chart, services: typeof frequencies) {
  // Sector uses the same 09:01 UTC switch as the US procedure index.
  // Individual changes and local schedules can take effect separately.
  return {
    base, chart: overlay, frequencies: services,
    start: Date.parse(overlay.effectiveDate + "T09:01:00Z"),
    end: Date.parse(overlay.nextEffectiveDate + "T09:01:00Z"),
  };
}

export const primary = snapshot("/data", chart, frequencies);
export const upcoming = snapshot("/data/next", nextChart, nextFrequencies);
export type NasrCycle = typeof primary;

export function nasrAt(time: number) {
  return time >= upcoming.start ? upcoming : primary;
}

export function cycleWarning(cycle: NasrCycle, now: number) {
  if (!now) return null;
  if (now < cycle.start) return "Before cycle";
  return now >= cycle.end ? "Past cycle" : null;
}
