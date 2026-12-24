import type { Actuation } from "@/lib/practice/flight/input";
import { hold, key, keys, latch, type Binding } from "../cockpit/Handling";
import { speed } from "../ramp/motion";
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
const value = (x: number | null, places = 0) => {
  if (x === null) return "—";
  const reading = x.toFixed(places);
  return Number(reading) === 0 ? (0).toFixed(places) : reading;
};
const clock = (ticks: number) => (ticks / 20).toFixed(1) + "s";

export function mode({ seat: { inFlight, motion } }: Controls) {
  if (inFlight) return "flight";
  return motion === "taxi" ? "taxi" : "roll";
}

type FlightStrip = Pick<Controls["seat"], "reading" | "settings" | "leveling"> & {
  guided?: boolean; approach?: boolean;
  tick: number; binding: Binding; level: (() => void) | null;
};
type Strip = FlightStrip & { departure?: Controls };

function Scan({ tick, reading, settings, departure, approach }: Strip) {
  const { readings: r } = reading, { controls: c } = settings;
  const { surface, rollAt, releaseAt } = departure?.seat ?? {};
  const phase = departure && mode(departure);
  const heading = r.headingMagDeg === null ? "—" : String(Math.round(r.headingMagDeg) % 360).padStart(3, "0");
  const setting = Math.round(c.trim * 24);
  // Use the actual instrument outputs, including loss and lag. The surface
  // ruler and elapsed time are separate, explicitly supplied aids.
  const readings = [
    ["IAS", value(r.airspeedKt), "kt"], ["HDG", heading, "°M"],
    ["ALT", value(r.altitudeFtMsl), "ft"], ["VSI", value(r.verticalFpm), "fpm"],
    ["RPM", value(r.rpm), ""], ["PWR", value(c.throttle * 100), "%"],
    ...(surface ? [
      ["GND", speed(surface.speedMps, 1), "m/s"],
      phase === "taxi" ? [surface.northM < 0 ? "S of 27 centerline" : "N of 27 centerline", value(Math.abs(surface.northM), 1), "m"] : ["ROLL", rollAt ? clock(tick - rollAt + 1) : "—", ""],
    ] : [
      ["PITCH", value(r.pitchDeg, 1), "°"], ["BANK", value(r.bankDeg, 1), "°"],
      ["TRIM", (setting > 0 ? "+" : "") + setting, ""],
      ...(approach || departure?.stage === "inbound" ? [["FLAPS", value(r.flapsDeg), "°"]] : []),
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
  const { seat, input, tick } = controls;
  return <ControlStrip departure={controls} tick={tick} binding={binding} reading={seat.reading}
    settings={seat.settings} leveling={seat.leveling} level={input && (() => input.enqueue({ kind: "wingsLevel" }))} />;
}

export function AirborneHandling(props: FlightStrip) {
  return <ControlStrip {...props} />;
}

function ControlStrip(props: Strip) {
  const { binding, leveling, level, settings: { controls: c }, departure } = props;
  const phase = departure ? mode(departure) : "flight";
  const taxi = phase === "taxi", flight = phase === "flight";
  // A fractional correction by the simulated pilot is visible on the
  // physical yoke. It does not mean a full-travel button is held down.
  const guided = props.guided || departure?.stage === "inbound" && departure.seat.arrival.guide !== "off";
  // Only the two persistent buttons own rotation shortcuts. Dropping a
  // focused brake or pedal on liftoff must never terminate a held pull.
  const shortcuts = flight ? airborne : taxi ? pedals : rotate;
  const latches = taxi ? [0, 10, 30] : flight ? [100, 50, 85] : [100, 0];
  return <section aria-label="Flight controls" className="@container space-y-1 bg-[#0d171f] p-1.5">
    <Scan {...props} />
    <div className={grid + (flight ? " @min-[46rem]:grid-cols-12" : " @min-[34rem]:grid-cols-8")}>
      {latches.map(n => <button key={"p" + n} {...binding.button(power(n), !flight && !n ? pedals : shortcuts)}
        aria-label={"Throttle " + (n ? n + "%" : "idle")} aria-pressed={c.throttle === n / 100} className={latch + " text-xs!"}>
        {n === 100 ? "Full" : n ? n + "%" : "Idle"}
      </button>)}
      {/* Preserve this physical button and its pointer capture over liftoff. */}
      {!taxi && <button key="yoke" {...binding.button(yoke, shortcuts)}
        aria-pressed={!guided && c.pitch === 1} className={button}>Full pull</button>}
      {!flight && departure && <>
        <button {...binding.button({ kind: "set", control: "parkingBrake", value: !c.parkingBrake }, pedals)}
          aria-pressed={c.parkingBrake} aria-label="Parking brake" className={button}>{c.parkingBrake ? "Park set" : "Park off"}</button>
        <button {...binding.button(pedals.ArrowLeft, pedals)} className={button} aria-pressed={c.rudder < 0}>Left</button>
        <button {...binding.button(pedals.b, pedals)} className={button} aria-pressed={c.brake > 0}>Brake</button>
        <button {...binding.button(pedals.ArrowRight, pedals)} className={button} aria-pressed={c.rudder > 0}>Right</button>
        {taxi ? <button className={button} disabled={!departure.input || !(departure.seat.turning || departure.seat.canTurn)}
          aria-pressed={departure.seat.turning} onClick={() => departure.input?.enqueue({ kind: "turn", active: !departure.seat.turning })}>
          {departure.seat.turning ? "Cancel" : "Left to W"}</button>
          : <button type="button" className={button + " border-[#aa6c51]! bg-[#381e17]! text-[#ffd4b8]!"}
            onPointerDown={event => event.preventDefault()}
            disabled={!departure.input || departure.stage !== "rolling"} onClick={() => departure.input?.enqueue({ kind: "reject" })}>
            {departure.stage === "rejecting" ? "Rejecting" : "Reject"}
          </button>}
      </>}
      {flight && <>
        <button {...binding.button(airborne.ArrowLeft, shortcuts)} aria-pressed={!guided && c.roll < 0} className={button}>Bank L</button>
        <button {...binding.button(push, shortcuts)} aria-pressed={!guided && c.pitch < 0} className={button}>Push 23 mm</button>
        <button {...binding.button(pull, shortcuts)} aria-pressed={!guided && c.pitch === small} className={button}>Pull 23 mm</button>
        <button {...binding.button(airborne.ArrowRight, shortcuts)} aria-pressed={!guided && c.roll > 0} className={button}>Bank R</button>
        {[0, 14, 21].map(n => <button key={n} {...binding.button(trim(n), shortcuts)}
          aria-pressed={c.trim === n / 24} className={button}>Trim {n ? "+" + n : "0"}</button>)}
        <button className={button} disabled={!level || leveling} aria-pressed={leveling}
          onPointerDown={event => event.preventDefault()}
          title="Assist roll to zero bank. You choose when to roll out."
          onClick={() => level?.()}>{leveling ? "Leveling" : "Level wings"}</button>
      </>}
    </div>
  </section>;
}
