import type { CopperSeat, Phase } from "@/lib/practice/flight/crossCountry/copper";
import { copperField, localPoint } from "@/lib/practice/flight/crossCountry/copper/field";
import type { HomeCommand } from "@/lib/practice/flight/homePhase";
import { key } from "../../avionics/styles";
import { ClimbAction, assist } from "../Inbound";
import { StopAction } from "../Finish";
import type { FlightControls } from "../FlightRoom";
import { EndChecks } from "../parking/EndChecks";
import { Frequencies } from "./Chart";

type Controls = FlightControls<CopperSeat, HomeCommand>;
const title: Record<Phase, string> = {
  arrival: "Arrival", rollout: "Rollout", exit: "Exiting", clear: "Lima stop",
  taxi: "Taxi", shutdown: "Lake apron", braking: "Braking",
};
const leg = { ...assist, quarry: "Mill" };
const { lima } = copperField;

export function CopperPriority({ seat: { copper, limitation }, running, send }: Pick<Controls, "seat" | "running" | "send">) {
  if (copper.end || limitation) return null;
  if (copper.phase === "arrival") return <ClimbAction going={copper.goingAround} send={send} running={running} />;
  if (copper.phase === "clear" || copper.phase === "shutdown") return null;
  return <StopAction braking={copper.phase === "braking"} running={running} send={send} />;
}

export function CopperStrip({ controls, open }: { controls: Controls; open: (name: "Card" | "Chart") => void }) {
  const { input, seat: { copper, surface } } = controls;
  const { phase, end, guide, armed, availableGuide } = copper;
  if (end) return null;
  const row = "flex flex-wrap items-center justify-between gap-1 border-t border-border bg-surface px-2 py-1 text-sm";
  if (surface) {
    const stopped = phase === "shutdown" || phase === "clear";
    return <div role="group" aria-label="Taxi assistance" className={row}>
      <span className="font-mono text-xs text-[#a8f4fb]">
        {stopped ? "Stopped" : "Assist"} · {title[phase]} · {(surface.speedMps * 3600 / 1852).toFixed(1)} kt GS
        {phase === "rollout" && copper.exitSelected && " · Lima selected"}
      </span>
      <div className="flex flex-wrap gap-1">
        {!stopped && <button type="button" className={key} onClick={() => open("Chart")}>Check position</button>}
        <button type="button" className={key} onClick={() => open("Card")}>
          {phase === "shutdown" ? "End checks" : phase === "clear" ? "Taxi brief" : "Exit plan"}
        </button>
      </div>
    </div>;
  }
  return <div role="group" aria-label="Leg assistance" className={row}>
    <span className="text-[#a8f4fb]">{guide === "off" ? (copper.goingAround ? "Manual · Go-around" : "Manual") : (armed ? "Armed · " : "Assist · ") + leg[guide]}</span>
    <div className="flex flex-wrap gap-1">
      {availableGuide.map(name => <button type="button" className={key} key={name} disabled={!input}
        onClick={() => input?.enqueue({ kind: "guide", leg: name })}>
        {name === "off" ? "Take control" : "Assist · " + leg[name]}
      </button>)}
    </div>
  </div>;
}

// Static field geometry. The position ruler is only available on wheels.
export function CopperChart({ surface }: Pick<CopperSeat, "surface">) {
  const location = surface && localPoint([surface.eastM, surface.northM]);
  return <section className="space-y-3 text-sm leading-5" aria-label="Copper Lake chart">
    <h2 className="text-base font-semibold">Copper Lake · 100 ft MSL</h2>
    <svg viewBox="0 0 320 170" className="w-full rounded-lg border border-[#294751] bg-[#0c2029]" aria-hidden="true">
      <g stroke="#27404a">{[1, 2, 3, 4, 5, 6, 7].map(n => <path key={n} d={`M${n * 40} 0v170`} />)}</g>
      <ellipse cx="195" cy="22" rx="75" ry="14" fill="#416879" />
      <path d="M90 65q-3 0-3 4v44" fill="none" stroke="#87959d" strokeWidth="5" />
      <path d="M16 65h288" stroke="#a4b3bc" strokeWidth="12" />
      <path d="M16 65h288" stroke="#344855" strokeDasharray="5 3" />
      <path d="M77 83h20m-20 3h20" stroke="#ffce7d" />
      <path d="M72 106h30v19H72z" fill="#82929a" />
      <g fontSize="13" fill="#e0f2f4">
        <text x="17" y="51">09</text><text x="284" y="51">27</text>
        <text x="101" y="92">Lima</text><text x="110" y="119">Lake apron</text>
        <text x="235" y="153">North up</text>
      </g>
    </svg>
    <p>Layout sketch · Vertical distances enlarged. Mill is 3 NM west and 4 south of the runway center. Left downwind for 27 lies 1 NM south. Pattern altitude 1,100 ft MSL.</p>
    <p>Lima is the only exit in this exercise. Left off 27, then south to Lake apron. The hold line is 60 m south of the runway centerline.</p>
    {location && <p className="rounded-md border border-border p-2 font-mono text-xs text-[#acf2ff]">
      Position aid · Airplane reference point<br />
      {Math.abs(location[1]).toFixed(1)} m {location[1] > 0 ? "north" : "south"} of runway centerline<br />
      {Math.abs(location[0] - lima.entry[0]).toFixed(1)} m {location[0] > lima.entry[0] ? "east" : "west"} of turn start
    </p>}
    <p className="text-[#f3c580]">GPS only supports Dam–Quarry. It cannot guide you to Copper Lake.</p>
    <Frequencies />
  </section>;
}

export function CopperCard({ controls }: { controls: Controls }) {
  const { input, seat: { copper, endChecks, surface } } = controls;
  const { phase, end, identified, exitSelected, guide } = copper;
  if (end) return <section aria-label="Last checks" className="space-y-3 text-sm">
    <p className="label">Copper Lake</p>
    <h2 className="text-lg font-medium">{end === "secured" ? "Lake apron · Secured"
      : end === "go-around" ? "Positive climb" : "Stopped early"}</h2>
    {endChecks && <dl>{endChecks.rows.map(row => <div key={row.title}
      className="flex flex-wrap items-center justify-between gap-x-3 border-b border-border py-2">
      <dt>{row.title}</dt><dd className="text-[#acf2ff]">{row.state}</dd>
    </div>)}</dl>}
    <p className="text-text-dim">{end === "secured"
      ? "Which cue changed the flight? Compare both plans and your fuel estimate in review."
      : "Check the last receipt and measured position in review. No onward clearance carries over."}</p>
  </section>;
  if (endChecks && surface) return <fieldset className="min-w-0" disabled={!input}>
    <EndChecks checks={endChecks} brake={surface.parkingBrake}
      send={action => input?.enqueue({ kind: "shutdown", action })} />
  </fieldset>;
  return <section className="space-y-3 text-sm leading-5" aria-label="Copper Lake plan">
    <h2 className="text-base font-semibold">Copper Lake · {copper.goingAround ? "Go-around" : title[phase]}</h2>
    {phase === "arrival" ? copper.goingAround ? <p>
      {guide === "climb" ? "Climb assistance" : "Manual control"}. Check the vertical trend. This exercise ends after a positive climb. No landing authority carries forward.
    </p> : <>
      <p>Check the broadcast. Find Mill by the twin stacks and red roof. Call from there for a full stop. Verify the entry and read it back before joining.</p>
      <fieldset className="space-y-1" disabled={!input}>
        <legend>Which runway do you see?</legend>
        <div className="flex flex-wrap gap-1">
          {(["09", "27", null] as const).map(runway => <button key={runway ?? "unknown"} type="button"
            className={key + " flex-1"} aria-pressed={identified === (runway ?? "unsure")}
            onClick={() => input?.enqueue({ kind: "identify", runway })}>{runway ?? "Unsure"}</button>)}
        </div>
      </fieldset>
      <p className="text-text-dim">The simulated pilot can fly one leg at a time. You own the calls, identification and landing decision. Choose Take control to fly manually. Arm flare assistance on final.</p>
      <p>Go around if in doubt. This branch ends with a positive climb. A supported landing continues to assisted rollout.</p>
    </> : phase === "rollout" ? <>
      <p>Monitor speed. Listen to Tower and read back the exit and handoff before selecting Lima. Keep Tower until clear.</p>
      <button type="button" className={key + " w-full"} aria-pressed={exitSelected} disabled={!input || exitSelected}
        onClick={() => input?.enqueue({ kind: "surface", action: "taxi" })}>
        {exitSelected ? "Lima selected" : "Choose Lima"}
      </button>
    </> : phase === "clear" ? <>
      <p>Check that the whole airplane is clear. Follow the handoff, request Lake apron and read back the taxi route.</p>
      <button type="button" className={key + " w-full"} disabled={!input}
        onClick={() => input?.enqueue({ kind: "surface", action: "park" })}>Taxi to stand</button>
    </> : <p>Monitor assisted movement. Brake to stop ends the exercise.</p>}
    {!copper.goingAround && (phase === "arrival" || phase === "rollout") && <details>
      <summary className="min-h-11 cursor-pointer py-2 text-[#acf2ff]">Brief the runway exit</summary>
      <p>Review Lima and the stop beyond the line on Chart. A choice on Card cannot replace instructions or a readback. Without a confirmed exit the simulated pilot will brake to a stop.</p>
    </details>}
  </section>;
}
