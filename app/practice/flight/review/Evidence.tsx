import { mhz } from "@/lib/practice/avionics";
import { moment, stampTime, type Cue, type Trace } from "@/lib/practice/flight/review";
import { heading, help, label } from "../../avionics/styles";

const kinds: Record<Cue["kind"], string> = {
  words: "Your words", report: "Received", fragment: "Interrupted", gap: "Gap",
  action: "Your control", indication: "Indication", help: "Assistance", note: "Your note",
};

function Line({ cue, highlight = false }: { cue: Cue; highlight?: boolean }) {
  const { kind, text, tick, channelKHz } = cue;
  const color = kind === "gap" || kind === "fragment" ? "text-accent-bright" :
    kind === "words" || kind === "action" || kind === "note" ? "text-[#85e1e5]" : "text-[#aec2d6]";
  return <div className="min-w-0 space-y-1">
    <p className={"flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-xs " + color}>
      <span>{kinds[kind]}{channelKHz !== undefined && " · " + mhz(channelKHz)}</span>
      <span>{stampTime(tick)}</span>
    </p>
    <p className={"whitespace-pre-wrap " + (highlight ? "text-base font-medium text-[#f2f8ff] sm:text-lg" : "text-sm")}>{text}</p>
  </div>;
}

export function Evidence({ trace, index, transcript, jump }: {
  trace: Trace; index: number; transcript: boolean; jump: (index: number) => void;
}) {
  const { tick, cues, earlier } = moment(trace, index)!;
  const prior = [...earlier].reverse();
  const pilot = prior.find(c => c.kind === "words" || c.kind === "note");
  const radio = prior.find(c => ["report", "gap", "fragment"].includes(c.kind));
  const selected = earlier.filter(c => c.tick === radio?.tick || c === pilot);
  const firstAt = new Map<number, string>();
  for (const cue of earlier) if (!firstAt.has(cue.tick)) firstAt.set(cue.tick, cue.text);
  return <section aria-label="Pilot evidence" className="min-w-0 space-y-3">
    <div className="space-y-3 rounded-xl border border-[#385164] bg-[#111d28] p-3 sm:p-5">
      {cues.map((cue, i) => <Line key={i} cue={cue} highlight />)}
    </div>
    {trace.omitted + trace.omittedMovement > 0 && <p className="text-sm text-accent-bright">
      Incomplete history · {trace.omitted} event records and {trace.omittedMovement} movement records omitted.
      Missing context cannot establish a clearance or path.
    </p>}
    {(transcript || selected.length > 0) && (
      <section aria-label="Earlier evidence" className="space-y-3 px-1">
        <h2 className={heading}>{transcript ? "Transcript before " + stampTime(tick) : "Earlier cues"}</h2>
        {!earlier.length && <p className={help}>No earlier point in this review.</p>}
        {(transcript ? earlier : selected).map((cue, i) => (
          <div key={i} className="border-l-2 border-border-strong pl-3">
            <Line cue={cue} />
          </div>
        ))}
      </section>
    )}
    <p className={help + " px-1"}>{trace.scope} {trace.assistance}</p>
    {!transcript && index > 1 && <details>
      <summary className="min-h-11 cursor-pointer content-center text-sm text-[#a6dce7]">Earlier points</summary>
      {trace.times.slice(0, index).map((time, i) => (
        <button className="block min-h-11 w-full cursor-pointer rounded-lg px-2 py-2 text-left text-sm hover:bg-surface-2"
          key={time} onClick={() => jump(i)}>
          <span className="font-mono text-xs text-[#9de3ed]">Point {i + 1} · {stampTime(time)}</span>
          <span className="line-clamp-2">{firstAt.get(time)}</span>
        </button>
      ))}
    </details>}
  </section>;
}

export function Relationship({ name, time, children }: {
  name: string; time: number; children: React.ReactNode;
}) {
  return <div className="space-y-1">
    <p className={label + " flex flex-wrap items-baseline justify-between gap-x-2"}>
      <span>{name}</span><span>{stampTime(time)}</span>
    </p>
    <p className="whitespace-pre-wrap text-sm">{children}</p>
  </div>;
}
