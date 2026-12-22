import { BASEMAPS } from "@/lib/basemaps";
import airportData from "@/public/data/airspace.meta.json";

const publication = "https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/vfr/";
const catalog = "https://www.arcgis.com/home/item.html?id=6ab79dc5de5743adb3e3b6e3c803aa59";
const service = BASEMAPS.sectional.tiles.split("/tile/")[0];

export function Sources() {
  return (
    <footer className="flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-x-2 border-t border-border bg-surface px-2 text-[0.67rem] text-text-dim sm:px-3 sm:text-xs">
      <div>
        <a className="hover:underline" href={catalog} target="_blank" rel="noreferrer">© FAA AIS</a> ·{" "}
        <a className="hover:underline" href="https://www.esri.com/" target="_blank" rel="noreferrer">Powered by Esri</a>
      </div>
      <button popoverTarget="route-sources" className="min-h-8 text-accent-bright underline underline-offset-2">
        Edition unverified
      </button>
      <section id="route-sources" popover="auto" aria-label="Sectional sources"
        className="fixed inset-0 m-auto h-fit max-h-[90dvh] w-[26rem] max-w-[94vw] space-y-3 overflow-y-auto rounded-xl border border-border-strong bg-surface p-5 text-sm leading-relaxed text-text shadow-xl backdrop:bg-black/70 [&_a]:text-accent-bright [&_a]:underline [&_a]:underline-offset-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Chart sources</h2>
          <button popoverTarget="route-sources" popoverTargetAction="hide" className="min-h-9 rounded border border-border-strong px-3 text-xs">Close</button>
        </div>
        <p>{BASEMAPS.sectional.attribution}. US coverage only. Individual tiles may be missing or outdated.</p>
        <p>On 22 Dec 2026 the <a href={service} target="_blank" rel="noreferrer">FAA service</a> reported a 3 Sep update
          and its <a href={catalog} target="_blank" rel="noreferrer">catalog</a> listed 29 Oct. The effective date and age of the displayed tiles are unknown.</p>
        <p>Review <a href={publication} target="_blank" rel="noreferrer">current FAA charts</a>, notices, weather and airspace restrictions with your instructor.
          This exercise does not evaluate safety, legality or clearance.</p>
        <p>Airport search uses <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer">OurAirports</a> reference
          points downloaded {airportData.updatedAt.slice(0, 10)}. Route lines approximate great circles. Bearings are initial and true. Distances are in nautical miles.</p>
        <p className="text-xs text-text-dim">MapLibre requests tiles from Esri for the area in view. Sector keeps your routes and notes in this tab only.</p>
      </section>
    </footer>
  );
}
