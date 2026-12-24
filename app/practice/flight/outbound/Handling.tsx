import type { Actuation } from "@/lib/practice/flight/input";
import { hold, key, keys, latch, type Binding } from "../cockpit/Handling";
import type { Controls } from "./FlightDeck";

const power = (percent: number): Actuation => ({ kind: "set", control: "throttle", value: percent / 100 });
const trim = (steps: number): Actuation => ({ kind: "set", control: "trim", value: steps / 24 });
const yoke = hold("pitch");
const small = 14 / 36;
const pull = hold("pitch", small), push = hold("pitch", -small);
const pedals = { ...keys, ArrowLeft: hold("rudder", -1), ArrowRight: hold("rudder"), i: power(0) };
const rotate = { ...pedals, ArrowDown: yoke, f: power(100) };
const airborne = {
  p: keys.p, i: power(0), f: power(100), h: power(50), c: power(85), z: trim(0), x: trim(14), t: trim(21),
  ArrowDown: pull, ArrowUp: push, ArrowLeft: hold("roll", -1), ArrowRight: hold("roll"),
  a: hold("roll", -.2), d: hold("roll", .2), r: yoke,
};
const button = key + " text-xs! sm:text-sm! leading-tight!";
const grid = "grid grid-cols-4 gap-1 @max-[14rem]:grid-cols-2";
const value = (x: number | null, places = 0) => x === null ? "—" : x.toFixed(places);
const clock = (ticks: number) => (ticks / 20).toFixed(1) + "s";

export function mode({ seat: { inFlight, motion } }: Controls) {
  if (inFlight) return "flight";
  return motion === "taxi" ? "taxi" : "roll";
}

function Scan({ controls }: { controls: Controls }) {
  const { tick, seat } = controls;
  const { reading: { readings: r }, settings: { controls: c }, surface, rollAt, releaseAt } = seat;
  const phase = mode(controls);
  const heading = r.headingMagDeg === null ? "—" : String(Math.round(r.headingMagDeg) % 360).padStart(3, "0");
  const setting = Math.round(c.trim * 24);
  // Use the actual instrument outputs, including loss and lag. The surface
  // ruler and elapsed time are separate, explicitly supplied aids.
  const readings = [
    ["IAS", value(r.airspeedKt), "kt"], ["HDG", heading, "°M"],
    ["ALT", value(r.altitudeFtMsl), "ft"], ["VSI", value(r.verticalFpm), "fpm"],
    ["RPM", value(r.rpm), ""], ["PWR", value(c.throttle * 100), "%"],
    ...(surface ? [
      ["GND", value(surface.speedMps, 1), "m/s"],
      phase === "taxi" ? [surface.northM < 0 ? "S of 27" : "N of 27", value(Math.abs(surface.northM), 1), "m"] : ["ROLL", rollAt ? clock(tick - rollAt + 1) : "—", ""],
    ] : [
      ["PITCH", value(r.pitchDeg, 1), "°"], ["BANK", value(r.bankDeg, 1), "°"],
      ["TRIM", (setting > 0 ? "+" : "") + setting, ""],
      ...(releaseAt && tick - releaseAt < 600 ? [["AIR", clock(tick - releaseAt), ""]] : []),
    ]),
  ];
  return <dl aria-label="Instrument scan and movement aids"
    className="grid grid-cols-4 gap-x-1 gap-y-0.5 font-mono text-[0.75rem] leading-4 tabular-nums @max-[14rem]:grid-cols-2 @min-[24rem]:grid-cols-5 @min-[52rem]:flex @min-[52rem]:justify-around @min-[52rem]:text-sm">
    {readings.map(([name, reading, unit]) => <div key={name} className="flex flex-wrap items-baseline justify-center gap-x-1">
      <dt className="text-[0.65rem] text-text-dim">{name}</dt>
      <dd className="font-medium text-[#c6f5fa]">{reading}<span className="text-[0.65rem] text-text-dim">{unit}</span></dd>
    </div>)}
  </dl>;
}

export function Handling({ controls, binding }: { controls: Controls; binding: Binding }) {
  const { seat, input, stage } = controls;
  const { controls: c } = seat.settings;
  const phase = mode(controls);
  const taxi = phase === "taxi", flight = phase === "flight";
  // Only the two persistent buttons own rotation shortcuts. Dropping a
  // focused brake or pedal on liftoff must never terminate a held pull.
  const shortcuts = flight ? airborne : taxi ? pedals : rotate;
  const latches = taxi ? [0, 10, 30] : flight ? [100, 50, 85] : [100, 0];
  return <section aria-label="Flight controls" className="@container space-y-1 bg-[#0d171f] p-1.5">
    <Scan controls={controls} />
    <div className={grid + (flight ? " @min-[46rem]:grid-cols-12" : " @min-[34rem]:grid-cols-8")}>
      {latches.map(n => <button key={"p" + n} {...binding.button(power(n), !flight && !n ? pedals : shortcuts)}
        aria-label={"Throttle " + (n ? n + "%" : "idle")} aria-pressed={c.throttle === n / 100} className={latch + " text-xs!"}>
        {n === 100 ? "Full" : n ? n + "%" : "Idle"}
      </button>)}
      {/* Preserve this physical button and its pointer capture over liftoff. */}
      {!taxi && <button key="yoke" {...binding.button(yoke, shortcuts)}
        aria-pressed={c.pitch === 1} className={button}>Full pull</button>}
      {!flight && <>
        <button {...binding.button({ kind: "set", control: "parkingBrake", value: !c.parkingBrake }, pedals)}
          aria-pressed={c.parkingBrake} aria-label="Parking brake" className={button}>{c.parkingBrake ? "Park set" : "Park off"}</button>
        <button {...binding.button(pedals.ArrowLeft, pedals)} className={button} aria-pressed={c.rudder < 0}>Left</button>
        <button {...binding.button(pedals.b, pedals)} className={button} aria-pressed={c.brake > 0}>Brake</button>
        <button {...binding.button(pedals.ArrowRight, pedals)} className={button} aria-pressed={c.rudder > 0}>Right</button>
        {taxi ? <button className={button} disabled={!input || !(seat.turning || seat.canTurn)} aria-pressed={seat.turning}
          onClick={() => input?.enqueue({ kind: "turn", active: !seat.turning })}>{seat.turning ? "Cancel" : "Left to W"}</button>
          : <button type="button" className={button + " border-[#aa6c51]! bg-[#381e17]! text-[#ffd4b8]!"}
            onPointerDown={event => event.preventDefault()}
            disabled={!input || stage !== "rolling"} onClick={() => input?.enqueue({ kind: "reject" })}>
            {stage === "rejecting" ? "Rejecting" : "Reject"}
          </button>}
      </>}
      {flight && <>
        <button {...binding.button(airborne.ArrowLeft, shortcuts)} aria-pressed={c.roll < 0} className={button}>Bank L</button>
        <button {...binding.button(push, shortcuts)} aria-pressed={c.pitch < 0} className={button}>Push 23 mm</button>
        <button {...binding.button(pull, shortcuts)} aria-pressed={c.pitch === small} className={button}>Pull 23 mm</button>
        <button {...binding.button(airborne.ArrowRight, shortcuts)} aria-pressed={c.roll > 0} className={button}>Bank R</button>
        {[0, 14, 21].map(n => <button key={n} {...binding.button(trim(n), shortcuts)}
          aria-pressed={c.trim === n / 24} className={button}>Trim {n ? "+" + n : "0"}</button>)}
        <button className={button} disabled={!input || seat.leveling} aria-pressed={seat.leveling}
          onPointerDown={event => event.preventDefault()}
          title="Assist roll to zero bank. You choose when to roll out."
          onClick={() => input?.enqueue({ kind: "wingsLevel" })}>{seat.leveling ? "Leveling" : "Level wings"}</button>
      </>}
    </div>
  </section>;
}
