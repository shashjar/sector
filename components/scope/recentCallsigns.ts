import { resolveCallsign, type CandidateSet } from "@/lib/candidates";
import { registrationForms, spellOut, spokenWords } from "@/lib/phonetics";

import type { Transmission } from "./useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "./useTranscripts";

const LOOKBACK_MS = 90_000;
const FULL_ID_CONFIDENCE = 0.9;

export interface CallsignSuggestion {
  callsign: string;
  elapsedSec: number;
  sameClip: boolean;
}

interface FullCall {
  clip: Transmission;
  callsign: string;
  aircraftId: string;
  shortForms: Set<string>;
}

// A quoted suffix after "Piper", "heading" or "runway" may be missing
// decisive words. Only use a complete call at a phrase boundary.
function quoteKey(turn: TranscriptTurn) {
  const quote = turn.callsignQuote;
  if (!quote) return null;
  const offset = turn.original.indexOf(quote);
  if (offset < 0 || (offset && !/[,.:!?]\s*$/.test(turn.original.slice(0, offset)))) return null;
  return spokenWords(quote);
}

function fullCall(turn: TranscriptTurn, clip: Transmission, candidates: CandidateSet): FullCall | null {
  const { callsign, aircraftId } = turn;
  if (turn.match !== "matched" || turn.confidence < FULL_ID_CONFIDENCE || !aircraftId || !callsign) return null;
  const name = callsign.toUpperCase();
  // Only US registrations longer than their three-character abbreviation.
  if (!/^N[1-9]\d*[A-HJ-NP-Z]{0,2}$/.test(name) || name.length < 5 || name.length > 6) return null;
  const target = resolveCallsign(name, candidates);
  if (!target || target === "ambiguous" || target.aircraftId !== aircraftId) return null;
  const key = quoteKey(turn);
  if (/^N\d+$/.test(name) && key === spellOut(name.slice(1))) return null;
  const forms = registrationForms(name, target.type);
  if (!key || !forms || ![...forms.full].some((form) => spokenWords(form) === key)) return null;
  return { clip, callsign: name, aircraftId, shortForms: new Set([...forms.short].map(spokenWords)) };
}

function suggest(
  turn: TranscriptTurn,
  clip: Transmission,
  candidates: CandidateSet,
  recent: FullCall[],
): CallsignSuggestion | null {
  // No guesses for rejected identifiers, competing matches or missing quotes.
  if (turn.match !== "unmatched" || turn.matchReason !== "unresolved" || turn.callsign) return null;
  const key = quoteKey(turn);
  if (!key) return null;
  const source = recent.findLast((item) => item.shortForms.has(key));
  if (!source) return null;
  const { callsign, aircraftId } = source;
  const suffix = callsign.slice(-3);
  if (/^\d+$/.test(suffix) && key === spellOut(suffix)) return null;
  if (candidates.runways.some((runway) => runway.designator === suffix)) return null;

  // A similar call in this exchange is still a conflict even if its position
  // just expired. An address or registration alone cannot establish continuity.
  if (recent.some((other) => other.callsign.endsWith(suffix) &&
    (other.callsign !== callsign || other.aircraftId !== aircraftId))) return null;
  if (candidates.callsigns.some((other) =>
    other.aircraftId !== aircraftId && other.callsign.toUpperCase().endsWith(suffix))) return null;
  const current = resolveCallsign(callsign, candidates);
  if (!current || current === "ambiguous" || current.aircraftId !== aircraftId) return null;
  const forms = registrationForms(callsign, current.type);
  if (!forms || ![...forms.short].some((form) => spokenWords(form) === key)) return null;

  return {
    callsign,
    elapsedSec: Math.round((clip.receivedAt - source.clip.receivedAt) / 1000),
    sameClip: source.clip.id === clip.id,
  };
}

/** Rebuild only from retained, independent matches. No suggestions are sent
 * to the model, used for future matches or linked to an aircraft history. */
export function withRecentCallsigns(clips: Transmission[], entries: Map<string, TranscriptEntry>) {
  let recent: FullCall[] = [];
  const result = new Map(entries);
  for (const clip of clips) {
    const entry = entries.get(clip.id);
    if (entry?.flag) {
      // Preserve the original and quarantine the entire exchange, including
      // any potential antecedents for a later abbreviated call.
      result.set(clip.id, { status: "done", raw: entry.raw, flag: entry.flag });
      recent = [];
      continue;
    }
    const { candidates, captureRevision, receivedAt } = clip;
    if (!captureRevision || clip.replayOnly || !candidates) {
      recent = [];
      continue;
    }
    recent = recent.filter(({ clip: previous }) =>
      previous.mount === clip.mount && previous.captureRevision === captureRevision &&
      previous.candidates?.airport === candidates.airport &&
      receivedAt >= previous.receivedAt && receivedAt - previous.receivedAt <= LOOKBACK_MS);

    if (entry?.status !== "done" || !entry.grounded) continue;
    let changed = false;
    const grounded = entry.grounded.map((turn) => {
      const source = fullCall(turn, clip, candidates);
      if (source) recent.push(source);
      const suggestion = suggest(turn, clip, candidates, recent);
      if (!suggestion) return turn;
      changed = true;
      return { ...turn, corrected: null, suggestion };
    });
    if (changed) result.set(clip.id, { ...entry, grounded });
  }
  return result;
}
