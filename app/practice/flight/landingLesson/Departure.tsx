import { memo } from "react";
import { field } from "@/lib/practice/flight/fixtures/localLesson";
import type { HomeCommand } from "@/lib/practice/flight/homePhase";
import type { Repetition } from "@/lib/practice/flight/landingLesson/ground";
import type { OutboundSeat, Stage } from "@/lib/practice/flight/outboundPhase";
import { primary } from "../../avionics/styles";
import type { FlightControls } from "../FlightRoom";
import { localLayout } from "../outbound/FlightDeck";
import { Guide } from "../outbound/Guide";
import { PatternPlate } from "../outbound/PatternPlate";
import { ClockButton } from "../room/Clock";
import type { Layout } from "../outbound/SharedDeck";

type Controls = FlightControls<OutboundSeat, HomeCommand> & { stage: Stage; canReturn: false };

// North up, 40 units per NM. These marks locate the span and the limits
// of the exercise, never the aircraft or a point at which to turn.
const bridge = 322 + field.landmarks.bridge[0] / 1852 * 40;
const Bridge = memo(function Bridge() {
  return <figure className="space-y-2 text-sm leading-5">
    <h2 className="font-semibold">West from Alder Bend</h2>
    <svg viewBox="0 0 360 173" aria-hidden="true" className="w-full rounded-lg border border-[#294751] bg-[#0d2029]">
      <g stroke="#294751">
        {[42, 82, 122, 162, 202, 242, 282, 322].map(x => <path key={x} d={`M${x} 0v173`} />)}
        <path d="M0 46h360M0 86h360M0 126h360" />
      </g>
      <rect x={42} y={46} width={120} height={80} rx={2} stroke="#8bdedc" fill="#1d525c" fillOpacity={.54} />
      <path d="M322 86H42M224 80l-10 6 10 6" stroke="#8bdedc" strokeWidth={2} strokeDasharray="7 4" fill="none" />
      <path d={`M${bridge - 15} 86h30m-25 -7v14m20 -14v14`} stroke="#e8fcff" strokeWidth={3} />
      <path d="M303 86h38m-19-15v30" stroke="#c0d1d7" strokeWidth={6} />
      <path d="M18 51V28l-5 12 5-4 5 4-5-12M282 145v5h40v-5" stroke="#bbd6d9" strokeWidth={1.5} fill="none" />
      <g fontSize="15" textAnchor="middle" fill="#e1eef1">
        <text x="18" y="23">N</text>
        <text x="102" y="34">4–7 NM west</text>
        <text x={bridge} y="70">Bridge</text>
        <text x="102" y="114" fill="#a8f4fb">±1 NM</text>
        <text x="299" y="57">Alder Bend</text>
        <text x="226" y="107" fill="#a8f4fb">267°M · 5 NM</text>
        <text x="302" y="139">1 NM</text>
      </g>
    </svg>
    <figcaption className="space-y-2">
      <p className="font-mono text-xs text-text-dim">Study chart · North up · 3°E</p>
      <p>Bridge lies 5 NM west of the field on 267°M. Begin the return 4–7 NM west, within 1 NM of the extended centerline.</p>
      <p className="text-text-dim">The shaded area is a simulation limit. Time on the radio moves you farther west. Recheck your position before turning for South Fork.</p>
    </figcaption>
  </figure>;
});

function DepartureCard({ controls, route, proceed }: { controls: Controls; route: Repetition; proceed(): void }) {
  const { seat, running, submitting } = controls;
  const pattern = route === "pattern";
  const label = pattern ? "Climb assist" : "Begin return";
  return <section className="space-y-3" aria-label="Departure plan">
    <h2 className="text-base font-semibold">{pattern ? "Left closed traffic" : "West to Bridge"}</h2>
    {!seat.inFlight && <p>Request {pattern ? "left closed traffic" : "a west departure"} from Bravo. Check the new clearance and read it back before moving.</p>}
    <p>{pattern
      ? "Release the yoke in the initial straight climb. The simulated pilot flies each leg. You choose the turns and handle Tower."
      : "Near Bridge, fly level on 267°M at 3,000 ft MSL and about 87 kt. Begin the return before turning south."}</p>
    <ClockButton className={primary + " w-full"} disabled={!seat.inFlight || !!seat.limitation || submitting}
      onClick={proceed}>{running ? label : label + " and resume"}</ClockButton>
    <p className="text-text-dim">{pattern
      ? "Assistance manages power, flaps, yoke and trim. Check Tower before leaving runway heading."
      : "Keep flying and request a frequency change from Tower. You select the next heading."}</p>
    <Guide departure={route} />
  </section>;
}

export function departureLayout(controls: Controls, route: Repetition, proceed: () => void): Layout {
  const departureCard = <DepartureCard controls={controls} route={route} proceed={proceed} />;
  return {
    ...localLayout({ ...controls, departure: route, departureCard }),
    chart: route === "pattern" ? <PatternPlate circuit /> : <Bridge />,
    chartPage: route,
    cardPage: route,
  };
}
