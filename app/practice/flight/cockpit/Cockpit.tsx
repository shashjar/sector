import type { ReactNode } from "react";
import type { Actuation } from "@/lib/practice/flight/input";
import { useControlInput } from "../ControlInput";
import { hold, key, keys, latch, line, Pedals, readout, row, Throttle, Trim, Yoke, type Binding } from "./Handling";
import type { CockpitCommand, CockpitSeat } from "./model";

type Props = Readonly<{
  seat: CockpitSeat;
  active: boolean;
  signal?: AbortSignal;
  enqueue: (command: CockpitCommand) => boolean;
  pause: () => void;
  outside: (input: Binding) => ReactNode;
  instruments: ReactNode;
}>;

const columns = "grid gap-3 @min-[32rem]:grid-cols-2";
const panel = "min-w-0 rounded-xl border border-border bg-surface p-3";
const title = "font-mono text-xs tracking-wider uppercase text-text-dim";
const separator = "space-y-1.5 border-t border-border pt-3";
const look = { ...keys, ArrowLeft: keys.q, ArrowRight: keys.e };
const flaps = (value: 0 | 10 | 20): Actuation => ({ kind: "set", control: "flapsDeg", value });

export function LowerPanel({ input, seat }: { input: Binding; seat: CockpitSeat }) {
  const c = seat.controls;
  const detents = {
    ...keys, ArrowUp: flaps(c.flapsDeg === 20 ? 10 : 0), ArrowDown: flaps(c.flapsDeg === 0 ? 10 : 20),
  };
  const mixture = c.mixture === "run";
  return (
    <section aria-label="Lower panel" className={panel + " space-y-3"}>
      <h2 className={title}>Electrical switches</h2>
      <div className={row}>
        {(["battery", "alternator", "avionics"] as const).map(control => (
          <button key={control} {...input.button({ kind: "set", control, value: !c[control] }, keys)}
            className={latch} aria-pressed={c[control]} aria-label={control[0].toUpperCase() + control.slice(1)}>
            <span className="block capitalize">{control}</span>
            <span className="flex items-center justify-center gap-1.5 font-mono uppercase">
              <span aria-hidden className="relative block h-5 w-3 rounded-sm border border-current">
                <span className={"absolute inset-x-px h-1.5 bg-current " + (c[control] ? "top-px" : "bottom-px")} />
              </span>
              {c[control] ? "On" : "Off"}
            </span>
          </button>
        ))}
      </div>
      <div className={separator}>
        <div className={line}>
          <h3>Ignition</h3>
          <span className={readout + " uppercase"}>{c.ignition}</span>
        </div>
        <div role="group" aria-label="Ignition" className={row}>
          {(["off", "run"] as const).map(value => (
            <button key={value} {...input.button({ kind: "set", control: "ignition", value }, keys)}
              aria-pressed={c.ignition === value} className={latch}>{value === "off" ? "Off" : "Run"}</button>
          ))}
          <button {...input.button(hold("start"), keys)} aria-pressed={c.ignition === "start"} className={key}>Hold Start</button>
        </div>
      </div>
      <div className={row}>
        <button {...input.button({ kind: "set", control: "fuelValve", value: !c.fuelValve }, keys)}
          aria-label="Fuel valve open" aria-pressed={c.fuelValve} className={latch}>
          Fuel valve<span className="block font-mono uppercase">{c.fuelValve ? "Open" : "Closed"}</span>
        </button>
        <button {...input.button({ kind: "set", control: "mixture", value: mixture ? "cutoff" : "run" }, keys)}
          aria-label="Mixture at run" aria-pressed={mixture} className={latch}>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-full border border-red-300 bg-red-900" />
            Mixture
          </span>
          <span className="block font-mono uppercase">{mixture ? "Run" : "Cutoff"}</span>
        </button>
      </div>
      <div className={separator}>
        <div className={line}>
          <h3>Flap selector</h3>
          <span className={readout}>{c.flapsDeg}° selected</span>
        </div>
        <div role="group" aria-label="Flap selector" className={row}>
          {([0, 10, 20] as const).map(value => (
            <button key={value} {...input.button(flaps(value), detents)}
              aria-pressed={c.flapsDeg === value} className={latch}>{value}°</button>
          ))}
        </div>
      </div>
      <div className={separator + " " + line}>
        <span className="text-text-dim">Avionics power {seat.power.avionics ? "on" : "off"}</span>
        <button {...input.button(hold("transmit"), keys)} aria-pressed={c.ptt} className={key + " px-3"}>
          Hold Transmit
        </button>
      </div>
    </section>
  );
}

/** Text and touch controls for the same seat shown by the outside view.
 * Share the binding with picked surfaces so each axis has just one owner. */
export function Cockpit({ seat, active, signal, enqueue, pause, outside, instruments }: Props) {
  const input = useControlInput({ active, signal, pause, send: frame => enqueue({ kind: "control", frame }) });
  const c = seat.controls;
  const assisted = seat.assist === "yoke";
  return (
    <div className="@container space-y-2 [overflow-wrap:anywhere] md:space-y-3">
      <div className={columns}>
        <section aria-label="Outside reference" tabIndex={0} className={panel + " space-y-2"}>
          {outside(input)}
          <div className={row}>
            <button {...input.button(keys.q, look)} aria-pressed={seat.look < 0} className={key}>Look left</button>
            <button {...input.button(keys.v, look)} className={key}>Center</button>
            <button {...input.button(keys.e, look)} aria-pressed={seat.look > 0} className={key}>Look right</button>
          </div>
        </section>
        <section aria-label="Instruments" tabIndex={0} className={panel}>{instruments}</section>
      </div>
      <div className={columns + " px-1"}>
        <Throttle value={c.throttle} input={input} />
        <Pedals controls={c} input={input} />
      </div>
      <div className="grid gap-3 @min-[36rem]:grid-cols-2">
        <section aria-label="Flight controls" className={panel + " space-y-3"}>
          <div className={line}>
            <h2 className={title}>Yoke · {assisted ? "Assisted" : "Manual"}</h2>
            <button type="button" disabled={!active} className={key + " px-3"} onClick={() => {
              if (active && !signal?.aborted && !enqueue({ kind: "handoff", yoke: assisted ? "pilot" : "assist" })) pause();
            }}>{assisted ? "Take yoke" : "Assist yoke"}</button>
          </div>
          <Yoke input={input} controls={c} assisted={assisted} />
          <Trim input={input} controls={c} />
          <div className={separator}>
            <button {...input.button({ kind: "set", control: "parkingBrake", value: !c.parkingBrake }, keys)}
              aria-pressed={c.parkingBrake} aria-label="Parking brake" className={latch + " " + line + " w-full px-3"}>
              Parking brake<span className="font-mono uppercase">{c.parkingBrake ? "Set" : "Released"}</span>
            </button>
          </div>
          <p className="text-sm leading-relaxed text-text-dim">
            Focus the yoke or pedals. Hold B to brake or Q / E to look. Press P to pause.
          </p>
        </section>
        <LowerPanel input={input} seat={seat} />
      </div>
    </div>
  );
}
