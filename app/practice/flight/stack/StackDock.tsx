import { useState, type ReactNode } from "react";
import { mhz, specialCode } from "@/lib/practice/avionics";
import { routeCom } from "@/lib/practice/flight/com";
import { gpsFix, navigationStatus, needleText, type StackId } from "@/lib/practice/flight/interior/panel";
import { positionLabel, type FrequencyId } from "@/lib/practice/flight/stack";
import { label } from "../../avionics/styles";
import { key, pair, Push, Rotary, row } from "./Keys";
import type { StackBinding } from "./useStack";

type Bound = { binding: StackBinding };
type Props = Bound & { unit: StackId; select: (id: StackId) => void; tools?: ReactNode };
const titles = { audio: "Audio", com1: "COM 1", com2: "COM 2", navigator: "Route", transponder: "Code" };
const screen = "min-w-0 rounded-md border border-border bg-[#080f14] px-2 py-1 font-mono text-sm text-[#a8f4fb] tabular-nums";
const digits = ["0", "1", "2", "3", "4", "5", "6", "7"] as const;
const note = "text-center text-sm text-text-dim";
const band = "grid min-w-0 items-center gap-1 @min-[42rem]:grid-cols-2 @min-[42rem]:gap-4";

function Routing({ binding }: Bound) {
  const { transmit, receive } = routeCom(binding.panel.com);
  const listen = receive.map(path => path.com).join(" + ");
  return (
    <span className="font-mono text-xs text-[#a8f4fb]">
      {transmit ? "TX selected " + transmit.com + " · " + mhz(transmit.channelKHz) : "No TX path"}
      {" · RX " + (listen || "none")}
      {binding.panel.com.audio.volume === 0 && " · Muted"}
    </span>
  );
}

function Tuner({ binding, id }: Bound & { id: FrequencyId }) {
  const { panel: p, edit } = binding;
  const nav = id === "nav", name = nav ? "NAV" : titles[id];
  const channel = nav ? p.nav : p.com.radio[id === "com1" ? 1 : 2];
  const lit = p.com.powered;
  const standby = lit ? channel.standby : "Dark";
  return (
    <div className={band} role="group" aria-label={name + " tuner"}>
      <div className="grid min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-1 text-center">
        <div className={screen}>
          <span className={label + " block tracking-normal!"}>{name} active</span>
          <output aria-label={name + " active MHz"} className="text-base">{lit ? mhz(channel.active) : "Dark"}</output>
        </div>
        <Push id={`${id}-transfer`} name={"Transfer " + name} binding={binding}><span aria-hidden="true" className="text-xl">⇄</span></Push>
        <div className={screen + " text-accent-bright!"}>
          {edit && lit ? (
            <>
              <button type="button" className="min-h-[44px] min-w-[44px]" onClick={() => edit(id)}
                aria-label={"Edit " + name + " standby MHz, " + standby}>
                <span className={label + " block tracking-normal! underline"}>Standby</span>{standby}
              </button>
              <span role="status" className="sr-only">{name} standby {standby} MHz</span>
            </>
          ) : (
            <><span className={label + " block tracking-normal!"}>Standby</span>
              <output aria-label={name + " standby MHz"} className="text-base">{standby}</output></>
          )}
        </div>
      </div>
      <div className={pair}>
        <Rotary binding={binding} id={`${id}-outer`} name="Outer" unit={name + " outer MHz"} value="MHz" />
        <Rotary binding={binding} id={`${id}-inner`} name="Inner" unit={name + " inner kHz"} value={nav ? "50 kHz" : "25 kHz"} />
      </div>
    </div>
  );
}

function Audio({ binding }: Bound) {
  const { audio, powered } = binding.panel.com;
  return (
    <>
      <div className={band}>
        <div className={pair}>
          <Rotary binding={binding} id="mic" name="MIC" unit="MIC selection" value={"COM " + audio.mic} />
          <Rotary binding={binding} id="volume" name="Volume" unit="volume" value={audio.volume + "%"} />
        </div>
        <div className={pair}>
          {([1, 2] as const).map(id => (
            <Push key={id} id={`monitor${id}`} binding={binding} name={"Monitor COM " + id}
              toggled={powered ? audio.monitor[id] : undefined} />
          ))}
        </div>
      </div>
      <p className={note}>MIC also selects that receiver. Monitor adds a receiver. Zero volume mutes both.</p>
    </>
  );
}

function Route({ binding }: Bound) {
  const { panel: p, paint: { selector: s } } = binding;
  const lit = p.com.powered;
  const position = lit && s ? positionLabel(s, p.draft.length) : "—";
  const active = p.leg === null ? "None" : p.loaded.slice(p.leg, p.leg + 2).join(" → ");
  const fix = gpsFix(p);
  const hint = lit && s && (s.leg === null ? s.loadIssue :
    !s.supported ? "Only DAM → QUARRY can be activated." : null);
  return (
    <>
      <div className={band}>
        <div className={screen}>
          <div role="status">
            {lit ? <>
              <p>Draft · {p.draft.join(" → ") || "Empty"}</p>
              <p>Loaded · {p.loaded.join(" → ") || "Empty"}</p>
              <p>{p.gpsPassed ? "Ended" : "Active"} · {active}
                {p.leg !== null && p.loaded.length > 2 && " · Leg " + (p.leg + 1)}
              </p>
            </> : "Dark"}
          </div>
          {fix && <p className="text-base font-semibold text-[#beffaf]" aria-live="off">
            <span className="sr-only">To {fix.to} </span>{fix.distance} · <span className="inline-block" aria-hidden="true">BRG {fix.bearing}M</span>
            <span className="sr-only">Bearing {fix.bearing} magnetic</span>
          </p>}
          {lit && <p className={p.deviation === null ? "text-accent-bright" : ""}>
            <span role="status">{navigationStatus(p)}</span>
            {p.deviation !== null && <span aria-live="off"> · {needleText(p.deviation)}</span>}
          </p>}
          {lit && <p className="border-t border-border" role="status"><Routing binding={binding} /></p>}
        </div>
        <div className={pair}>
          <Rotary binding={binding} id="navigator-outer" name="Position" unit="route position" value={position} />
          <Rotary binding={binding} id="navigator-inner" name="Fix" unit="route fix" value={lit && s ? s.fix : "—"} />
        </div>
      </div>
      {/* Retire an unfinished Space or pointer press when display power
          changes. Its release must never reach a newly ready navigator. */}
      <div className={row} key={lit ? "ready" : "dark"}>
        {([["add", "Add"], ["del", "Delete"], ["load", "Load"], ["act", "Activate"],
          ["src", "Source"], ["cxl", "Cancel"]] as const).map(([id, name]) => (
          <Push key={id} id={`navigator-${id}`} binding={binding} name={name} />
        ))}
      </div>
      {lit && <p role="status" className={note}>{hint || (fix
        ? "BRG is the magnetic bearing to the fix. The CDI follows the loaded course."
        : p.gpsPassed ? "To use GPS again, select DAM → QUARRY and press Activate within the leg."
          : "Position selects an insertion point or a loaded leg. Source selects NAV or GPS.")}</p>}
    </>
  );
}

function Code({ binding }: Bound) {
  const { xpdr: x, com } = binding.panel;
  return (
    <>
      <div className={band}>
        <div role="status" className={screen + " text-center text-base"}>
          {com.powered ? <>
            <span>Code {x.code}</span> · <span className="text-accent-bright">Entry {x.pending.padEnd(4, "·")}</span>
            {specialCode(x.code) && <span> · Special selection</span>}
          </> : "Dark"}
        </div>
        <div className={pair}>
          <Rotary binding={binding} id="mode" name="Mode" unit="transponder mode" value={x.mode} />
          <div className={row}>
            <Push binding={binding} id="clear" name="Clear last" />
            <Push binding={binding} id="cancel" name="Cancel" />
          </div>
        </div>
      </div>
      <div className="mx-auto grid max-w-xl grid-cols-4 gap-1 @min-[25rem]:grid-cols-8">
        {digits.map(d => <Push key={d} id={`digit-${d}`} name={d} binding={binding} />)}
      </div>
      <p className={note}>Four digits set the code. Mode selection only. No altitude reporting.</p>
    </>
  );
}

export function StackDock({ binding, unit, select, tools }: Props) {
  const { active, paint, panel } = binding;
  // Keep routing beside the live bearing in a short, scrollable viewport.
  const inlineRoute = unit === "navigator" && panel.com.powered;
  return (
    <section aria-label="Radio stack" className="@container min-w-0 space-y-1 border-y border-border bg-surface p-1 text-sm [overflow-wrap:anywhere]">
      <div className={row + " justify-evenly! [&_[aria-label=Inspection]]:flex-wrap"}>
        {tools}
        {(!active || !inlineRoute) && <div className={row} role="status">
          {!active && <span className="text-accent-bright">Paused</span>}
          {!panel.com.powered && <span className="text-accent-bright">Avionics {paint.avionics} · Displays dark</span>}
          {panel.com.powered && !inlineRoute && <Routing binding={binding} />}
        </div>}
      </div>
      <div role="group" aria-label="Choose a radio unit" className={row}>
        {(Object.keys(titles) as StackId[]).map(id => (
          <button key={id} type="button" className={key + " sm:px-3"} aria-pressed={id === unit}
            onClick={() => { binding.cancel(); select(id); }}>{titles[id]}</button>
        ))}
      </div>
      <fieldset className="mx-auto min-w-0 max-w-4xl space-y-1" key={active ? "live" : "paused"} disabled={!active}>
        <legend className="sr-only">{titles[unit]} controls</legend>
        {unit === "audio" && <Audio binding={binding} />}
        {unit === "com1" && <><Tuner id="com1" binding={binding} /><Tuner id="nav" binding={binding} /></>}
        {unit === "com2" && <Tuner id="com2" binding={binding} />}
        {unit === "navigator" && <Route binding={binding} />}
        {unit === "transponder" && <Code binding={binding} />}
      </fieldset>
      <p className={note} role="status">
        {!active ? "Resume to use the controls." : binding.waiting ? "View changing. Try again when steady."
          : tools ? "Turn a knob around its center or use − and +. Slide off a key to cancel."
          : "Arrows step a focused dial. Press Enter for a key."}
      </p>
    </section>
  );
}

export function TextStack({ binding, initial }: Bound & { initial?: StackId }) {
  const [unit, select] = useState<StackId>(initial ?? "com1");
  return <StackDock binding={binding} unit={unit} select={select} />;
}
