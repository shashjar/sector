import { BASEMAPS } from "@/lib/basemaps";
import { briefingLinks } from "@/lib/briefingLinks";
import { elapsedSince } from "@/lib/chartAge";
import airportData from "@/public/data/airspace.meta.json";
import { useNow } from "./useNow";

export const sectionalCatalog = "https://www.arcgis.com/home/item.html?id=6ab79dc5de5743adb3e3b6e3c803aa59";
const service = BASEMAPS.sectional.tiles.split("/tile/")[0];
const sourceLink = "text-accent-bright underline underline-offset-2";

export function SectionalSource() {
  return (
    <div className="space-y-1">
      <p>{BASEMAPS.sectional.attribution}. US coverage only.</p>
      <p className="text-accent-bright">The effective date and age of the displayed tiles are unknown.</p>
      <p className="text-xs leading-relaxed text-text-dim">
        On 22 Dec 2026 the <a className={sourceLink} href={service} target="_blank" rel="noreferrer">FAA service</a> reported a 3 Sep update
        and its <a className={sourceLink} href={sectionalCatalog} target="_blank" rel="noreferrer">catalog</a> listed 29 Oct.
        Tiles may be missing or outdated.
      </p>
    </div>
  );
}

export function AirportSnapshot() {
  const now = useNow(60_000);
  const age = elapsedSince(Date.parse(airportData.updatedAt), now);
  return (
    <>
      <a className="underline underline-offset-2 hover:text-text" href="https://ourairports.com/data/" target="_blank" rel="noreferrer">
        OurAirports
      </a>
      {" "}· downloaded <time dateTime={airportData.updatedAt}>{airportData.updatedAt.slice(0, 10)}</time>
      {age ? <> · <span className="whitespace-nowrap">{age} ago</span></> : now ? " · Check device clock" : ""}. Individual effective dates are unknown.
    </>
  );
}

const official = [
  ["charts", "FAA VFR charts"],
  ["supplements", "Chart supplements"],
  ["alerts", "Chart alerts"],
  ["dtpp", "FAA procedures"],
  ["notams", "NOTAM Search"],
  ["tfrs", "Temporary restrictions"],
  ["weather", "Aviation Weather Center"],
  ["flightService", "Flight Service"],
] as const;

export function BriefingSources() {
  return (
    <nav aria-label="US briefing sources" className="space-y-2 border-t border-border pt-3">
      <h3 className="text-sm font-medium">US briefing sources</h3>
      <p className="text-xs leading-relaxed text-text-dim">For study only. Get a complete briefing before flight. Check current charts, weather and restrictions.</p>
      <div className="grid grid-cols-2 gap-1.5">
        {official.map(([key, name]) => (
          <a key={key} href={briefingLinks[key]} target="_blank" rel="noreferrer"
            className="flex min-h-10 items-center justify-between gap-1 rounded-md border border-border-strong px-2 py-1 text-xs leading-snug text-text hover:bg-surface-2">
            {name}<span aria-hidden="true" className="text-accent-bright">↗</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
