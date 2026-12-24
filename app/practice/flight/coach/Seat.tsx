import type { Action, Desk } from "@/lib/practice/flight/coach/bench";
import { clock } from "../FlightRoom";
import { key, primary } from "../../avionics/styles";
import { Instructor } from "./Instructor";

type Reading = Desk["view"];
type InFlight = Extract<Reading, { kind: "cruise" }>;
type Send = (a: Action) => void;
export const note = "text-sm leading-relaxed text-text-dim";
export const label = "font-mono text-xs tracking-wide text-text-dim uppercase";

export function Radio({ view }: { view: Reading }) {
  if (view.kind === "ramp") return (
    <section aria-label="Ground radio" className="space-y-2">
      <h2 className={label}>Alder Bend Ground · 121.700</h2>
      <p className="leading-relaxed">{view.heard ? <>
        <span className="mr-2 font-mono text-xs text-text-dim">{clock(view.heard.tick)}</span>{view.heard.text}
      </> : "No complete taxi instruction received."}</p>
      {view.recent.map(line => <p key={line.tick} className="border-t border-border pt-2 text-sm">
        <span className="mr-2 font-mono text-xs text-text-dim">{clock(line.tick)}</span>
        {line.notice} {line.text}
      </p>)}
      {view.busy && <p role="status" className="text-sm text-accent-bright">Ground frequency in use</p>}
      {view.notice && <p className="text-sm text-text-dim">{view.notice}</p>}
    </section>
  );
  const copy = view.weather.slice(view.weather.length >= 5 ? 4 : 0);
  return (
    <>
      <section aria-label="Working station" className="space-y-1">
        <h2 className={label}>Controller · 122.450</h2>
        <p role="status" className={view.radio || view.unresolved ? "text-accent-bright" : "text-sm"}>
          {view.radio ? "Call in progress" : view.traffic ? <>
            <span className="mr-2 font-mono text-xs text-text-dim">{clock(view.traffic.tick)}</span>{view.traffic.text}
          </> : "No call pending"}
        </p>
      </section>
      <section aria-label="Weather report" className="space-y-1 border-t border-border pt-3">
        <h2 className={label}>ATIS · 124.600 · {view.weather.length >= 5 ? "Next excerpt" : "First excerpt"}</h2>
        <p>{copy.map(c => c.text).join(" ")}</p>
      </section>
    </>
  );
}

function Ownership({ view, b, send }: { view: InFlight; b: Desk; send: Send }) {
  const ready = b.paused && !view.stop && !b.done;
  return (
    <section aria-label="Control ownership" className="space-y-2">
      {view.assist ? (
        <div className="space-y-2">
          <p role="status" className="text-sm font-semibold text-[#a8f4fb]">Center yoke assist · Pitch and roll centered</p>
          <p className={note}>You keep the radio. Attitude can change.</p>
          <button className={key} onClick={() => send({ kind: "handoff", yoke: "pilot" })}>Take controls</button>
        </div>
      ) : (
        <>
          <p className="text-sm font-medium">You have the controls</p>
          {ready && <div className="flex flex-wrap items-start gap-1.5">
            {b.canPull && <button className={key} onClick={() => send({ kind: "pull" })}>Pull 0.5 s</button>}
            {!b.coaching.quiet && (
              <details>
                <summary className="min-h-11 cursor-pointer content-center px-2 text-sm text-[#a8f4fb]">Center yoke assist</summary>
                <div className="space-y-2 pb-2">
                  <p className={note}>The assist takes pitch and roll and keeps the yoke centered. It cannot hold altitude or heading.
                    You keep the radio. Power, trim and rudder stay fixed in this excerpt.
                    Choose Take controls to recover both axes.</p>
                  <button className={key} onClick={() => send({ kind: "handoff", yoke: "assist" })}>Give yoke to assist</button>
                </div>
              </details>
            )}
          </div>}
        </>
      )}
      {(view.assist || ready) && <p className="text-xs leading-relaxed text-text-dim">
        {view.assist ? "Taking control returns both axes and pauses. " : b.canPull && "Pull applies half travel and releases. "}
        {(view.assist || !b.coaching.quiet) && "A handoff advances one 50 ms step."}
      </p>}
    </section>
  );
}

function Scan({ view: { scan } }: { view: InFlight }) {
  const rows = [
    ["ft MSL", Math.round(scan.altitude).toLocaleString("en-US")],
    ["kt IAS", scan.speed.toFixed(1)],
    ["Pitch", scan.pitch.toFixed(1) + "°"],
    ["ft/min", Math.round(scan.vertical)],
  ];
  return (
    <dl aria-label="Indications" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.5rem),1fr))] gap-y-2 border-y border-border bg-[#070d12] py-2">
      {rows.map(([name, value]) => (
        <div key={name} className="text-center">
          <dt className={label}>{name}</dt>
          <dd className="font-mono text-lg tabular-nums text-[#b9f4f2]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Seat({ b, send, draft }: { b: Desk; send: Send; draft: string }) {
  const { view, paused, done, last } = b;
  const cruise = view.kind === "cruise";
  const pilot = cruise ? "Weather copy" : "Your call";
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_min(23rem,44%)] lg:gap-10">
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <h1 className="text-xl font-medium tracking-tight">{cruise ? "Cruise" : "West ramp"}</h1>
          <p className={label}>Skyhawk N734KT</p>
        </div>
        {cruise && <Scan view={view} />}
        <Radio view={view} />
        {last && <div className="space-y-1 bg-surface-2 px-3 py-2">
          <p className={label}>{pilot} · {clock(last.tick)}{last.help !== "none" && " · After " + last.help}</p>
          <p className="whitespace-pre-wrap text-sm">{last.text}</p>
        </div>}
        {view.stop ? <p role="alert" className="text-accent-bright">{view.stop}. Stop to review.</p> : (
          <div className="flex flex-wrap gap-1.5">
            <button className={b.coaching.quiet ? key : primary} disabled={!cruise && view.busy} onClick={() => send({ kind: "compose" })}>
              {draft ? "Resume draft" : pilot}
            </button>
            {paused && !done && <button className={key} onClick={() => send({ kind: "listen" })}>
              {cruise ? "Next moment" : "Listen 30 s"}
            </button>}
          </div>
        )}
        {done && <p className={note}>End of the excerpt. You can stop with an unfinished note.</p>}
      </section>
      <div className="min-w-0 space-y-3 rounded-lg border border-border bg-surface p-3 sm:p-4">
        {cruise ? <Ownership view={view} b={b} send={send} />
          : <p className="text-sm">Parked · You have the controls and radio</p>}
        <Instructor coach={b.coaching} request={(ticket, choice) => send({ kind: "coach", choice, ticket })} />
      </div>
    </div>
  );
}
