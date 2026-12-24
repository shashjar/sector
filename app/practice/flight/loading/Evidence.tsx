import { useState } from "react";
import { compareConditions, conditions, logs, reconcile, reference } from "@/lib/practice/flight/loading/records";
import { parkedL, plannedL, reserveL, usableL } from "@/lib/practice/flight/loading/sheet";
import { field } from "../../avionics/styles";
import { card, muted, secondary, split, title } from "./shared";

function Meter() {
  const [id, select] = useState<keyof typeof logs>("meter");
  const record = reconcile(logs[id]);
  return (
    <section aria-labelledby="paper-meter" className={card}>
      <h2 id="paper-meter" className={title}>What did the counter show?</h2>
      <p className={muted}>Separate simulated records for the same planned interval, start to shutdown. Assume {usableL} L usable at the start and no refuelling or other losses.</p>
      <p className="text-sm">Plan · {plannedL} L burn · {parkedL} L left including {reserveL} L reserve.</p>
      <label className="block text-sm">
        Counter record
        <select className={field + " mt-1 block text-base!"} value={id} onChange={event => select(event.target.value as keyof typeof logs)}>
          {Object.entries(logs).map(([key, log]) => <option key={key} value={key}>{log.label}</option>)}
        </select>
      </label>
      <div role="status" aria-label="Fuel comparison" className="tnum space-y-2 border-t border-border pt-3 text-sm">
        {record.kind === "recorded" ? (
          <>
            <p className="text-[#a8f4fb]">Observed burn · {record.usedL} L</p>
            <p>{record.differenceL === 0 ? "Same burn as planned." : <>{Math.abs(record.differenceL)} L {record.differenceL > 0 ? "more" : "less"} than planned.</>} Calculated remainder · {record.remainingL} L usable.</p>
            {record.usedL === 0 ? <p>A zero count conflicts with an assumed flight. Check the meter and interval before relying on this remainder.</p>
              : record.remainingL === 0 ? <p>Usable fuel depleted. None remains for the reserve. This entry cannot establish that the flight finished.</p>
              : record.beyondReserveL === 0 ? <p>The remainder equals the {reserveL} L paper reserve.</p>
              : <p>{Math.abs(record.beyondReserveL)} L {record.beyondReserveL < 0 ? "short of" : "above"} the paper reserve.</p>}
          </>
        ) : <p>{record.reason}</p>}
      </div>
    </section>
  );
}

function Field() {
  const [id, select] = useState<keyof typeof conditions>("warmer");
  const note = conditions[id];
  const result = compareConditions(note);
  return (
    <section aria-labelledby="paper-field" className={card}>
      <h2 id="paper-field" className={title}>What changed at the field?</h2>
      <p className={muted}>Runway 27 · The sheet pairs only 100 or 1600 ft density altitude with 1200 or 1800 m of dry, level pavement. These are supplied assumptions, independent of the weather report.</p>
      <p className="text-sm">Reference · {reference.densityFt} ft density altitude · {reference.lengthM} m.</p>
      <label className="block text-sm">
        Field note
        <select className={field + " mt-1 block text-base!"} value={id} onChange={event => select(event.target.value as keyof typeof conditions)}>
          {Object.entries(conditions).map(([key, value]) => <option value={key} key={key}>{value.label}</option>)}
        </select>
      </label>
      <div role="status" aria-label="Field comparison" className="tnum space-y-2 border-t border-border pt-3 text-sm">
        <p className="text-[#a8f4fb]">{note.units ? <>{note.densityFt} ft density altitude · {note.lengthM} m · {note.surface}</> : <>{note.densityFt} and {note.lengthM} · Units missing</>}</p>
        {result.kind === "compared" ? (
          <p>{result.changeFt ? <>Density altitude rises {result.changeFt} ft.</> : "Density altitude is unchanged."} {result.changeM ? <>Assumed pavement is {Math.abs(result.changeM)} m shorter.</> : "Pavement length is unchanged."}</p>
        ) : <p>Comparison withheld. {result.reason}</p>}
      </div>
    </section>
  );
}

export function Evidence({ back }: { back: () => void }) {
  return (
    <>
      <div className={split}>
        <Meter />
        <Field />
      </div>
      <div className="space-y-2">
        <h2 className={title}>Leave performance unresolved</h2>
        <p className={muted}>No approved loading envelope or performance curves are available. Takeoff and landing distances, climb performance and departure suitability remain unknown.</p>
        <p className="text-sm">Ask your instructor what evidence would resolve a fuel discrepancy and which runway, conditions and performance chart apply.</p>
      </div>
      <button type="button" className={secondary} onClick={back}>Back to comparison</button>
    </>
  );
}
