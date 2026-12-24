import { useMemo } from "react";
import { services } from "@/lib/practice/flight/fixtures/localLesson";
import { trimPosition } from "@/lib/practice/flight/interior/seat";
import type { observeTurnaround, Repetition } from "@/lib/practice/flight/landingLesson/ground";
import type { RampCommand } from "@/lib/practice/flight/rampPhase";
import { primary } from "../../avionics/styles";
import { keys, latch, type Binding } from "../cockpit/Handling";
import type { FlightControls } from "../FlightRoom";
import { RampSeat } from "../ramp/RampSeat";
import { useClockActivation } from "../room/Clock";

type Seat = ReturnType<typeof observeTurnaround>;
type Props = {
  controls: FlightControls<Seat, RampCommand>;
  entered: number;
  plan: Repetition;
  ready: boolean;
  onTower: () => void;
};

const next = { pattern: "Another circuit", home: "Home to Copper Lake" };

function Preparation({ seat, plan, binding }: Pick<Props, "plan"> & { seat: Seat; binding: Binding }) {
  const west = seat.phase === "ramp";
  const { trim, flapsDeg, parkingBrake } = seat.settings.controls;
  const shown = seat.reading.readings.flapsDeg;
  return (
    <section aria-label={west ? "West ramp preparation" : "Pad preparation"} className="mb-3 space-y-2 border-b border-border pb-3">
      <p className="text-sm font-semibold text-[#acf2ff]">{next[plan]}</p>
      <p className="text-sm text-text-dim">
        {!parkingBrake && "Set Park while preparing. "}{west ? "Call Ground for a new route. On Diagram, sketch it, mark the stop and save. Stop on the pad for Checks." : "Check the indications before run-up."}
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-1">
        <button {...binding.button({ kind: "set", control: "trim", value: 0 }, keys)}
          className={latch} aria-pressed={trim === 0}>
          Center trim wheel
          <span className="block text-xs tabular-nums">{trimPosition(trim)}</span>
        </button>
        <button {...binding.button({ kind: "set", control: "flapsDeg", value: 0 }, keys)}
          className={latch} aria-pressed={flapsDeg === 0}>
          Flaps up
          <span className="block text-xs tabular-nums">{flapsDeg}° set · {shown === null ? "No reading" : Math.round(shown) + "° shown"}</span>
        </button>
      </div>
    </section>
  );
}

// Reasons draw only on the pilot's actions and visible settings. Neither a
// pending controller reply nor the private ledger explains this boundary.
function holdReminder({ controls: { running, seat }, ready }: Props) {
  const c = seat.settings.controls;
  if (ready && running) return "Pause before switching stations.";
  if (ready) return null;
  if (!seat.runupReview || seat.runupReview.incomplete) return "The pad check is incomplete. Stop for review.";
  if (c.brake) return "Release Brake while stopped at idle.";
  if (c.ptt) return "Release Transmit, or pause to center held controls.";
  if (c.throttle || c.trim || c.flapsDeg || c.pitch || c.roll || c.rudder) {
    return "Check idle, centered controls and trim, and flaps up.";
  }
  return "Review Ground’s reply. Check the saved route and stop on Diagram.";
}

export function WestTaxi(props: Props) {
  const { controls, entered, plan, ready, onTower } = props;
  const { seat, running, editing, submitting } = controls;
  const activation = useClockActivation(() => {
    if (ready && !running && !editing && !submitting && !controls.signal.aborted) onTower();
  });
  // A receipt from taxiing in is still in replay and review, but must
  // never be advertised as the new instruction on the live caption strip.
  const captions = useMemo(() => seat.captions.filter(c =>
    c.channelKHz !== services.ground.channelKHz || c.tick >= entered), [entered, seat.captions]);
  const reminder = holdReminder(props);
  return <RampSeat {...controls} seat={{ ...seat, captions }} traffic={seat.targets}
    turnaround={{
      reminder: seat.phase === "ramp" ? <>{next[plan]} · Check trim and flaps. Call Ground for a new route.</>
        : "No new Ground call received. Stop and review.",
      prepare: binding => <Preparation seat={seat} plan={plan} binding={binding} />,
    }}
    departure={<>
      <span className="text-sm text-[#acf2ff]">{next[plan]}</span>
      <button type="button" className={primary} disabled={!ready || running || editing || submitting}
        {...activation}>Continue to Tower</button>
      {reminder && <p className="text-xs text-text-dim">{reminder}</p>}
    </>}
  />;
}
