import { useEffect, useMemo, useState } from "react";
import type { Record as LearningRecord } from "@/lib/practice/flight/learning";
import { navigation, receipts } from "@/lib/practice/flight/learning/replay";
import { stepMs } from "@/lib/practice/flight/session";
import { key } from "../avionics/styles";
import { ClockButton } from "./room/Clock";

const pace = { live: "1×", half: "½×", steps: "Text steps" };
const stamp = (tick: number) => {
  const ms = tick * stepMs;
  return String(Math.floor(ms / 60_000)).padStart(2, "0") + ":" + ((ms % 60_000) / 1000).toFixed(2).padStart(5, "0");
};
const summary = "cursor-pointer content-center py-2 text-sm font-medium text-[#acf2ff] min-h-11";

// Stepping through the bounded pilot projection cannot issue commands or
// reconstruct unheard words. Use one advertised cadence for the selected
// samples, independent of the original flight speed.
function Replay({ record }: { record: LearningRecord }) {
  const { moments, omitted } = record;
  const end = moments.length - 1;
  const points = useMemo(() => navigation(moments), [moments]);
  const [index, move] = useState(end);
  const [playing, play] = useState(false);
  const at = Math.min(index, end);
  const row = moments[at];
  useEffect(() => {
    if (!playing || at >= end) return;
    const stop = () => play(false);
    const timer = window.setTimeout(() => {
      move(at + 1);
      if (at + 1 === end) stop();
    }, 1500);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, at, end]);
  function seek(n: number) { play(false); move(n); }
  if (!row) return null;
  return <details className="rounded-lg border border-border bg-surface px-3"
    onToggle={e => { if (!e.currentTarget.open) play(false); }}>
    <summary className={summary}>Replay a moment · {moments.length} {end ? "samples" : "sample"}</summary>
    <div className="space-y-2 border-t border-border pb-3 pt-2">
      {omitted > 0 && <p className="text-accent-bright">{omitted} earlier samples omitted</p>}
      {points.length > 1 && <label className="flex min-w-0 flex-wrap items-center gap-2 text-text-dim">Key moments
        <select value={points.some(p => p.index === at) ? at : ""}
          onChange={e => seek(Number(e.currentTarget.value))}
          className="min-h-11 min-w-0 max-w-full flex-1 basis-48 rounded-md border border-border-strong bg-bg px-2 text-text">
          <option value="" disabled>Jump to a change</option>
          {points.map(p => <option value={p.index} key={p.index}>{stamp(p.received ?? moments[p.index].tick)} · {p.label}</option>)}
        </select>
      </label>}
      <div aria-live={playing ? "off" : "polite"} aria-atomic className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-base text-[#acf2ff]">Sample {stamp(row.tick)}</span>
          <span className="font-medium">{row.phase} · {pace[row.pace]}{row.action && " · " + row.action}</span>
        </div>
        <p className="font-mono text-xs leading-5">{row.panel}</p>
        <p className="font-mono text-xs leading-5">{row.routing}</p>
        {row.aid && <p>Assistance · {row.aid}</p>}
        {receipts(row).map(line =>
          <p key={line.tick + "/" + line.channel} className="mt-2 border-l-2 border-[#3f6f7a] pl-3">
            <span className="block text-xs text-text-dim">
              {line === row.heard ? "Last receipt" : "Receipt"} · {stamp(line.tick)} · {line.channel} MHz
            </span>
            {line.text}
          </p>)}
      </div>
      {end > 0 && <>
        <input type="range" min={0} max={end} value={at} onChange={event => seek(event.currentTarget.valueAsNumber)}
          aria-label="Flight sample" aria-valuetext={stamp(row.tick) + " · " + row.phase}
          className="block min-h-11 w-full cursor-pointer accent-[#a8f4fb]" />
        <div className="flex flex-wrap items-center gap-1">
          <button className={key} disabled={at === 0} onClick={() => seek(at - 1)}>Earlier</button>
          <ClockButton className={key} onClick={() => {
            if (at === end) move(Math.max(0, end - 5));
            play(!playing);
          }}>{playing ? "Pause replay" : "Play samples"}</ClockButton>
          <button className={key} disabled={at === end} onClick={() => seek(at + 1)}>Later</button>
        </div>
      </>}
      <p className="text-xs leading-5 text-text-dim">Selected indications and received words. Gaps vary. Playback shows one sample every 1.5 s. It can’t show where you looked.</p>
    </div>
  </details>;
}

export function DecisionView({ record }: { record: LearningRecord }) {
  return <section aria-label="Your flight" className="space-y-2 text-sm leading-5">
    <p className="text-text-dim">{record.supplied ? record.supplied + " through " : "Your controls from "}
      <span className="font-mono text-text">{stamp(record.began)}</span> · {record.paces.map(p => pace[p]).join(" · ")}</p>
    <Replay record={record} />
  </section>;
}

export function LearningReview({ record }: { record: LearningRecord }) {
  const { assistance, paces, coaching, clipped } = record;
  const tools = assistance.filter(a => a.type === "control").map(a => a.name);
  const pilot = assistance.filter(a => a.type === "pilot").map(a => a.name);
  const armed = assistance.filter(a => a.type === "armed" && !pilot.includes(a.name)).map(a => a.name);
  const questions = coaching.filter(e => e.kind !== "change" && e.kind !== "interrupt" && e.kind !== "guided");
  const hints = questions.filter(e => e.kind === "hint" || e.kind === "example");
  return <section aria-label="Help and limits" className="space-y-2 border-l-2 border-[#3f6f7a] pl-3">
    <h3 className="font-semibold">Help and limits</h3>
    {pilot.length > 0 && <p>Simulated pilot · {pilot.join(", ")}</p>}
    {tools.length > 0 && <p>Other aids · {tools.join(", ")}</p>}
    {armed.length > 0 && <p>Armed without observed takeover · {armed.join(", ")}</p>}
    {paces.includes("steps") && <p>Text steps can show your choices and their order. They can’t establish visual acquisition, control timing or handling skill.</p>}
    {paces.includes("half") && <p>Half speed gave you extra time for some decisions.</p>}
    <p className="text-text-dim">A received call doesn’t prove you noticed it. A missing action leaves your intent open. Discuss your scan and aircraft control with an instructor.</p>
    {clipped > 0 && <p className="text-accent-bright">{clipped} earlier coaching events omitted</p>}
    {questions.length > 0 && <details>
      <summary className={summary}>Coaching · {hints.length} {hints.length === 1 ? "hint or example" : "hints or examples"}</summary>
      <ol className="space-y-2">
        {questions.map(row => <li key={row.sequence} className="whitespace-pre-wrap">
          <span className="mr-2 font-mono text-xs text-[#acf2ff]">{stamp(row.tick)} · {row.kind}</span>{row.text}
        </li>)}
      </ol>
    </details>}
  </section>;
}
