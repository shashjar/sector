import { useContext } from "react";
import { AirportSnapshot, BriefingSources, SectionalSource } from "@/components/ChartSources";
import { NasrContext } from "@/components/NasrContext";
import { useNow } from "@/components/useNow";
import { BASEMAPS, type BasemapId } from "@/lib/basemaps";
import { cycleAge } from "@/lib/chartAge";
import { cycleWarning } from "@/lib/nasr";

const backgrounds = {
  aeronautical: "Esri Dark Gray Canvas",
  street: "Esri World Street Map",
  satellite: "Esri World Imagery",
};

function LayerDates({ basemap }: { basemap: BasemapId }) {
  const cycle = useContext(NasrContext);
  const now = useNow(60_000);
  if (basemap === "sectional") return <SectionalSource />;
  const service = BASEMAPS[basemap].tiles.split("/tile/")[0];
  const { chart, start, end } = cycle;
  return (
    <>
      {basemap === "aeronautical" && (
        <div className="space-y-1">
          <p className="font-medium">US airspace, navaids and fixes</p>
          <p>
            <a href={chart.url} className="text-accent-bright underline underline-offset-2" target="_blank" rel="noreferrer">FAA NASR</a>
            {" "}· Effective <time dateTime={chart.effectiveDate}>{chart.effectiveDate}</time>
          </p>
          <p className={cycleWarning(cycle, now) ? "text-accent-bright" : "text-text"}>{cycleAge(start, end, now)}</p>
          <p className="text-xs leading-relaxed text-text-dim">
            Sector’s cycle window ends {chart.nextEffectiveDate} at 09:01 UTC. Selected features only.
            Temporary restrictions, special-use airspace and operating schedules are omitted.
          </p>
        </div>
      )}
      <p>
        <a href={service} target="_blank" rel="noreferrer" className="underline underline-offset-2">{backgrounds[basemap]}</a>
        {" "}· {basemap === "satellite" ? "Capture date" : "Tile date"} and age unknown. Coverage varies by location.
      </p>
    </>
  );
}

/** Keep credit links in view even when space for the full source list is tight. */
export function MapCredits({ id, basemap, radar }: { id: string; basemap: BasemapId; radar: boolean }) {
  const osm = basemap === "aeronautical" || basemap === "street";
  return (
    <div className="absolute right-12 bottom-2 flex items-center gap-1 rounded bg-surface/95 pl-2 text-[0.65rem] leading-tight text-text shadow-sm @min-[390px]:gap-2 @min-[390px]:text-[0.7rem]">
      <a className="hover:underline" href="https://www.esri.com/" target="_blank" rel="noreferrer">Powered by Esri</a>
      <span aria-hidden="true">·</span>
      <a className="hover:underline" href="https://www.adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a>
      <button type="button" popoverTarget={id} aria-label="Map data credits" title="Map sources, dates and briefing links"
        className="grid size-7 place-items-center rounded hover:bg-surface-2">
        <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="7" /><path d="M8 7v5M8 4v1.5" />
        </svg>
      </button>
      <section popover="auto" id={id} aria-label="Map data credits"
        onToggle={(event) => { if (event.newState === "open") event.currentTarget.scrollTop = 0; }}
        className="fixed inset-0 m-auto h-fit max-h-[92dvh] w-[26rem] max-w-[94vw] space-y-3 overflow-y-auto overscroll-contain rounded-xl border border-border-strong bg-surface px-4 pb-4 text-sm leading-relaxed text-text shadow-xl backdrop:bg-black/60">
        <div className="sticky top-0 flex items-center justify-between gap-1 border-b border-border bg-surface py-2">
          <h2 className="font-medium">{BASEMAPS[basemap].label} · Sources and dates</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" className="min-h-9 rounded px-2 text-xs text-accent-bright hover:bg-surface-2">Close</button>
        </div>
        <LayerDates basemap={basemap} />
        <p className="text-xs leading-relaxed text-text-dim">
          {basemap === "sectional" ? "Airport markers from " : "Airports and runways from "}<AirportSnapshot />
        </p>
        <BriefingSources />
        <div className="space-y-2 border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
          {basemap !== "sectional" && <p>{BASEMAPS[basemap].attribution}</p>}
          {osm && (
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="block underline underline-offset-2">
              © OpenStreetMap contributors
            </a>
          )}
          <p>Traffic from <a href="https://www.adsb.lol/" className="underline" target="_blank" rel="noreferrer">adsb.lol</a>
            {" "}under <a href="https://opendatacommons.org/licenses/odbl/1-0/" className="underline" target="_blank" rel="noreferrer">ODbL 1.0</a>. Sector estimates movement between reports.</p>
          <p>Weather from NOAA Aviation Weather Center.{radar && " Radar from NOAA / NWS MRMS."}</p>
          <p>Rendered with MapLibre. Traffic and weather can be delayed or incomplete.</p>
        </div>
      </section>
    </div>
  );
}
