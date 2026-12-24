import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { registrationForms, spokenForms, spokenWords } from "@/lib/phonetics";

interface Side {
  clip: Transmission;
  turn: TranscriptTurn;
}

export interface Exchange {
  instruction: Side;
  reply: Side;
}

// A pair may include an abbreviated identifier. Highlight a difference only
// with a full quote and one complete, unqualified heading phrase on each side.
function turnWord({ clip, turn }: Side, heading: string) {
  const { original, callsign, callsignQuote: quote } = turn;
  if (!callsign || !quote || !/^[a-z0-9 -]+$/i.test(quote)) return;
  const type = clip.candidates?.callsigns.find(c => c.callsign === callsign && c.aircraftId === turn.aircraftId)?.type;
  const full = registrationForms(callsign, type)?.full ?? spokenForms(callsign, type);
  const key = spokenWords(quote);
  if (![...full].some(form => spokenWords(form) === key)) return;

  const parts = original.trim().replace(/\.$/, "").split(quote);
  if (parts.length !== 2) return;
  const [before, after] = parts;
  if (before && after) return;
  const phrase = before ? before.replace(/,\s*$|\s+$/, "") : after.replace(/^(?:,\s*|\s+)/, "");
  if (phrase === (before || after)) return; // Missing a word boundary at the identifier.
  const match = /^(?:turn(?:ing)?\s+)?(left|right)(?:\s+to)?\s+heading\s+(\d{3}|[a-z]+\s+[a-z]+\s+[a-z]+)$/i.exec(phrase);
  if (!match || spokenWords(match[2]) !== spokenWords(heading)) return;
  return { start: original.indexOf(phrase) + phrase.indexOf(match[1]), word: match[1] };
}

/** Only for revealed pairs. An absent cue leaves agreement unresolved. */
export function turnDifference(pair: Exchange) {
  const [order] = pair.instruction.turn.instructions;
  const heading = order.headingDeg;
  if (order.type !== "heading" || !heading || heading !== pair.reply.turn.instructions[0].headingDeg) return;
  const digits = String(heading).padStart(3, "0");
  const instruction = turnWord(pair.instruction, digits);
  const reply = turnWord(pair.reply, digits);
  if (instruction && reply && instruction.word.toLowerCase() !== reply.word.toLowerCase()) {
    return { instruction, reply };
  }
}

const runwayActions = {
  hold_short: /\bhold(?:ing)? short\b/i,
  landing_clearance: /\bcleared to land\b/i,
  takeoff_clearance: /\bcleared for take[ -]?off\b/i,
  line_up_and_wait: /\blin(?:e|ing) up (?:and )?wait\b/i,
};

const fields = ["runway", "headingDeg", "altitudeFt", "speedKt", "squawk", "frequencyMhz"] as const;
const uncertain = /\b(?:not|negative|unable|disregard|correction|cancel(?:led|ed)?|expect|don['’]t|confirm|verify|say again|stand ?by|instead|except|amended|blocked)\b|\?/i;

function eligible(entry?: TranscriptEntry) {
  if (entry?.status !== "done" || entry.error || entry.flag || entry.grounded?.length !== 1) return;
  const turn = entry.grounded[0];
  if (!turn.aircraftId || !turn.callsign || !turn.callsignQuote || turn.match !== "matched" ||
    turn.suggestion || turn.confidence < 0.9 || turn.instructionUnverified || turn.runwayUnverified ||
    turn.original !== entry.raw || uncertain.test(turn.original) || turn.instructions.length !== 1) return;
  return turn;
}

function repeatsInstruction(call: TranscriptTurn, response: TranscriptTurn) {
  const [order] = call.instructions;
  const [reply] = response.instructions;
  if (reply.type !== "readback" && reply.type !== order.type) return false;
  // The verifier already checks spoken values in each clip. Require the
  // complete set again here. Runway alone never identifies the action.
  if (!fields.every(field => order[field] === reply[field])) return false;
  if (order.runway !== null) {
    if (!(order.type in runwayActions)) return false;
    const action = runwayActions[order.type as keyof typeof runwayActions];
    return action.test(call.original) && action.test(response.original);
  }
  switch (order.type) {
    case "heading": return order.headingDeg !== null;
    case "altitude": return order.altitudeFt !== null;
    case "speed": return order.speedKt !== null;
    case "squawk": return order.squawk !== null;
    case "frequency_change": return order.frequencyMhz !== null;
    default: return false;
  }
}

/** Only adjacent, complete, separately playable recordings can form a pair.
 * Run on the unfiltered capture order, regardless of when requests finish.
 * Omitted, still pending and ambiguous clips all break adjacency. */
export function readbackPairs(clips: readonly Transmission[], entries: ReadonlyMap<string, TranscriptEntry>) {
  const pairs = new Map<string, Exchange>();
  for (let i = 1; i < clips.length; i++) {
    const a = clips[i - 1];
    const b = clips[i];
    if (a.mount !== b.mount || a.captureRevision == null || a.captureRevision !== b.captureRevision ||
      a.reason !== "silence" || b.reason !== "silence" || a.noisePaused || b.noisePaused) continue;
    // Allow a little overlap for the segmenter's audio pre-roll.
    const gap = b.receivedAt - a.receivedAt - b.durationSec * 1000;
    if (gap < -1000 || gap > 8000 || b.receivedAt <= a.receivedAt) continue;
    const call = eligible(entries.get(a.id));
    const response = eligible(entries.get(b.id));
    if (call?.speaker !== "controller" || response?.speaker !== "aircraft" ||
      call.aircraftId !== response.aircraftId || call.callsign !== response.callsign ||
      !repeatsInstruction(call, response)) continue;
    const pair = { instruction: { clip: a, turn: call }, reply: { clip: b, turn: response } };
    pairs.set(a.id, pair);
    pairs.set(b.id, pair);
  }
  return pairs;
}
