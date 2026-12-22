import { z } from "zod";
import { GroundingResponse } from "../../lib/grounding.ts";
import { actions } from "./corpus.ts";

const base = z.object({
  id: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), speech: z.string(),
  seconds: z.number().positive(),
  cost: z.union([z.string().trim().min(1), z.number()]).transform(Number).pipe(z.number().nonnegative()).optional(),
});
const row = z.union([
  base.extend({ raw: z.string(), speechMs: z.number().nonnegative() }),
  base.extend({
    grounding: z.string(), turns: GroundingResponse.shape.transmissions.nullable(),
    groundMs: z.number().nonnegative().nullable(),
  }),
]);
type Label = { id: string; condition: string; callsign: string | null; runway: string | null; action: string | null };
type Field = "callsign" | "runway" | "action" | "hold";
const count = () => ({ positive: 0, correct: 0, withheld: 0, wrong: 0, negative: 0, falsePositive: 0 });

function latency(times: number[]) {
  if (!times.length) return { p50ms: null, p95ms: null };
  times.sort((a, b) => a - b);
  const p50ms = (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2;
  return { p50ms, p95ms: times[Math.ceil(times.length * 0.95) - 1] };
}

export function evaluate(input: unknown, labels: Label[], hashes: Map<string, string>, speech: string, grounding: string) {
  const rows = z.array(row).parse(input);
  const metrics = { callsign: count(), runway: count(), action: count(), hold: count() };
  const times: number[] = [];
  const matchTimes: number[] = [];
  let matchCost = 0, matchUnpriced = 0;
  const issues: string[] = [];
  let cost = 0, unpriced = 0, missingText = 0, failedMatch = 0;
  for (const label of labels) {
    const records = rows.filter(r => r.id === label.id);
    const audio = records.filter(r => "raw" in r);
    const match = records.filter(r => "grounding" in r && r.grounding === grounding);
    const a = audio[0], m = match[0];
    if (records.some(r => r.sha256 !== hashes.get(label.id) || r.speech !== speech) ||
        audio.length !== 1 || match.length !== 1 || !("groundMs" in m) ||
        (m.groundMs === null) !== !a.raw) throw new Error("Incomplete or inconsistent clip " + label.id);
    if (!a.raw) missingText++;
    if (m.turns === null) failedMatch++;
    if (a.cost === undefined || (a.raw && m.cost === undefined)) unpriced++;
    else cost += a.cost + (m.cost ?? 0);
    times.push(a.speechMs + (m.groundMs ?? 0));
    if (m.groundMs !== null) {
      matchTimes.push(m.groundMs);
      if (m.cost === undefined) matchUnpriced++;
      else matchCost += m.cost;
    }

    function check(field: Field, expected: string | null, found: string[]) {
      if (expected === "skip") return;
      const normalize = (s: string) => field === "runway" ? s.replace(/^0(?=\d)/, "") : s;
      const distinct = new Set(found.map(normalize));
      const stat = metrics[field];
      if (expected === null) {
        stat.negative++;
        if (!distinct.size) return;
        stat.falsePositive++;
      } else {
        stat.positive++;
        if (!distinct.size) stat.withheld++;
        else if (distinct.size === 1 && distinct.has(normalize(expected))) {
          stat.correct++;
          return;
        } else stat.wrong++;
      }
      issues.push(label.id + " " + field + " " + (expected ?? "none") + " => " + ([...distinct].join(",") || "none"));
    }
    const turns = m.turns ?? [];
    const instructions = turns.flatMap(t => t.instructions);
    check("callsign", label.callsign, turns.flatMap(t => t.match === "matched" && t.callsign ? [t.callsign] : []));
    check("runway", label.runway, instructions.flatMap(i => i.runway ? [i.runway] : []));
    const types = instructions.map(i => i.type);
    // Only controller actions count. A pilot readback is a negative control.
    const relevant = types.filter(t => actions.some(action => action === t));
    check("action", label.action, relevant);
    if (label.action !== "skip") {
      check("hold", label.action === "hold_short" ? label.action : null, types.filter(t => t === "hold_short"));
    }
  }
  const matching = { requests: matchTimes.length, cost: matchCost, unpriced: matchUnpriced, ...latency(matchTimes) };
  return { metrics, issues, cost, unpriced, missingText, failedMatch, ...latency(times), matching };
}
