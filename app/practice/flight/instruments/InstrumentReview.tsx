import { calibration, channels, type Indications } from "@/lib/practice/flight/indications";
import { onAirspeedScale } from "@/lib/practice/flight/interior/panel";
import { stepMs } from "@/lib/practice/flight/session";
import { help, label, screen } from "../../avionics/styles";

const names = {
  pitchDeg: "Pitch", bankDeg: "Bank", headingMagDeg: "Heading", compassMagDeg: "Compass",
  turnRateDegPerSec: "Turn", ball: "Ball", airspeedKt: "Airspeed", verticalFpm: "Vertical",
  altitudeFtMsl: "Altitude", rpm: "Engine", oilPsi: "Oil", fuelL: "Fuel", flapsDeg: "Flaps",
};
const decimal = (n: number) => Math.abs(n) < 0.05 ? "0.0" : n.toFixed(1);

// Review is separately mounted by the host after stopping a run. Unavailable
// gauges and off-scale indications cannot support a numerical comparison.
export function InstrumentReview({ gauges, tick }: Pick<Indications, "gauges" | "tick">) {
  return (
    <section aria-label="Instrument review" className={screen + " grid gap-2"}>
      <h2 className="font-medium">Instrument review</h2>
      <p className={help}>Each indication follows a simulated target with a delay. A difference alone does not imply failure.</p>
      <div className={label + " grid grid-cols-[1.3fr_1fr_1fr] gap-1 text-right"}>
        <span className="text-left">Reading</span><span>Shown</span><span>Target</span>
      </div>
      <dl>
        {channels.map(id => {
          const { value, target, working, tick: at, frozen } = gauges[id];
          const visible = value !== null && (id !== "airspeedKt" || onAirspeedScale(value))
            && (id !== "verticalFpm" || Math.abs(value) <= 2000);
          return (
            <div key={id} className="grid grid-cols-[1.3fr_1fr_1fr] items-baseline gap-1 border-t border-border py-1 text-sm">
              <dt>{names[id]} <span className="text-xs text-text-dim">{calibration[id][3]}</span></dt>
              {visible && target !== null ? <>
                <dd className="text-right font-mono">{decimal(value)}</dd>
                <dd className="text-right font-mono text-text-dim">{decimal(target)}</dd>
              </> : <dd className="col-span-2 text-right text-text-dim">No reading</dd>}
              {frozen && visible && at !== null && working !== null && <dd className="col-span-3 text-accent-bright">
                Frozen for {((tick - at) * stepMs / 1000).toFixed(2)} s · Last sample at tick {at}
                <span className="block text-text">With normal lag · {decimal(working)} {calibration[id][3]}</span>
              </dd>}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
