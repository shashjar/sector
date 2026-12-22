import { AirportSnapshot, BriefingSources, sectionalCatalog, SectionalSource } from "@/components/ChartSources";

export function Sources() {
  return (
    <footer className="flex min-h-7 shrink-0 flex-wrap items-center justify-between gap-x-2 border-t border-border bg-surface px-2 text-[0.67rem] text-text-dim sm:px-3 sm:text-xs">
      <div>
        <a className="hover:underline" href={sectionalCatalog} target="_blank" rel="noreferrer">© FAA AIS</a> ·{" "}
        <a className="hover:underline" href="https://www.esri.com/" target="_blank" rel="noreferrer">Powered by Esri</a>
      </div>
      <button popoverTarget="route-sources" className="min-h-8 text-accent-bright underline underline-offset-2">
        Edition unverified
      </button>
      <section id="route-sources" popover="auto" aria-label="Sectional sources"
        onToggle={(event) => { if (event.newState === "open") event.currentTarget.scrollTop = 0; }}
        className="fixed inset-0 m-auto h-fit max-h-[90dvh] w-[26rem] max-w-[94vw] space-y-3 overflow-y-auto overscroll-contain rounded-xl border border-border-strong bg-surface px-4 pb-4 text-sm leading-relaxed text-text shadow-xl backdrop:bg-black/70">
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-border bg-surface py-2">
          <h2 className="text-lg font-medium">Chart sources</h2>
          <button popoverTarget="route-sources" popoverTargetAction="hide" className="min-h-9 rounded border border-border-strong px-3 text-xs">Close</button>
        </div>
        <SectionalSource />
        <p className="text-xs leading-relaxed text-text-dim">Airport search uses <AirportSnapshot /></p>
        <p className="text-xs leading-relaxed text-text-dim">
          Lines approximate great circles. Bearings are initial and true. Distances are in nautical miles.
          Sector does not evaluate safety, legality or clearance.
        </p>
        <BriefingSources />
        <p className="text-xs text-text-dim">MapLibre requests tiles from Esri for the area in view. Notes stay in this tab. Optional GPX downloads contain checkpoint names and coordinates.</p>
      </section>
    </footer>
  );
}
