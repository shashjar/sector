// Detached, local evidence only. No command channel, checkpoint, player,
// live controls, KSQL storage or inferred actions from a position sample.
import * as z from "zod/mini";
import { mhz, parseChannel } from "../../avionics";
import { freeze, type Immutable } from "../fixtures/localLesson/freeze";
import { stepMs } from "../session";

const tick = z.int().check(z.gte(0), z.lte(Math.floor(Number.MAX_SAFE_INTEGER / stepMs)));
const line = z.string().check(z.maxLength(2048), z.refine(s => !!s.trim()));
const channel = z.int().check(z.refine(k => parseChannel(mhz(k)) === k));
const stamp = { tick, ordinal: z.optional(z.int().check(z.gt(0))) };
const cue = z.strictObject({
  ...stamp,
  kind: z.enum(["words", "report", "fragment", "action", "indication", "help", "note", "gap"]),
  text: line, channelKHz: z.optional(channel),
});
const finding = z.strictObject({
  ...stamp,
  kind: z.enum(["instruction", "comparison", "outcome", "receipt"]),
  revision: z.optional(line), text: line,
});
const sample = z.strictObject({
  tick, eastM: z.number(), northM: z.number(), speedMps: z.number().check(z.gte(0)),
});
const packet = z.strictObject({
  scenario: z.literal("alder-bend-1"), run: line, attempt: z.int().check(z.gt(0)), end: tick,
  title: line, assistance: line, scope: line, source: line, question: line,
  omitted: z.int().check(z.gte(0)), omittedMovement: z.int().check(z.gte(0)),
  focus: tick, cues: z.array(cue).check(z.minLength(1), z.maxLength(2048)), findings: z.array(finding).check(z.maxLength(2048)),
  path: z.array(sample).check(z.maxLength(512)), pair: z.optional(line),
});
export type Cue = z.infer<typeof cue>;
export type Finding = z.infer<typeof finding>;
export type Position = z.infer<typeof sample>;
export type Draft = z.infer<typeof packet>;
export type Trace = Immutable<Draft & { times: number[] }>;

// One slider position per time with an actual pilot observation. Private
// controller-only events never change the size or position of this slider.
export function detach(input: Draft): Trace | null {
  const parsed = packet.safeParse(input);
  if (!parsed.success) return null;
  const data = parsed.data;
  for (const series of [data.cues, data.findings, data.path]) {
    if (series.some((item, i) => item.tick > data.end || (i && item.tick < series[i - 1].tick))) return null;
  }
  if (data.path.some((item, i) => i && item.tick === data.path[i - 1].tick)) return null;
  if (data.findings.some(f => (f.kind === "instruction") !== !!f.revision)) return null;
  const times = [...new Set(data.cues.map(c => c.tick))];
  return times.includes(data.focus) ? freeze({ ...data, times }) : null;
}

export function moment(trace: Trace, index: number) {
  const tick = trace.times[index];
  if (tick === undefined) return null;
  const prior = trace.cues.filter(c => c.tick < tick);
  return {
    tick, cues: trace.cues.filter(c => c.tick === tick),
    earlier: prior, count: trace.times.length,
  };
}

// Revealing a comparison requires the learner's own explanation for this
// point. Private evidence stays out of both the markup and accessible names.
export function compare(trace: Trace, index: number, explanation: string) {
  const tick = trace.times[index];
  if (tick === undefined || !explanation.trim()) return null;
  const instruction = trace.findings.findLast(f => f.kind === "instruction" && f.tick <= tick);
  return {
    instruction,
    previousReceipt: trace.findings.findLast(f => f.kind === "receipt" && f.tick < tick),
    prior: trace.findings.findLast(f => f.kind === "comparison" && f.tick < tick),
    then: trace.findings.filter(f => f.kind !== "instruction" && f.tick === tick),
    later: trace.findings.filter(f => f.tick > tick).map(f => ({
      item: f,
      prompt: f.kind === "comparison"
        ? trace.cues.findLast(c => c.tick > tick && c.tick < f.tick && (c.kind === "report" || c.kind === "fragment"))
        : undefined,
      original: f.kind === "comparison"
        ? trace.cues.find(c => c.tick === f.tick && (c.kind === "words" || c.kind === "note")) : undefined,
    })),
    path: trace.path, pair: trace.pair, source: trace.source, question: trace.question,
  };
}

export function stampTime(tick: number) {
  const ms = tick * stepMs;
  return Math.floor(ms / 60000) + ":" + ((ms % 60000) / 1000).toFixed(2).padStart(5, "0");
}
