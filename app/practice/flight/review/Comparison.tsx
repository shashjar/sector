import { field } from "@/lib/practice/flight/fixtures/localLesson";
import { compare, stampTime, type Finding, type Position } from "@/lib/practice/flight/review";
import { heading, help } from "../../avionics/styles";
import { Relationship } from "./Evidence";

type Result = NonNullable<ReturnType<typeof compare>>;

function Recorded({ item }: { item: Finding }) {
  const name = item.kind === "instruction" ? "Ground · " + item.revision :
    item.kind === "comparison" ? "Readback and report" : item.kind === "receipt" ? "Pilot transmission" : "Recorded outcome";
  return <Relationship name={name} time={item.tick}>{item.text}</Relationship>;
}

// Only the paired excerpts are entirely on this strip. Show observed
// positions separately. Never draw a connecting path through absent data.
function Fork({ path, tick }: { path: readonly Position[]; tick: number }) {
  const x = (eastM: number) => (eastM - 80) * 1.2;
  const turn = x(field.points.east[0]);
  const center = x(field.points.c[0]);
  const route = `M 0 84 H ${turn} A 24 24 0 0 0 ${center} 60 V 12`;
  return <figure className="space-y-2">
    <svg viewBox="0 0 320 122" className="w-full rounded-lg bg-[#081017]" role="img"
      aria-label="Alpha runs east. The reference turns left at 280 metres east onto Charlie. Measured positions are listed below.">
      <path d="M 0 84 H 320" fill="none" stroke="#263444" strokeWidth="20" />
      <path d={route} fill="none" stroke="#263444" strokeWidth="20" />
      <path d={route} fill="none" stroke="#eab659" strokeWidth="2" strokeDasharray="6 4" />
      <g fill="#dbe5eb" fontFamily="monospace" fontSize="12">
        <text x="22" y="61">Alpha →</text>
        <text x={center - 22} y="28" textAnchor="end" fill="#ffd07e">Charlie ↑</text>
        <text x={x(100)} y="111" textAnchor="middle">100 m</text>
        <text x={turn} y="111" textAnchor="middle">280 m</text>
      </g>
      {path.map(p => <circle cx={x(p.eastM)} cy={84} key={p.tick} r="4" fill="#8fe4e7" stroke="#061016" />)}
      {path.filter(p => p.tick === tick).map(p =>
        <circle cx={x(p.eastM)} cy="84" r="8" key={p.tick} fill="none" stroke="#fff" strokeWidth="2" />)}
    </svg>
    <figcaption className={help}>East of field origin · Dots are samples. Dashes show the turn in the instruction.</figcaption>
  </figure>;
}

function PositionList({ path, tick }: { path: readonly Position[]; tick: number }) {
  return <details>
    <summary className="min-h-11 cursor-pointer content-center text-sm text-[#a6dce7]">Measured positions</summary>
    <ol className="space-y-2">
      {path.map(p => <li key={p.tick} className="text-sm">
        <span className="font-mono text-xs text-[#a6dce7]">{stampTime(p.tick)}{p.tick === tick && " · Selected point"}</span>
        <p>East {p.eastM.toFixed(2)} m · North {p.northM.toFixed(2)} m · {p.speedMps.toFixed(2)} m/s</p>
      </li>)}
    </ol>
    <p className={help}>Local metres from field origin. No movement inferred between these entries.</p>
  </details>;
}

export function Comparison({ record, tick, transcript }: { record: Result; tick: number; transcript: boolean }) {
  const { instruction, prior, then, later, path, pair } = record;
  return <div className="space-y-4 text-sm">
    <section className="space-y-3">
      <h3 className={heading}>At the selected point</h3>
      {instruction ? <Recorded item={instruction} /> : <p>No issued revision in the retained record by this point.</p>}
      {record.previousReceipt && <Recorded item={record.previousReceipt} />}
      {prior && <Recorded item={prior} />}
      {then.map((item, i) => <Recorded key={i} item={item} />)}
    </section>
    {later.length > 0 && <section className="space-y-3 border-t border-border pt-3">
      <h3 className={heading}>What happened later</h3>
      {later.map(({ item, prompt, original }, i) => <div key={i} className="space-y-2">
        {prompt && <Relationship name={prompt.kind === "fragment" ? "Interrupted" : "Received"} time={prompt.tick}>
          {prompt.text}
        </Relationship>}
        {original && <div className="border-l-2 border-[#85e1e5] pl-3 text-[#b7eced]">
          <Relationship name={original.kind === "words" ? "Your words" : "Your note"} time={original.tick}>
            {original.text}
          </Relationship>
        </div>}
        <Recorded item={item} />
      </div>)}
    </section>}
    {pair && !transcript && <Fork path={path} tick={tick} />}
    {path.length > 0 && <PositionList path={path} tick={tick} />}
    {pair && <p className="border-l-2 border-accent-bright pl-3">{pair}</p>}
    <section className="space-y-1 border-t border-border pt-3">
      <h3 className={heading}>Ask an instructor</h3>
      <p>{record.question}</p>
      <p className={help + " mt-3"}>{record.source} Instructor review pending. No flight credit.</p>
    </section>
  </div>;
}
