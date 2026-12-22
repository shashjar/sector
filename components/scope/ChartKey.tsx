import { useContext, useId } from "react";

import { useNow } from "@/components/useNow";
import { TARGET_FADE_AFTER_SEC, TARGET_STALE_AFTER_SEC } from "@/lib/aviation";
import { BASEMAPS, type BasemapId } from "@/lib/basemaps";
import { cycleAge } from "@/lib/chartAge";
import { NasrContext } from "@/components/NasrContext";
import { cycleWarning, upcoming } from "@/lib/nasr";

import { AIRPORT_RING, AIRPORT_SYMBOLS } from "./airportSymbols";
import { CLASS_COLORS } from "./chartLayers";

const heading = "mb-2 font-medium text-sm";
const row = "flex items-center gap-2";
const link = "text-accent underline underline-offset-2";

function AirportKey() {
  return (
    <section className="py-3">
      <h3 className={heading}>Airport weather</h3>
      <div className="mb-2 grid grid-cols-2 gap-y-2">
        {Object.entries(AIRPORT_SYMBOLS).map(([code, { path, color, label }]) => (
          <div key={code} className={row}>
            <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
              <path d={path} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <div>
              <div className="font-mono font-semibold">{code}</div>
              <div className="text-text-dim">{label}</div>
            </div>
          </div>
        ))}
      </div>
      {[false, true].map((receiver) => (
        <div className={row} key={String(receiver)}>
          <svg width="24" height="24" aria-hidden="true" className="shrink-0">
            <circle cx="12" cy="12" r="6.5" fill="none" stroke={AIRPORT_RING} strokeWidth="1.75" />
            {receiver && <circle cx="12" cy="12" r="2.6" className="fill-accent" />}
          </svg>
          {receiver ? "Amber dot · LiveATC receiver listed" : "Plain ring · No current category"}
        </div>
      ))}
      <p className="mt-1 text-text-dim">Heavier outlines mark fields with a listed tower frequency.</p>
    </section>
  );
}

function AircraftKey() {
  return (
    <section className="py-3">
      <h3 className={heading}>Aircraft</h3>
      <div className="mb-2 flex items-center gap-3">
        <div className="flex shrink-0 items-center gap-1 rounded bg-scope-void py-2 pr-2 pl-1">
          <svg width="22" height="22" aria-hidden="true">
            <path d="M11 3 17 18 11 14.5 5 18Z" fill="currentColor" transform="rotate(35 11 11)" />
          </svg>
          <span className="font-mono font-semibold leading-tight">N123AB<br />035 ↑ 108</span>
        </div>
        <p>Callsign above altitude in hundreds of feet, vertical trend and groundspeed in knots.</p>
      </div>
      <p>Here, 3,500 ft and climbing at 108 kt groundspeed. ↓ means descending. GND means on the ground.</p>
      <p className="mt-1 text-text-dim">Values can be missing. Select an aircraft for details.</p>
      <div className={`${row} mt-2`}>
        <svg width="24" height="24" aria-hidden="true" className="shrink-0">
          <path d="M12 4 18 19 12 15.5 6 19Z" fill="currentColor" />
        </svg>
        Chevron points along reported track
      </div>
      <div className={row}>
        <svg width="24" height="24" aria-hidden="true" className="shrink-0">
          <circle cx="12" cy="12" r="4.5" fill="currentColor" />
        </svg>
        Dot · Track unknown
      </div>
      <div className={row}>
        <svg width="24" height="24" aria-hidden="true" className="shrink-0 text-accent">
          <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M12 6 16.5 17 12 14 7.5 17Z" fill="currentColor" />
        </svg>
        Amber ring · Selected aircraft
      </div>
      <p className="mt-2 text-text-dim">
        Positions are estimated between reports. Targets fade after {TARGET_FADE_AFTER_SEC} seconds and disappear at {TARGET_STALE_AFTER_SEC} seconds. Coverage varies.
      </p>
      <p className="mt-1">
        Traffic data from <a className={link} href="https://www.adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a>
        {" under the "}<a className={link} href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL 1.0</a>.
      </p>
    </section>
  );
}

function RunwayKey({ sectional }: { sectional: boolean }) {
  return (
    <section className="py-3">
      <h3 className={heading}>Runways</h3>
      {sectional ? (
        <p>
          The Sectional shows its own runway symbols.{" "}
          <a href="https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/aero_guide/" target="_blank" rel="noreferrer" className={link}>
            FAA Chart Users’ Guide
          </a>
        </p>
      ) : (
        <>
          <div className={row}>
            <span className="w-10 border-t-2 border-[#c2cede]" /> Solid · Surveyed ends
          </div>
          <div className={`${row} mt-1`}>
            <span className="w-10 border-t-2 border-dashed border-[#ffe0a8]" /> Dashed · Approximate centerline
          </div>
          <p className="mt-1 text-text-dim">Zoom in for runway numbers. Some fields lack usable geometry.</p>
        </>
      )}
    </section>
  );
}

function AirspaceKey({ now }: { now: number }) {
  const { chart, start, end } = useContext(NasrContext);
  return (
    <section className="py-3">
      <h3 className={heading}>US airspace</h3>
      <div className="mb-3 grid grid-cols-2 gap-y-2">
        {Object.entries(CLASS_COLORS).map(([code, color]) => (
          <div key={code} className={row}>
            <span style={{ borderColor: color }} className={`w-8 border-t-2 ${code === "D" || code === "E" ? "border-dashed" : ""}`} />
            Class {code}{code === "E" && " surface"}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span style={{ color: CLASS_COLORS.B }} className="flex flex-col text-center font-mono font-semibold leading-tight">
          <span className="border-b">100</span>15
        </span>
        <span>Ceiling over floor in hundreds of feet MSL unless marked AGL. This shelf spans 1,500 to 10,000 ft.</span>
      </div>
      <p className="mt-2">SFC means surface. A minus excludes the ceiling and a plus excludes the floor. E over SFC marks a Class E surface area.</p>
      <div className="my-3 grid grid-cols-2">
        <div className={row}>
          <svg width="20" height="20" fill="none" stroke="#83e3e5" strokeWidth="1.6" aria-hidden="true">
            <path d="M3 10 6.5 4 13.5 4 17 10 13.5 16 6.5 16Z" /><circle cx="10" cy="10" r="1.3" />
          </svg>
          Navaid
        </div>
        <div className={row}>
          <svg width="20" height="20" fill="none" stroke="#c4cdd8" strokeWidth="1.6" aria-hidden="true">
            <path d="M10 3 16 14 4 14Z" />
          </svg>
          Fix
        </div>
      </div>
      <div className="text-text-dim">
        <a href={chart.url} target="_blank" rel="noreferrer" className={link}>FAA NASR · {chart.effectiveDate}</a>
        <p>{cycleAge(start, end, now)}</p>
        <p className="my-1">Cycle ends {chart.nextEffectiveDate} at 09:01 UTC.</p>
        {chart.coverage} Operating schedules, temporary restrictions and special-use airspace are omitted.
      </div>
    </section>
  );
}

export function ChartKey({ failed, basemap, creditsId }: { failed: boolean; basemap: BasemapId; creditsId: string }) {
  const id = useId();
  const now = useNow(60_000);
  const aeronautical = basemap === "aeronautical";
  const cycle = useContext(NasrContext);
  const warning = cycleWarning(cycle, now);
  const caution = failed ? "Incomplete chart" : warning;
  const layer = BASEMAPS[basemap];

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
        {aeronautical ? "Chart key" : "Map key"}
        {aeronautical && (caution ? (
          <span role="status" className="text-accent-bright">{caution}</span>
        ) : <span className="text-text-dim">Study only</span>)}
        {basemap === "sectional" && <span className="text-accent-bright">Edition unverified</span>}
      </button>
      <section
        id={id}
        popover="auto"
        aria-label={`${layer.label} chart key`}
        onToggle={(event) => { if (event.newState === "open") event.currentTarget.scrollTop = 0; }}
        className="fixed inset-auto bottom-24 left-3 m-0 max-h-[min(44rem,calc(100dvh-7rem))] w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-border-strong bg-surface px-4 text-xs leading-relaxed text-text shadow-xl"
      >
        <header className="sticky top-0 flex items-center justify-between border-b border-border bg-surface py-2">
          <h2 className="font-medium text-sm">{layer.label} map key</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close chart key" className="size-8 rounded text-base hover:bg-surface-2">✕</button>
        </header>
        <button type="button" popoverTarget={creditsId}
          className="mt-2 flex min-h-10 w-full items-center justify-between rounded-md border border-border-strong px-3 text-accent-bright hover:bg-surface-2">
          Source dates and briefing links <span aria-hidden="true">↗</span>
        </button>
        {aeronautical && failed && <p className="pt-2 text-accent-bright">Some chart data failed to load. Reload the page to retry.</p>}
        {aeronautical && warning && (
          <p className="pt-2 text-accent-bright">
            {warning}. {now >= upcoming.start && now < upcoming.end && cycle !== upcoming
              ? "Reload to switch cycles. Reloading stops audio and clears clips." : "Check current FAA publications."}
          </p>
        )}
        <div className="divide-y divide-border">
          <AirportKey />
          <AircraftKey />
          <RunwayKey sectional={layer.drawsOwnRunways} />
          {aeronautical && <AirspaceKey now={now} />}
          <p className="py-3">For study only. Use current official charts for navigation.</p>
        </div>
      </section>
    </div>
  );
}
