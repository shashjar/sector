import { useId, useState } from "react";
import type { Actuation } from "@/lib/practice/flight/input";
import type { Targets } from "@/lib/practice/flight/trafficView";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import type { Look } from "@/lib/practice/flight/projection";
import { grip, titles } from "@/lib/practice/flight/reach";
import type { Hardware } from "@/lib/practice/flight/reach/contact";
import { useControlInput } from "../ControlInput";
import { LowerPanel } from "../cockpit/Cockpit";
import { hold, key, keys, latch, Pedals, Throttle, Trim, Yoke, type Binding } from "../cockpit/Handling";
import type { CockpitCommand, CockpitSeat } from "../cockpit/model";
import Cockpit from "../interior/Cockpit";
import type { Place, Reach } from "./surface";
import { useStack, type StackConnection } from "../stack/useStack";

type Pilot = Readonly<{ signal: AbortSignal; enqueue: (command: CockpitCommand) => boolean; pause: () => void }>;
type Selection = Exclude<Hardware, "fixed">;
type Props = {
  seat: SeatSnapshot;
  settings: Omit<CockpitSeat, "controls">;
  input: Pilot | null;
  stack?: StackConnection;
  initialLook?: Look;
  /** Shared hold ownership with a mounted taxi control strip. */
  controlsBinding?: Binding;
  traffic?: Targets;
  /** Some phases can expose physical positions without accepting changes. */
  handling?: "taxi" | "roll" | "flight" | "approach" | "surface" | "shutdown";
};
const groups: ReadonlyArray<{ id: Place; label: string; controls: readonly Selection[] }> = [
  { id: "wheel", label: "Yoke", controls: ["yoke", "transmit"] },
  { id: "pedals", label: "Pedals", controls: ["leftPedal", "rightPedal"] },
  { id: "switches", label: "Switches", controls: ["battery", "alternator", "avionics", "ignition"] },
  { id: "levers", label: "Engine", controls: ["throttle", "mixture", "parkingBrake", "flapsDeg"] },
  { id: "pedestal", label: "Floor", controls: ["trim", "fuelValve"] },
];

export function available(control: Selection, mode: Props["handling"]) {
  if (mode === "surface") return false;
  if (mode === "shutdown") return control !== "yoke" && control !== "transmit" && control !== "throttle"
    && control !== "leftPedal" && control !== "rightPedal";
  if (!mode || mode === "taxi" || control === "throttle" || control === "yoke" || control === "transmit") return true;
  if (mode === "roll") return control === "leftPedal" || control === "rightPedal" || control === "parkingBrake";
  return control === "trim" || (mode === "approach" && control === "flapsDeg");
}
const gestures: Record<Place, string> = {
  wheel: "Drag down to pull or sideways to turn. Hold the red thumb button to press Transmit.",
  pedals: "Hold the lower pad for rudder. Hold the top of either pedal for linked braking.",
  switches: "Press the upper or lower rocker. Turn the key clockwise and hold for Start.",
  levers: "Drag along a shaft to push or pull. Move the white paddle between its three stops.",
  pedestal: "Roll the aft rim down for nose-up trim. Rotate the fuel handle clockwise to open.",
};
const row = "flex flex-wrap items-center justify-center gap-1";
const tab = "min-h-[44px] min-w-[44px] rounded-md border border-transparent px-1 text-sm text-text-dim hover:bg-surface-2 aria-pressed:border-border-strong aria-pressed:bg-surface-2 aria-pressed:text-text sm:px-3";

function read(id: Selection, { controls: c, indications: p }: SeatSnapshot, transmitHint = "No radio link") {
  const on = (v: boolean) => v ? "on" : "off";
  const bus = p.volts === null ? "Bus dark" : "Bus " + p.volts + " V";
  const degrees = (n: number) => Math.round(n) + "°";
  const rpm = Math.round(p.rpm) + " rpm";
  switch (id) {
    case "battery": case "alternator": return titles[id] + " " + on(c[id]) + " · " + bus;
    case "avionics": return "Avionics " + on(c.avionics) + (p.com.powered ? " · Stack lit" : " · Stack dark");
    case "ignition": return "Key " + c.ignition.toUpperCase() + " · " + rpm;
    case "mixture": return "Mixture " + c.mixture + " · " + rpm;
    case "parkingBrake": return "Parking brake " + (c.parkingBrake ? "set" : "released");
    case "throttle": return "Throttle " + Math.round(100 * c.throttle) + "% · " + rpm;
    case "flapsDeg": return "Selected " + degrees(c.flapsDeg) + " · " +
      (p.flapsDeg === null ? "Indication unavailable" : "Indicated " + degrees(p.flapsDeg));
    case "fuelValve": return "Fuel valve " + (c.fuelValve ? "open" : "closed");
    case "transmit": return (c.ptt ? "Pressed" : "Released") + " · " + transmitHint;
    case "trim": return !c.trim ? "Trim centered" : "Trim " + (c.trim > 0 ? "nose up " : "nose down ") + degrees(Math.abs(c.trim) * 360);
    case "leftPedal": case "rightPedal": return (c.rudder ? (c.rudder < 0 ? "Left" : "Right") : "Centered") +
      " · Brake " + degrees(15 * c.brake);
    case "yoke": return (!c.pitch ? "Centered" : (c.pitch > 0 ? "Pull " : "Push ") + Math.round(Math.abs(c.pitch) * 60) + " mm")
      + " · " + (c.roll ? c.roll < 0 ? "Left " : "Right " : "") + degrees(Math.abs(c.roll) * 90);
  }
}

type EquivalentProps = { id: Selection; binding: Binding; seat: SeatSnapshot; assisted: boolean; shutdown?: boolean };
export function Equivalent({ id, binding, seat: { controls: c }, assisted, shutdown }: EquivalentProps) {
  const command = (title: string, action: Actuation, selected: boolean) =>
    <button {...binding.button(action, keys)} aria-pressed={selected} className={latch + " px-3"}>{title}</button>;
  switch (id) {
    case "battery": case "alternator": case "avionics":
      return <div className={row}>{command("On", { kind: "set", control: id, value: true }, c[id])}
        {command("Off", { kind: "set", control: id, value: false }, !c[id])}</div>;
    case "ignition":
      return <div className={row}>
        {command("Off", { kind: "set", control: id, value: "off" }, c.ignition === "off")}
        {command("Run", { kind: "set", control: id, value: "run" }, c.ignition === "run")}
        {!shutdown && <button {...binding.button(hold("start"), keys)} aria-pressed={c.ignition === "start"} className={key + " px-3"}>Hold Start</button>}
      </div>;
    case "mixture":
      return <div className={row}>{command("Pull to cutoff", { kind: "set", control: id, value: "cutoff" }, c.mixture === "cutoff")}
        {command("Push to run", { kind: "set", control: id, value: "run" }, c.mixture === "run")}</div>;
    case "parkingBrake":
      return <div className={row}>{command("Pull to set", { kind: "set", control: id, value: true }, c.parkingBrake)}
        {command("Push to release", { kind: "set", control: id, value: false }, !c.parkingBrake)}</div>;
    case "fuelValve":
      return <div className={row}>{command("Close", { kind: "set", control: id, value: false }, !c.fuelValve)}
        {command("Open", { kind: "set", control: id, value: true }, c.fuelValve)}</div>;
    case "flapsDeg":
      return <div className={row}>{([0, 10, 20] as const).map(value => (
        <button key={value} {...binding.button({ kind: "set", control: id, value }, keys)}
          aria-pressed={c.flapsDeg === value} className={latch + " px-3"}>{value}°</button>
      ))}</div>;
    case "yoke": return <Yoke input={binding} controls={c} assisted={assisted} />;
    case "throttle": return <Throttle input={binding} value={c.throttle} />;
    case "trim": return <Trim input={binding} controls={c} />;
    case "leftPedal": case "rightPedal": return <Pedals input={binding} controls={c} />;
    case "transmit":
      return <button {...binding.button(hold("transmit"), keys)} aria-pressed={c.ptt} className={key + " px-3"}>Hold Transmit</button>;
  }
}

/** The private flight room owns time and settings. This adapter owns only the
 * selected hardware, gesture help and one shared input binding for both views. */
export function ReachDeck({ seat, settings, input, stack, initialLook, controlsBinding, traffic, handling }: Props) {
  const reading = useId();
  const radios = useStack(stack, seat.indications, input);
  const [selected, select] = useState<Selection | null>(null);
  const [message, setMessage] = useState<{ signal?: AbortSignal; text: string; untilPaint?: boolean } | null>(null);
  const explain = (text: string) => setMessage(text ? { signal: input?.signal, text } : null);
  const notice = message?.signal === input?.signal ? message?.text : null;
  const [help, hints] = useState(false);
  const assisted = settings.assist === "yoke";
  const canReach = (id: Selection) => available(id, handling);
  const choices = handling
    ? groups.map(item => ({ ...item, controls: item.controls.filter(canReach) })).filter(item => item.controls.length)
    : groups;
  const group = choices.find(g => selected && g.controls.includes(selected));
  const local = useControlInput({
    active: !!input && !controlsBinding, signal: input?.signal, send: frame => input?.enqueue({ kind: "control", frame }) ?? false,
    pause: () => input?.pause(),
  });
  const binding = controlsBinding ?? local;
  const { controls } = seat;
  const transfer = (
    <button className={key + " px-3"} disabled={!input}
      onKeyDown={event => { if (event.repeat && event.key === "Enter") event.preventDefault(); }}
      onClick={() => {
        if (input && !input.signal.aborted && !input.enqueue({ kind: "handoff", yoke: assisted ? "pilot" : "assist" })) input.pause();
        explain("");
      }}>{assisted ? "Take yoke" : "Assist yoke"}</button>
  );
  function choose(control: Selection) {
    select(control);
    explain("");
  }
  const reach: Reach = {
    look: settings.look,
    stack: radios,
    close() { select(null); explain(""); },
    clearNotice() { setMessage(null); },
    graphicsLost() { input?.pause(); },
    // Taxi and flight share live input with the main control strip.
    // Keep that strip available in text while the aircraft is moving.
    pauseToRetry: !!controlsBinding && !!input,
    settled() {
      if (message?.untilPaint) setMessage(null);
      if (radios?.waiting) radios.wait(false);
    },
    start(event, hit, again) {
      if (hit === "waiting") return setMessage({
        signal: input?.signal, text: "View changing. Try again when steady.", untilPaint: true,
      });
      if (hit.control !== "fixed") {
        if (!canReach(hit.control)) return explain("This setting is fixed during this part of the flight.");
        choose(hit.control);
      }
      if (!input) return explain("Paused. Resume to move a control.");
      const movement = grip(hit, controls, assisted, handling !== "shutdown");
      if ("unavailable" in movement) return explain(movement.unavailable);
      const { initial, drag, sameTarget } = movement;
      binding.pointer(event, initial, {
        atRest: true,
        drag: drag ? e => drag({ x: e.clientX, y: e.clientY }) : undefined,
        sameTarget: sameTarget ? e => {
          const next = again(e.clientX, e.clientY);
          return !!next && sameTarget(next);
        } : undefined,
      });
    },
    dock: (inspect, tools) => (
      <section aria-label="Reach controls" className="border-y border-border bg-surface px-1 py-1 text-sm">
        {notice && <p role="status" className="px-2 py-1 text-center text-accent-bright">{notice}</p>}
        {selected && !group && <div className={row}>
          <p className="text-text-dim">Fixed for this phase.</p>{tools}
        </div>}
        {selected && group && (
          <div className="mx-auto max-w-4xl space-y-1 border-b border-border pb-1">
            <div className={row}>
              <p id={reading} className="px-2 font-mono text-text tabular-nums" data-setting>
                {read(selected, seat, stack && (stack.transmitHint ?? "Use Your call for text"))}
              </p>
              {tools}
              <button className={tab} aria-pressed={help} onClick={() => hints(!help)}>Gestures</button>
            </div>
            {help && <p className="text-center text-text-dim">{handling === "shutdown" && group.id === "switches"
              ? "Press the upper or lower rocker. Turn the key counterclockwise to Off. The starter is unavailable."
              : gestures[group.id]}</p>}
            <div className={row + " sm:gap-x-6"}>
              {group.id !== "pedals" && (
                <div className={row} role="group" aria-label="Selected hardware">
                  {group.controls.map(id => <button key={id} className={tab} aria-pressed={selected === id}
                    aria-describedby={selected === id ? reading : undefined}
                    onClick={() => choose(id)}>{titles[id]}</button>)}
                </div>
              )}
              <div className={"w-full max-w-md text-center " + (group.id === "pedals" || selected === "throttle"
                ? "" : "sm:w-auto sm:min-w-48")} role="group"
                aria-label={titles[selected] + " actions"} aria-describedby={reading}>
                <Equivalent id={selected} seat={seat} binding={binding} assisted={assisted} shutdown={handling === "shutdown"} />
              </div>
            </div>
          </div>
        )}
        <div role="group" aria-label="Look at controls" className={row}>
          {choices.map(g => (
            <button key={g.id} className={tab} aria-pressed={group === g}
              onClick={() => { choose(g.controls[0]); inspect(g.id); }}>{g.label}</button>
          ))}
          {radios && <button className={tab} onClick={() => { select(null); explain(""); inspect("com1"); }}>Radios</button>}
          {assisted && <span className="px-2 text-accent-bright">Yoke assisted</span>}
          {(!handling || assisted) && (assisted || group?.id === "wheel") && transfer}
        </div>
      </section>
    ),
    fallback: handling === "shutdown" || handling === "surface" ? (
      <p className="p-3 text-sm">{handling === "shutdown" ? "Use Card to work the switches and check the indications."
        : "Simulated pilot handling. Use Chart for position and Card for the route."}</p>
    ) : (
      <div className="mx-auto grid max-w-4xl gap-3 p-3 md:grid-cols-2">
        <section aria-label="Flight controls" className="space-y-3 rounded-xl border border-border bg-surface p-3">
          <div className={row}><span>{assisted ? "Yoke assisted" : "Manual yoke"}</span>{(!handling || assisted) && transfer}</div>
          <Yoke input={binding} controls={controls} assisted={assisted} />
          {canReach("leftPedal") && <Pedals input={binding} controls={controls} />}
          {canReach("trim") && <Trim input={binding} controls={controls} />}
          <Throttle input={binding} value={controls.throttle} />
          {canReach("parkingBrake") && <Equivalent id="parkingBrake" binding={binding} seat={seat} assisted={assisted} />}
        </section>
        {canReach("battery") && <LowerPanel input={binding} seat={{ ...settings, controls }} />}
      </div>
    ),
  };
  return <Cockpit seat={seat} traffic={traffic} signal={input?.signal} reach={reach} initialLook={initialLook} />;
}
