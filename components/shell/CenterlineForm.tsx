import { useMemo, useState } from "react";

import type { AirportGuides } from "@/components/scope/useAirportGuides";
import { EXTENT_NM, MARKERS_NM, runwayAxes } from "@/lib/mapGuides";
import type { RunwayData } from "@/lib/runwayIndex";

const selectClass = "mt-1 block h-9 w-full rounded border border-border-strong bg-surface-2 px-1 text-text";

export function CenterlineForm({ airport, collection, guides, onClose }: {
  airport: string;
  collection: RunwayData["collection"];
  guides: AirportGuides;
  onClose: () => void;
}) {
  const options = useMemo(() => runwayAxes(collection, airport), [collection, airport]);
  const prior = guides.centerline?.airport === airport ? guides.centerline : null;
  const [end, setEnd] = useState(prior?.end ?? options[0]?.end);
  const [length, setLength] = useState(prior?.length ?? 5);
  const [interval, setInterval] = useState(prior?.interval ?? 1);
  const axis = options.find((option) => option.end === end);
  if (!axis) return null;
  const intervals = MARKERS_NM.filter((distance) => length % distance === 0);

  return (
    <details className="mt-2 rounded border border-border-strong px-2">
      <summary className="cursor-pointer py-2 text-text">Extend a runway centerline</summary>
      <form className="space-y-2 pb-2" onSubmit={(event) => {
        event.preventDefault();
        guides.showCenterline({ ...axis, length, interval });
        onClose();
      }}>
        <div className="grid grid-cols-3 gap-2">
          <label>
            Runway end
            <select className={selectClass} value={end} onChange={(e) => setEnd(e.target.value)}>
              {options.map(({ end }) => <option key={end}>{end}</option>)}
            </select>
          </label>
          <label>
            Length
            <select className={selectClass} value={length} onChange={(e) => {
              const next = EXTENT_NM[e.target.selectedIndex];
              setLength(next);
              if (next % interval) setInterval(1);
            }}>
              {EXTENT_NM.map((nm) => <option key={nm} value={nm}>{nm} NM</option>)}
            </select>
          </label>
          <label>
            Marks every
            <select className={selectClass} value={interval} onChange={(e) => setInterval(intervals[e.target.selectedIndex])}>
              {intervals.map((nm) => <option key={nm} value={nm}>{nm} NM</option>)}
            </select>
          </label>
        </div>
        <p>Distances start at the mapped runway end. This study line gives no approach or obstacle clearance guidance.</p>
        <button type="submit" className="h-9 w-full rounded border border-accent/60 bg-accent-wash font-medium text-accent-bright hover:border-accent">
          Show runway {end} extension
        </button>
      </form>
    </details>
  );
}
