import type { Look } from "@/lib/practice/flight/projection";
import { direction } from "../outside/controls";

export type FocusView = { look: Look; magnification: number };
const button = "min-h-[44px] min-w-[44px] rounded-md px-2 text-sm text-text hover:bg-surface-2 aria-pressed:bg-[#15343c] aria-pressed:text-[#aef6ff] focus-visible:outline-2 focus-visible:outline-accent";
const sectors = [
  ["Left side", -90, 10], ["Left front", -45, 10], ["Ahead", 0, 6],
  ["Right front", 45, 10], ["Right side", 90, 10],
] as const;

// These are fixed angles relative to the airplane. No target coordinates,
// radio, alignment or assignment state are available to the aiming controls.
export function OutsideFocus({ view: { look, magnification }, change, close, stepped }: {
  view: FocusView; change: (view: FocusView) => void; close: () => void; stepped?: boolean;
}) {
  return <section aria-label="Outside study" className="bg-surface p-1 text-center text-sm">
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      <span className="font-mono text-xs text-[#aef6ff]">Study aid · {magnification}× · {direction(look)}</span>
      <div role="group" aria-label="Magnification" className="flex flex-wrap justify-center gap-1">
        {[1, 4, 16, 32].map(value => <button key={value} className={button} type="button"
          aria-pressed={magnification === value} onClick={() => change({ look, magnification: value })}>{value}×</button>)}
      </div>
      <button type="button" className={button + " border border-border-strong text-accent-bright!"} onClick={close}>
        {stepped ? "Back to scan" : "Back to seat"}
      </button>
    </div>
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      <div role="group" aria-label="Search direction" className="flex flex-wrap justify-center gap-1">
        {sectors.map(([label, yawDeg, downDeg]) => <button key={label} className={button} type="button"
          aria-pressed={look.yawDeg === yawDeg && look.downDeg === downDeg}
          onClick={() => change({ look: { ...look, yawDeg, downDeg }, magnification })}>{label}</button>)}
      </div>
      <span className="text-xs text-text-dim">{stepped
        ? "Choose a sector to narrow the view. A description cannot confirm a sighting."
        : "Drag or use arrow keys on the view to aim."}</span>
    </div>
  </section>;
}
