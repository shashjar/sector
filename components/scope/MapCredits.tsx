import { useId } from "react";
import { BASEMAPS, type BasemapId } from "@/lib/basemaps";

/** Keep credit links in view even when space for the full source list is tight. */
export function MapCredits({ basemap, radar }: { basemap: BasemapId; radar: boolean }) {
  const id = useId();
  const osm = basemap === "aeronautical" || basemap === "street";
  return (
    <div className="absolute right-12 bottom-2 flex items-center gap-1 rounded bg-surface/95 pl-2 text-[0.65rem] leading-tight text-text shadow-sm @min-[390px]:gap-2 @min-[390px]:text-[0.7rem]">
      <a className="hover:underline" href="https://www.esri.com/" target="_blank" rel="noreferrer">Powered by Esri</a>
      <span aria-hidden="true">·</span>
      <a className="hover:underline" href="https://www.adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a>
      <button type="button" popoverTarget={id} aria-label="Map data credits" title="Map data credits"
        className="grid size-7 place-items-center rounded hover:bg-surface-2">
        <svg width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="7" /><path d="M8 7v5M8 4v1.5" />
        </svg>
      </button>
      <section popover="auto" id={id} aria-label="Map data credits"
        className="fixed inset-0 m-auto h-fit max-h-[92dvh] w-96 max-w-[94vw] space-y-3 overflow-y-auto rounded-xl border border-border-strong bg-surface p-4 text-sm leading-relaxed text-text shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">{BASEMAPS[basemap].label} · Data credits</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" className="rounded px-2 py-1 text-xs text-accent-bright hover:bg-surface-2">Close</button>
        </div>
        <p>{BASEMAPS[basemap].attribution}</p>
        {osm && (
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="block underline underline-offset-2">
            © OpenStreetMap contributors
          </a>
        )}
        <p>Traffic from <a href="https://www.adsb.lol/" className="underline" target="_blank" rel="noreferrer">adsb.lol</a>
          {" "}under <a href="https://opendatacommons.org/licenses/odbl/1-0/" className="underline" target="_blank" rel="noreferrer">ODbL 1.0</a>. Sector estimates movement between reports.</p>
        <p>Airports and runways from <a href="https://ourairports.com/data/" className="underline" target="_blank" rel="noreferrer">OurAirports</a>.
          Weather from NOAA Aviation Weather Center.{radar && " Radar from NOAA / NWS MRMS."}</p>
        <p className="text-xs text-text-dim">Rendered with MapLibre. For study only. Traffic and weather can be delayed or incomplete.</p>
      </section>
    </div>
  );
}
