import type { Choice, Drill } from "@/lib/practice/flight/pattern/drill";
import { finish, view } from "@/lib/practice/flight/pattern/drill";

export type Reading = ReturnType<typeof view>;
export const names: Record<Choice, string> = {
  enter: "Right bank", left: "Left bank", complete: "Finish turn", descend: "Descend", ten: "10 s", five: "5 s",
  one: "1 s", half: "0.5 s", flare: "Flare", go: "Go around", climb: "Keep pull", release: "Center yoke",
};
export const key = "min-h-[44px] min-w-[44px] rounded-md border border-border-strong bg-surface-2 px-2 py-1 text-sm font-medium text-text hover:border-text-dim focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-bright aria-pressed:border-[#71cdd2] aria-pressed:bg-[#153438] aria-pressed:text-[#acf2ff]";
export const primary = "min-h-[44px] rounded-md bg-accent-bright px-3 py-1 text-sm font-semibold text-bg hover:bg-[#ffd27a] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-bright";
export const caption = "font-mono text-xs tracking-wide text-text-dim uppercase";
export const note = "text-sm leading-relaxed text-text-dim";
export const bearing = (d: number) => String(Math.round(d) % 360).padStart(3, "0") + "°";
export const height = (m: number) => m > 0 && m < 0.1 ? "<0.1 m" : m.toFixed(m < 100 ? 1 : 0) + " m";
export function stamp(sec: number) {
  const tenths = Math.round(sec * 10);
  return String(Math.floor(tenths / 600)).padStart(2, "0") + ":" +
    String(Math.floor(tenths % 600 / 10)).padStart(2, "0") + (tenths % 10 ? "." + tenths % 10 : "");
}
export function status(d: Drill) {
  const { end, going, route } = d.plane;
  switch (finish(d)) {
    case "intersection": return end?.reason ? "Contact · Transfer withheld" : "First contact on 27";
    case "unsupported": return "Model limit";
    case "boundary": return "Exercise paused at its limit";
    case "climbing": return "Climbing away";
    case "unresolved": return "Climb unresolved";
  }
  if (going) return "Go-around underway";
  if (route.leg === "downwind") return d.plane.flight.air.positionM[1] > 0 ? "Right downwind" : "Left downwind";
  if (route.leg === "base") return "Base";
  if (route.leg === "final") return "Final";
  return Math.abs(d.plane.flight.air.bankDeg) > 5 ? "In the turn" : "Joining";
}
