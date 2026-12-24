import type { InstrumentSeat } from "@/lib/practice/flight/indications";
import { help, label, screen } from "../../avionics/styles";

type Readings = InstrumentSeat["readings"];
const heading = (deg: number | null) => deg === null ? null : String(Math.round(deg) % 360).padStart(3, "0");
function side(value: number, unit: string, positive = "R", negative = "L") {
  const rounded = Number(value.toFixed(1));
  return Math.abs(rounded) + unit + (rounded ? " " + (rounded > 0 ? positive : negative) : "");
}

function Gauge({ name, value, unit, sub, warn }: {
  name: string; value: string | number | null; unit?: string; sub?: string; warn?: boolean;
}) {
  return (
    <div className="grid min-w-0 content-start gap-1 px-1.5 py-2">
      <dt className={label}>{name}</dt>
      <dd aria-label={name} className={"tnum font-mono font-medium " +
        (warn ? "text-accent-bright" : value === null ? "text-sm text-text-dim" : "text-lg text-[#edf3f8]")}>
        {value ?? "Unavailable"}
        {value !== null && unit && <span className="text-sm text-text-dim"> {unit}</span>}
        {sub && <span className="block text-sm text-text-dim">{sub}</span>}
      </dd>
    </div>
  );
}

export function Course({ p }: { p: Readings }) {
  const v = p.deviation;
  const text = !p.com.powered ? "No guidance" : v === null ? "Invalid guidance" : v === 0 ? "Centered"
    : (Math.abs(v) < 0.005 ? "<1" : Math.round(Math.abs(v) * 100)) + "% " + (v > 0 ? "right" : "left");
  return (
    <div className={screen + " flex min-w-0 flex-wrap items-center justify-between gap-2"}>
      <div>
        <p className={label}>CDI{p.com.powered && " · " + p.source}</p>
        <output aria-label="Course deviation" aria-live="off"
          className={"text-sm font-medium " + (v === null ? "text-accent-bright" : "text-[#92e6eb]")}>{text}</output>
      </div>
      <svg aria-hidden="true" viewBox="-60 -14 120 28" className="w-2/5 max-w-[13rem]">
        <circle r="6" fill="none" stroke="#d4dbe1" />
        {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map(i =>
          <circle key={i} cx={10 * i} r="1.25" fill="#a4afb9" />)}
        {v === null ? <path d="M-8 -9L8 9M-8 9L8 -9" stroke="#ffbd5f" strokeWidth="2.5" />
          : <path d={"M" + 50 * v + " -13v26"} stroke="#92e6eb" strokeWidth="2.5" />}
      </svg>
    </div>
  );
}

export function Scan({ seat }: { seat: InstrumentSeat }) {
  const p = seat.readings;
  const turn = p.turnRateDegPerSec, ball = p.ball;
  return (
    <>
      <dl className={screen + " grid grid-cols-2 @min-[22rem]:grid-cols-3"}>
        <Gauge name="Airspeed" value={!seat.pitotAvailable ? null : p.airspeedKt === null ? "Off scale" : Math.round(p.airspeedKt)}
          unit={p.airspeedKt === null ? undefined : "kt"} />
        <Gauge name="Attitude" value={p.pitchDeg === null ? null : side(p.pitchDeg, "°", "up", "down")}
          sub={p.bankDeg === null ? undefined : "Bank " + side(p.bankDeg, "°")} />
        <Gauge name="Altitude" value={p.altitudeFtMsl === null ? null : Math.round(p.altitudeFtMsl)}
          unit="ft MSL" sub="29.92 inHg" />
        <Gauge name="Turn" value={turn === null ? null : side(turn, "°/s")}
          sub={ball === null ? undefined : "Ball " + (Math.abs(ball) < 0.005 ? "center" : ball > 0 ? "right" : "left")} />
        <Gauge name="Heading" value={heading(p.headingMagDeg)} unit="°M" />
        <Gauge name="Vertical" value={Math.abs(p.verticalFpm) > 2000 ? "Off scale" : Math.round(p.verticalFpm)}
          unit={Math.abs(p.verticalFpm) > 2000 ? undefined : "ft/min"} />
        <Gauge name="Compass" value={heading(p.compassMagDeg)} unit="°M" />
        <Gauge name="Flaps" value={p.flapsDeg === null ? null : Math.round(p.flapsDeg) + "°"} />
        <Gauge name="Main bus" value={p.volts} unit="V" warn={p.alternatorWarning}
          sub={p.alternatorWarning ? "Alternator warning" : undefined} />
      </dl>
      <dl className={screen + " grid grid-cols-2 @min-[17rem]:grid-cols-3"}>
        <Gauge name="Engine" value={Math.round(p.rpm)} unit="rpm" />
        <Gauge name="Oil" value={Math.round(p.oilPsi)} unit="psi" />
        <Gauge name="Fuel" value={p.fuelL === null ? null : Math.round(p.fuelL)} unit="L" />
      </dl>
      <Course p={p} />
      <p className={help}>M = magnetic · L / R = left / right. Instruments respond at different rates.</p>
    </>
  );
}
