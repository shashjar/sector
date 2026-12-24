import { maneuvers } from "@/lib/practice/maneuvers";
import type { Command, View } from "@/lib/practice/flight/airwork";
import type { FlightControls } from "../FlightRoom";

export type Controls = FlightControls<View, Command>;
export const climb = maneuvers.find(card => card.id === "climb")!;
export const source = climb.sources[0];
export const key = "min-h-[44px] min-w-[44px] rounded-md border border-border-strong bg-surface-2 px-2 py-1 text-sm font-medium hover:border-text-dim disabled:text-text-dim aria-pressed:border-accent aria-pressed:bg-accent-wash aria-pressed:text-accent-bright";
export const primary = "min-h-[44px] rounded-md bg-accent-bright px-3 py-1 text-sm font-semibold text-bg hover:bg-[#ffcd68] disabled:bg-border-strong disabled:text-text-dim";
export const caption = "font-mono text-xs uppercase text-text-dim";
export const heading = "font-medium tracking-tight text-[#edf3f8]";
export const seconds = (tick: number) => Number((tick / 20).toFixed(2)) + " s";
export const bearing = (d: number) => String(Math.round(d) % 360).padStart(3, "0") + "°";
export const feet = (ft: number) => Math.round(ft).toLocaleString("en-US");
export function signed(n: number, places = 0) {
  const value = Number(n.toFixed(places));
  return (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value).toFixed(places);
}
