import { useRunways } from "@/components/scope/useRunways";
import type { AirportGuides } from "@/components/scope/useAirportGuides";
import type { RunwayProperties } from "@/lib/airspace";
import { CenterlineForm } from "./CenterlineForm";

const feet = new Intl.NumberFormat("en-US");
const surfaces: Record<string, string> = {
  ASP: "Asphalt", ASPH: "Asphalt", CON: "Concrete", CONC: "Concrete",
  GRS: "Grass", TURF: "Turf", GRVL: "Gravel", GVL: "Gravel",
  GRAVEL: "Gravel", WATER: "Water",
};

function Runway({ runway }: { runway: RunwayProperties }) {
  const { designator, lengthFt, widthFt, surface, lighted, surveyed } = runway;
  const material = surface && surfaces[surface.toUpperCase().split("-")[0]];
  return (
    <li>
      <div className="flex items-baseline justify-between gap-1 font-mono text-[0.8rem] text-text">
        <span>{designator}</span>
        <span>{lengthFt ? feet.format(lengthFt) : "—"} × {widthFt ? feet.format(widthFt) : "—"} ft</span>
      </div>
      <p className="mt-0.5 wrap-anywhere">
        <span title={surface ?? undefined}>{material || surface || "Surface unknown"}</span>
        {" · "}{lighted ? "Lighted" : "No lights listed"}
      </p>
      <p className={surveyed ? "" : "text-accent-bright"}>
        {surveyed ? "Surveyed ends" : "Approximate centerline"}
      </p>
    </li>
  );
}

export function AirportRunways({ ident, elevation, guides, onClose }: {
  ident: string;
  elevation: number | null;
  guides: AirportGuides | null;
  onClose: () => void;
}) {
  const { data, failed, retry } = useRunways();
  const runways = data?.byAirport.get(ident);
  return (
    <section aria-label="Runways" className="border-t border-border px-3 py-2.5 text-xs leading-relaxed text-text-dim">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="label">Runways</h3>
        <span className="tnum">{elevation === null ? "Elevation unknown" : `Field elevation ${feet.format(elevation)} ft`}</span>
      </div>
      {failed ? (
        <p role="status">Runways unavailable. <button onClick={retry} className="underline">Retry</button></p>
      ) : !data ? (
        <p role="status">Loading runways…</p>
      ) : runways?.length ? (
        <ul className="mt-1.5 grid gap-2">
          {runways.map((runway, i) => <Runway key={runway.designator + i} runway={runway} />)}
        </ul>
      ) : <p>No runway geometry in this dataset.</p>}
      {guides && data && (
        <CenterlineForm airport={ident} collection={data.collection} guides={guides} onClose={onClose} />
      )}
    </section>
  );
}
