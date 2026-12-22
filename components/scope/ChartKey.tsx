import { useId } from "react";
import { useNow } from "@/components/useNow";
import chart from "@/public/data/chart/manifest.json";
import { CLASS_COLORS } from "./chartLayers";

export function ChartKey({ failed }: { failed: boolean }) {
  const id = useId();
  const now = useNow(60_000);
  const expired = now >= Date.parse(chart.nextEffectiveDate);
  return (
    <div className="absolute bottom-10 left-3">
      <button
        type="button"
        popoverTarget={id}
        className="flex items-center gap-2 rounded border border-border-strong bg-surface/95 px-2.5 py-2 text-xs text-text shadow hover:bg-surface-2"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="7" /><path d="M8 7v5M8 4v1.5" />
        </svg>
        Chart key
        {failed || expired ? (
          <span role="status" className="text-accent-bright">{failed ? "Incomplete chart" : "Past cycle"}</span>
        ) : <span className="text-text-dim">Study only</span>}
      </button>
      <section
        id={id}
        popover="auto"
        aria-label="Aeronautical chart key"
        className="fixed inset-auto bottom-24 left-3 m-0 max-h-[calc(100dvh-9.5rem)] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-lg border border-border-strong bg-surface p-4 text-[0.8rem] leading-relaxed text-text shadow-xl"
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-medium">US airspace</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close chart key" className="size-7 rounded hover:bg-surface-2">✕</button>
        </div>
        {failed && <p className="mb-2 text-accent-bright">Some chart data failed to load. Reload the page to retry.</p>}
        <div className="mb-3 grid grid-cols-2 gap-2">
          {Object.entries(CLASS_COLORS).map(([code, color]) => (
            <div key={code} className="flex items-center gap-2">
              <span style={{ borderColor: color }} className={`w-8 border-t-2 ${code === "D" || code === "E" ? "border-dashed" : ""}`} />
              Class {code}{code === "E" && " surface"}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 border-y border-border py-3">
          <span style={{ color: CLASS_COLORS.B }} className="flex flex-col text-center font-mono font-semibold leading-tight">
            <span className="border-b">100</span>15
          </span>
          <span>Ceiling over floor in hundreds of feet MSL unless marked AGL. This shelf spans 1,500 to 10,000 ft.</span>
        </div>
        <p className="mt-2">SFC means surface. A minus excludes the ceiling and a plus excludes the floor. E over SFC marks a Class E surface area.</p>
        <p className="my-3 flex gap-5">
          <span><b className="mr-1 text-[#83e3e5]">⬡</b> Navaid</span>
          <span>△ Fix</span>
        </p>
        <div className="border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
          <a href={chart.url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">FAA NASR · {chart.effectiveDate}</a>
          <p className="my-1">{expired ? "Past cycle." : "Next cycle"} {chart.nextEffectiveDate}.</p>
          {chart.coverage} Operating schedules, temporary restrictions and special-use airspace are omitted.
          <p className="mt-2 text-text">For study only. Use current official charts for navigation.</p>
        </div>
      </section>
    </div>
  );
}
