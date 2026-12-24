import { items, labels, type Comparison, type Seat } from "@/lib/practice/flight/arrivalPrep";
import type { Record as Study } from "@/lib/practice/flight/learning";
import { exactClock as time, type FlightReview } from "../FlightRoom";
import { Trace } from "./Trace";

export type Stop = FlightReview<Seat, Comparison>;
export type Try = Stop["previous"][number];

export function receipt(c: Comparison) {
  const { work: w } = c;
  switch (w.reception) {
    case "unavailable": return "ATIS was out of range throughout.";
    case "pending": return "In range, but no line had finished yet.";
    case "missed": return "ATIS was in range. No words reached the receiver.";
    case "blocked": return "The ATIS signal was blocked. No words came through.";
    case "fragment": return "Only fragments reached the receiver.";
    case "received": return "First whole ATIS line at " + time(c.firstReceived!) + ".";
  }
}

function events(c: Comparison, learning?: Study) {
  const { work: w, current } = c;
  const rows: { tick: number; source: string; text: string }[] = [];
  function add(tick: number | null, source: string, text: string) {
    if (tick !== null) rows.push({ tick, source, text });
  }
  add(0, "Setup", w.concurrent ? "Two receivers available" : "COM 2 unavailable");
  add(c.firstStaged, "Radio", "Tower on standby");
  add(c.firstTuned, "Radio", "ATIS active");
  add(c.firstMonitor, "Radio", "ATIS selected for reception");
  add(w.wingsAt, "Assistance", "Level wings first applied roll");
  add(w.coverage, "Range", "ATIS signal available");
  if (w.opportunity && w.opportunity !== c.firstReceived) add(w.opportunity, "Range", "First whole line possible");
  add(w.firstFragment, "Receipt", "First interrupted ATIS line");
  add(w.firstBlocked, "Radio", "First blocked ATIS line");
  add(c.firstReceived, "Receipt", "First whole ATIS line");
  for (const p of w.periods) {
    add(p.start, "Station", (p.kind === "traffic" ? "Traffic call" : "Handoff") + " started");
  }
  for (const page of w.copies) {
    const changes = page.changes.filter(d => d.from.trim()).map(d =>
      labels[d.field] + " " + d.from + " → " + (d.to || "blank"));
    const action = page.deferred ? "Deferred" : "Saved";
    add(page.tick, "You", [action, ...changes].join(" · "));
  }
  if (current.tick) {
    add(current.tick, "Station", current.values.code + " issued for " + current.values.runway);
    add(c.heard[4], "Receipt", "Runway " + current.values.runway);
    add(c.heard[0], "Receipt", current.values.code + " identified");
  }
  for (const d of c.working) {
    const t = d.end - 1;
    if (t > w.through) continue;
    const kind = d.transmission.kind;
    const who = kind === "pilot" ? "You" : "Station";
    const label = kind === "pilot" ? d === c.reply ? "Matching readback" : "Transmission"
      : kind === "traffic" ? "Traffic" : kind === "passing" ? "Traffic update" : "Handoff";
    add(t, who, label + " · " + d.receipt.status);
  }
  if (learning?.supplied) add(learning.began, "Retry", learning.supplied);
  for (const entry of learning?.coaching ?? []) {
    if (entry.tick <= w.through && entry.source === "instructor") {
      add(entry.tick, "Coach", entry.kind === "question" ? "Question opened" : "Requested " + entry.kind);
    }
  }
  add(c.tick, "Review", c.firstTower ? "First Tower transmission started" : "Attempt stopped");
  return rows.sort((a, b) => a.tick - b.tick);
}

function Remaining({ c }: { c: Comparison }) {
  const { work: w } = c;
  const open: string[] = [];
  if (w.traffic === "pending") open.push("Traffic call in progress. No completed receipt yet.");
  if (w.traffic === "open") open.push("Traffic still open. No complete resolution call reached you.");
  if (w.traffic === "incomplete") open.push("Traffic call missed or interrupted. Check what reached you.");
  if (w.stale) open.push("Earlier issue in your copy. Recheck " + c.current.values.code + ".");
  else if (w.unconfirmed.length) {
    open.push(w.unconfirmed.length === items.length ? "No complete line from the current report." :
      "No whole line for " + w.unconfirmed.map(k => labels[k]).join(", ") + ".");
  }
  if (!c.saved) open.push("No copy saved.");
  else if (w.blank.length) open.push(w.blank.length === items.length ? "Copy left blank." : "Blank on your page · " + w.blank.map(k => labels[k]).join(", ") + ".");
  if (!w.stale && w.differences.length) open.push("Compare wording and values · " + w.differences.map(k => labels[k]).join(", ") + ".");
  if (w.plan === "open") open.push("Arrival plan still open.");
  if (w.plan === "wait") open.push("You chose to reconsider the arrival.");
  if (w.plan === "revisit") open.push("Rebrief the plan for " + c.saved?.plan + ". The report lists " + c.current.values.runway + ".");
  if (!c.reply) open.push(c.handoff?.receipt.status === "received" ? "No matching frequency readback." :
    w.periods.some(p => p.kind === "handoff") ? "No complete handoff received." : "No handoff issued yet.");
  return <div className="space-y-2">
    <h3 className="font-medium">What was still open?</h3>
    {!!open.length && <ul className="ml-4 list-disc space-y-1 marker:text-[#efc584]">{open.map(task => <li key={task}>{task}</li>)}</ul>}
    <p className="text-text-dim">Recheck conditions and obtain entry instructions. No arrival authority is modeled.</p>
  </div>;
}

export function Sequence({ entry, comparison: c, other }: { entry: Try; comparison: Comparison; other?: Try }) {
  const { work: w } = c;
  const { learning } = entry;
  const rows = events(c, learning);
  return <section className="min-w-0 space-y-3 leading-relaxed [overflow-wrap:anywhere]" aria-label={"Workload for attempt " + entry.attemptNumber}>
    <h2 className="flex flex-wrap items-baseline justify-between gap-1 text-lg font-medium">
      {c.firstTower ? "At first Tower call" : "At the stop"}
      <span className="font-mono text-sm text-[#a8f4fb]">{time(c.tick)}</span>
    </h2>
    <Trace entry={{ ...entry, comparison: c }} other={other?.comparison && { ...other, comparison: other.comparison }} />
    <p>{receipt(c)} {!w.concurrent && "One receiver. Hearing ATIS meant leaving the working channel."}</p>
    {c.current.tick > 0 && <p>{c.current.values.code} issued at {time(c.current.tick)}.
      {c.heard[0] === null ? " No complete identifier reached you." : " Identifier received at " + time(c.heard[0]) + "."}</p>}
    {w.deferrals.map(d => <p key={d.tick} className="border-l-2 border-[#efc584] pl-3">
      Deferred at {time(d.tick)} · {d.reason ? <q className="whitespace-pre-wrap">{d.reason}</q> : "Reason unknown"}
    </p>)}
    {!w.deferrals.length && (w.opportunity && c.firstReceived !== w.opportunity) &&
      <p className="text-text-dim">No deferral recorded. The timing alone can’t explain the gap.</p>}
    {learning?.supplied && <p>{learning.supplied} at {time(learning.began)}. Earlier work carries forward.</p>}
    <Remaining c={c} />
    <details className="border-y border-border">
      <summary className="min-h-11 cursor-pointer py-3 text-accent-bright">Events in order · {rows.length}</summary>
      <p className="mb-2 text-xs text-text-dim">Station activity includes missed calls. A receipt shows delivery only. The bars end at a received update or matching readback, or at the cut if still open.</p>
      <ol>{rows.map(({ source, tick, text }, i) => <li key={i} className="flex flex-wrap gap-x-3 border-t border-border py-2">
        <span className="font-mono text-xs leading-5 text-[#a8f4fb]">{time(tick)}</span>
        <span className="min-w-0 flex-1 basis-44"><span className="text-text-dim">{source} · </span>{text}</span>
      </li>)}</ol>
      {!!learning?.clipped && <p>Earlier coaching entries omitted · {learning.clipped}</p>}
    </details>
  </section>;
}
