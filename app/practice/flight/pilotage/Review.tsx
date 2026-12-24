import { prompts } from "@/lib/practice/route";
import { choices, landmarkRadiusM, nm, type Comparison, type Estimate, type Prediction } from "@/lib/practice/flight/pilotage";
import { heading, help, label, primary } from "../../avionics/styles";

const degrees = (n: number) => n.toFixed(1).padStart(5, "0") + "°T";
function clock(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ":" + (tenths % 600 / 10).toFixed(1).padStart(4, "0");
}
function delta(value: number, unit: string, positive: string, negative: string, decimals = 1) {
  const n = Math.abs(value).toFixed(decimals);
  return n + unit + (Number(n) === 0 ? "" : " " + (value > 0 ? positive : negative));
}

export function Timing({ mine, seconds }: { mine: Prediction; seconds: number }) {
  return <dl className="flex flex-wrap justify-between gap-2 rounded-lg border border-border-strong bg-bg px-3 py-2">
    {[["Your time", clock(mine.seconds)], ["Bridge call", clock(seconds)],
      ["Difference", delta(mine.seconds - seconds, " s", "late", "early")]].map(([name, value]) =>
      <div key={name}>
        <dt className={label}>{name}</dt>
        <dd className="font-mono text-sm text-[#a9e6ed]">{value}</dd>
      </div>)}
  </dl>;
}

function Answer({ entry }: { entry: Estimate }) {
  const [e, n] = entry.point;
  return <div className="text-sm leading-relaxed">
    <p>{degrees(entry.heading)} · {clock(entry.seconds)} · {(-e / nm).toFixed(2)} W, {(-n / nm).toFixed(2)} S NM</p>
    <p>{choices[entry.choice]}{entry.levelFt && " at " + entry.levelFt + " ft MSL"}</p>
    <p className="mt-1 whitespace-pre-wrap border-l-2 border-accent pl-3 text-text-dim">{entry.reason}</p>
  </div>;
}

export function Review({ review, revise }: { review: Comparison; revise: () => void }) {
  const { mine, original, flight: f, touchesShelf } = review;
  const [e, n] = f.abeam;
  return <section aria-label="Compare with the recording" className="min-w-0 space-y-4">
    <div>
      <h2 className={heading}>{original ? "Your revision" : "Your estimate"}</h2>
      <Answer entry={mine} />
      {original && <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm text-accent-bright">First estimate</summary>
        <Answer entry={original} />
      </details>}
    </div>
    <Timing mine={mine} seconds={f.abeamSec} />
    <div className="space-y-2">
      <h2 className={heading}>At the bridge call</h2>
      <p className="text-sm">
        The aircraft was {(-e / nm).toFixed(2)} NM west and {(-n / nm).toFixed(2)} NM south of the field.
      </p>
      <dl className="space-y-1">
        {[
          ["Heading error", delta(review.headingDelta, "°", "right", "left")],
          ["Along-track error", delta(review.alongNm, " NM", "ahead", "behind", 2)],
          ["Cross-track error", delta(review.rightNm, " NM", "right", "left", 2)],
        ].map(([name, value]) => <div className="flex flex-wrap justify-between gap-x-2 text-sm" key={name}>
          <dt>{name}</dt><dd className="font-mono text-[#a9e6ed]">{value}</dd>
        </div>)}
      </dl>
      <p className={help}>Your entries minus the recording. Position errors use the dam-to-quarry line.</p>
    </div>
    <div className="space-y-1 text-sm">
      <h2 className={heading}>{f.missed ? "Quarry missed" : "Quarry reached"}</h2>
      <p>The pilot held {degrees(f.headingTrue)}. The ground track was {degrees(f.trackTrue)} at {f.speedKt.toFixed(1)} kt.
        {f.missed ? " Wind pushed the aircraft " + f.driftNm.toFixed(2) + " NM right of the planned line by the call."
          : " In calm air the track followed the nose."}</p>
      <p>The recording continues independently of your choice. Closest approach was {(f.missM / nm).toFixed(2)} NM
        at {clock(f.closestSec)}. The exercise counts a pass within {landmarkRadiusM / nm} NM, including the edge.</p>
      {f.missed && <p className={help}>For comparison, the wind triangle gives {degrees(f.correctedHeadingTrue)} to
        follow the line from the dam in this steady wind. This does not give a heading from the later position.</p>}
    </div>
    {touchesShelf !== null && <div className="space-y-1 text-sm">
      <h2 className={heading}>{touchesShelf ? "Diversion meets the shelf" : "Diversion below the shelf"}</h2>
      <p>A level line from the recorded position to D at {mine.levelFt} ft MSL
        {touchesShelf ? " touches or enters" : " stays below"} the fictional shelf. Its edges and 3,500–4,500 ft limits count.</p>
      <p className={help}>Geometry only. No climb, terrain, route suitability or clearance check.</p>
    </div>}
    <button type="button" className={primary + " w-full"} onClick={revise}>Revise estimate</button>
    <details>
      <summary className="min-h-11 cursor-pointer content-center text-sm text-accent-bright">Ask an instructor</summary>
      <p className="text-sm">{prompts.diversion.question}</p>
    </details>
  </section>;
}
