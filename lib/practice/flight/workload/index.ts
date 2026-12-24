// Detached evidence for Arrival prep. An issued line, a receiver path,
// a completed receipt and a pilot's copy are four different observations.
import { issue, items, line, type Note, type Trial } from "../arrivalPrep/report";
import { coverageFrom, type Station } from "../arrivalPrep/station";

type Delivery = Station["log"][number];
type Input = {
  station: Station;
  trial: Trial;
  current: ReturnType<typeof issue>;
  heard: readonly (number | null)[];
  notes: readonly Note[];
  through: number;
  wingsAt: number | null;
  reply?: Delivery;
};

function pages(notes: readonly Note[]) {
  const copies = notes.map(({ tick, values, deferred, plan }, i) => {
    const previous = notes[i - 1]?.values;
    const changes = items.flatMap(field => {
      const from = previous?.[field] ?? "";
      const to = values[field];
      return from !== to ? [{ field, from, to }] : [];
    });
    return { tick, changes, deferred, plan };
  });
  const deferrals = notes.filter(n => n.deferred).map(n => ({
    tick: n.tick, reason: n.reason.trim() ? n.reason : null,
  }));
  return { copies, deferrals };
}

// A traffic call might finish during the Tower transmission. Keep the
// interval up to contact without granting the listener the later result.
function demands({ station, through, reply }: Input) {
  const traffic = station.log.find(d => d.transmission.kind === "traffic" && d.end - 1 <= through);
  const passing = station.log.find(d => d.transmission.kind === "passing" && d.end - 1 <= through);
  const resolved = passing?.receipt.status === "received" ? passing.end - 1 : null;
  const periods: { start: number; end: number; kind: "traffic" | "handoff" }[] = [];
  for (const { start, transmission: { kind } } of [...station.log, ...station.air.pending]) {
    if (start > through) continue;
    if (kind === "traffic") periods.push({ kind, start, end: resolved ?? through });
    if (kind === "handoff") periods.push({ kind, start, end: reply ? reply.end - 1 : through });
  }
  return {
    periods,
    traffic: traffic ? traffic.receipt.status !== "received" ? "incomplete" : resolved ? "resolved" : "open"
      : periods.some(p => p.kind === "traffic") ? "pending" : "none",
    resolved,
  } as const;
}

// The script has at most one replacement. The same page can be saved
// again with a different reason or plan. Neither refreshes weather data.
// Keep a literal prior identifier even when a single value was revised.
function olderCopy({ trial, current, notes }: Input, copies: ReturnType<typeof pages>["copies"]) {
  const page = notes.at(-1);
  if (!page || !current.tick || !items.some(k => page.values[k].trim())) return false;
  const edited = copies.findLast(c => c.changes.some(d => d.from.trim() !== d.to.trim()));
  if (edited && edited.tick <= current.tick) return true;
  const original = issue(trial, 0).values;
  const code = page.values.code.trim().toUpperCase();
  return code === original.code.toUpperCase() || code === original.code[0]
    || page.values.time.trim().toUpperCase() === original.time;
}

export function workload(input: Input) {
  const { station, trial, current, heard, notes, through, wingsAt } = input;
  const saved = notes.at(-1);
  const pagesAndReasons = pages(notes);
  const coverage = through >= coverageFrom ? coverageFrom : null;
  const weather = station.log.flatMap(({ start, end, receipt, transmission }) =>
    transmission.kind === "weather" && start >= coverageFrom && end - 1 <= through
      ? [{ start, end: end - 1, line: transmission.line, status: receipt.status }] : []);
  const opportunity = weather[0]?.end ?? null;
  const firstFragment = weather.find(d => d.status === "partial")?.end ?? null;
  const firstBlocked = weather.find(d => d.status === "blocked")?.end ?? null;
  const firstComplete = weather.find(d => d.status === "received")?.end ?? null;
  const reception = !coverage ? "unavailable" : !opportunity ? "pending" : firstComplete ? "received"
    : firstFragment ? "fragment" : firstBlocked ? "blocked" : "missed";
  // Compare recorded strings, never infer what the pilot understood or
  // count equivalent phraseology as a training error.
  const unconfirmed = items.filter(k => heard[line[k]] === null);
  const blank = items.filter(k => !saved?.values[k].trim());
  const differences = items.filter(k => {
    const value = saved?.values[k].trim().toLowerCase();
    return !!value && value !== current.values[k].toLowerCase();
  });
  const plan = !saved?.plan ? "open" : saved.plan === "wait" ? "wait"
    : saved.plan !== current.values.runway ? "revisit" : "consistent";
  return {
    ...pagesAndReasons, ...demands(input), through, coverage, opportunity, concurrent: trial !== "single",
    weather, firstFragment, firstBlocked, reception, unconfirmed, blank, differences, plan,
    // Writing is committed before that tick's radio step. Even a page
    // committed on the issue tick could not contain a receipt of it yet.
    stale: olderCopy(input, pagesAndReasons.copies),
    wingsAt: wingsAt !== null && wingsAt <= through ? wingsAt : null,
  } as const;
}
export type Workload = ReturnType<typeof workload>;
