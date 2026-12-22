import { z } from "zod";

import { resolveCallsign, type CandidateSet } from "@/lib/candidates";
import { Instruction, Transmission, type GroundedTransmission } from "@/lib/grounding";
import { radioPrefix } from "@/lib/radioNames";
import {
  isLetterWord, isNumberWord, radioWords, runwaySpokenForms, spellOut, spokenForms, spokenWords,
} from "@/lib/phonetics";
import { verifyInstructionValues } from "./instructions";
import { verifyRunwayActions } from "./runwayActions";
import { runwayKey } from "./runways";

export const Proposal = Transmission.extend({
  callsignAsHeard: z.string().nullable().describe(
    "Exact callsign phrase from the original, including any aircraft type. Include even if ambiguous or unmatched. Null if absent.",
  ),
  instructions: z.array(Instruction.extend({
    runwayAsHeard: z.string().nullable().describe(
      "Exact runway number and side from the original, excluding the word runway. Null if absent.",
    ),
  })),
});

const LOW_CONFIDENCE = 0.75;

function spokenKey(phrase: string): string {
  return spokenWords(phrase).replace(/^november /, "");
}

// Derive the forms from each identifier, so even a stale list of client-supplied
// pronunciations cannot authorize a different aircraft.
function matchCallsign(phrase: string, proposed: string | null, candidates: CandidateSet) {
  const key = spokenKey(phrase);
  const matches = new Set<string>();
  let supported = false;
  const proposal = proposed?.trim().toUpperCase();
  for (const { aircraftId, callsign, type } of candidates.callsigns) {
    const id = callsign.trim().toUpperCase();
    if (id === phrase.toUpperCase() || spokenForms(id, type).some((form) => spokenKey(form) === key)) {
      // Two names can describe one aircraft, or one name can be shared.
      // Older clients supplied just one identifier per target.
      matches.add(aircraftId ?? id);
      if (matches.size > 1) return "ambiguous";
      if (id === proposal) supported = true;
    }
  }
  return supported ? resolveCallsign(proposed, candidates) : null;
}

// Compare the entire designator, including an optional leading zero. Expand
// runway suffixes separately: "L" means left here, but Lima in a callsign.
function matchesRunway(key: string, phrase: string): boolean {
  const heard = radioWords(phrase.replace(/\d+/g, (digits) => ` ${spellOut(digits)} `))
    .replace(/\bl$/, "left")
    .replace(/\br$/, "right")
    .replace(/\b(?:c|centre)$/, "center");
  const padded = key.replace(/^(\d)(?!\d)/, "0$1");
  return runwaySpokenForms(padded).includes(heard);
}

interface Quote {
  start: number;
  end: number;
  text: string;
}

function callsignQuote(original: string, quote: string | null) {
  const phrase = locate(original, quote, "callsign");
  if (!phrase) return null;
  const first = /^[a-z0-9]+/i.exec(phrase.text)?.[0] ?? "";
  if (!/^\d/.test(first) && !isNumberWord(first)) return phrase;
  const before = original.slice(0, phrase.start);
  // "Runway 32L" cannot be evidence for an aircraft ending in 32L.
  if (/\b(?:runway|rwy|heading|hdg|squawk|altimeter|frequency)[\s:-]+$/i.test(before)) return null;
  const prefix = radioPrefix(before);
  return prefix ? locate(original, prefix + phrase.text, "callsign") : phrase;
}

// Require a unique, whole-word quote. A runway number can also occur inside
// the callsign, so exclude that span when looking for a runway.
function locate(
  original: string,
  quote: string | null,
  kind: "callsign" | "runway",
  exclude?: Quote | null,
): Quote | null {
  const text = quote?.trim();
  if (!text) return null;
  let found: Quote | null = null;
  for (let start = original.indexOf(text); start >= 0; start = original.indexOf(text, start + 1)) {
    const end = start + text.length;
    if (exclude && start < exclude.end && end > exclude.start) continue;
    if (/\w/.test(original.charAt(start - 1)) || /\w/.test(original.charAt(end))) continue;
    // A whole word can still be just part of an identifier ("one left"
    // within "two one left"). Never use a truncated number as evidence.
    const before = /([a-z0-9]+)[\s-]+$/i.exec(original.slice(0, start))?.[1];
    const after = /^[\s-]+([a-z0-9]+)/i.exec(original.slice(end))?.[1];
    if ((before && isNumberWord(before)) || (after && isNumberWord(after))) continue;
    if (after && kind === "callsign" && isLetterWord(after)) continue;
    if (after && kind === "runway" && /^(left|right|cent(?:er|re)|[lrc])$/i.test(after)) continue;
    if (found) return null;
    found = { start, end, text };
  }
  return found;
}

export function verifyTransmissions(
  transcript: string,
  proposals: z.infer<typeof Proposal>[],
  candidates: CandidateSet,
): GroundedTransmission[] {
  // Verify the split before trusting any quoted text. A single turn needs
  // no model-provided boundaries at all.
  let remaining = transcript;
  return proposals.map((proposal, index) => {
    const { speaker, confidence, callsignAsHeard } = proposal;
    const original = proposals.length === 1 ? transcript : proposal.original.trim();
    if (!original || !remaining.startsWith(original)) throw new Error("Invalid transcript split");
    remaining = remaining.slice(original.length).trimStart();
    if (index === proposals.length - 1 && remaining) throw new Error("Incomplete transcript split");

    const phrase = callsignQuote(original, callsignAsHeard);
    const candidate = phrase && matchCallsign(phrase.text, proposal.callsign, candidates);
    const callsign = candidate && candidate !== "ambiguous" ? candidate.callsign : null;
    let match: GroundedTransmission["match"];
    if (candidate === "ambiguous") match = "ambiguous";
    else if (!callsign) match = proposal.callsign === null ? "unmatched" : "rejected";
    else match = confidence < LOW_CONFIDENCE ? "low_confidence" : "matched";

    // Report only what we can establish from this turn and its saved traffic.
    // Never pass a rejected identifier (or the model's explanation) to the UI.
    let matchReason: GroundedTransmission["matchReason"];
    if (match === "unmatched" || match === "rejected") {
      if (!callsignAsHeard?.trim()) matchReason = "no_identifier";
      else if (!phrase) matchReason = "unclear_quote";
      else if (!candidates.callsigns.length) matchReason = "no_candidates";
      else if (!proposal.callsign) matchReason = "unresolved";
      else if (!resolveCallsign(proposal.callsign, candidates)) matchReason = "outside_set";
      else matchReason = "words_disagree";
    }

    const edits: { start: number; end: number; replacement: string }[] = [];
    if (match === "matched" && phrase && callsign) {
      edits.push({ ...phrase, replacement: callsign });
    }

    let runwayUnverified = false;
    const proposed = proposal.instructions.map(({ runway, runwayAsHeard, ...instruction }) => {
      if (runway === null && runwayAsHeard === null) return { ...instruction, runway: null };
      const key = runway && runwayKey(runway);
      const end = key && candidates.runways.find((r) => runwayKey(r.designator) === key);
      const number = locate(original, runwayAsHeard, "runway", phrase);
      if (!end || !number || !matchesRunway(key, number.text)) {
        runwayUnverified = true;
        return { ...instruction, runway: null };
      }
      edits.push({ ...number, replacement: end.designator });
      return { ...instruction, runway: end.designator };
    });
    const withoutCallsign = phrase
      ? original.slice(0, phrase.start) + " … " + original.slice(phrase.end)
      : original;
    const numeric = verifyInstructionValues(withoutCallsign, proposed);
    const trailingCallsign = !!phrase && phrase.start > 0 && !/[a-z0-9]/i.test(original.slice(phrase.end));
    const { instructions, withheld, possibleReadback } = verifyRunwayActions(
      transcript, withoutCallsign, speaker, numeric.instructions, trailingCallsign,
    );
    const instructionUnverified = numeric.instructionUnverified || withheld;

    // Apply right to left so offsets always refer to the untouched transcript.
    let corrected = original;
    let boundary = original.length;
    for (const { start, end, replacement } of edits.sort((a, b) => b.start - a.start)) {
      if (end > boundary) throw new Error("Overlapping transcript edits");
      corrected = corrected.slice(0, start) + replacement + corrected.slice(end);
      boundary = start;
    }
    return {
      speaker: possibleReadback ? "unknown" : speaker,
      match,
      matchReason,
      // Only a uniquely located quote may support local conversation context.
      ...(phrase && (match === "matched" || matchReason === "unresolved") && { callsignQuote: phrase.text }),
      callsign,
      confidence: callsign ? confidence : 0,
      original,
      corrected: !runwayUnverified && !instructionUnverified && (match === "matched" || match === "unmatched")
        ? corrected : null,
      runwayUnverified,
      ...(instructionUnverified && { instructionUnverified }),
      instructions,
    };
  });
}
