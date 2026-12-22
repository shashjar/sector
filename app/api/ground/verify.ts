import { z } from "zod";

import { validateCallsign, type CandidateSet } from "@/lib/candidates";
import { Instruction, Transmission, type GroundedTransmission } from "@/lib/grounding";
import { spellOut } from "@/lib/phonetics";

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

// Compare only the phrase actually heard. A shared suffix elsewhere in the
// traffic picture doesn't make a fully spoken registration ambiguous.
function spokenKey(phrase: string): string {
  return phrase.toLowerCase()
    .replace(/[a-z]*\d+[a-z]*/g, (id) => spellOut(id))
    .replace(/[^a-z]+/g, " ").trim()
    .replace(/\btree\b/g, "three")
    .replace(/\bfife\b/g, "five")
    .replace(/\bniner\b/g, "nine")
    .replace(/\balpha\b/g, "alfa")
    .replace(/^november /, "");
}

function ambiguous(phrase: string, candidates: CandidateSet): boolean {
  const key = spokenKey(phrase);
  const matches = new Set<string>();
  for (const { callsign, spoken } of candidates.callsigns) {
    if (spoken.some((form) => spokenKey(form) === key)) {
      matches.add(callsign.trim().toUpperCase());
      if (matches.size > 1) return true;
    }
  }
  return false;
}

function runwayKey(value: string): string | null {
  const key = value.trim().toUpperCase();
  return /^(0?[1-9]|[12]\d|3[0-6])[LRC]?$/.test(key) ? key.replace(/^0/, "") : null;
}

// A valid parallel runway is still a guess if the side was missing or different.
function sameSide(designator: string, phrase: string): boolean {
  const side = /[LRC]$/.exec(designator)?.[0];
  const heard = /(?:^|[^a-z])(left|right|cent(?:er|re)|[lrc])$/i.exec(phrase)?.[1];
  return side === heard?.[0].toUpperCase();
}

interface Quote {
  start: number;
  end: number;
  text: string;
}

// Require a unique, whole-word quote. A runway number can also occur inside
// the callsign, so exclude that span when looking for a runway.
function locate(original: string, quote: string | null, exclude?: Quote | null): Quote | null {
  const text = quote?.trim();
  if (!text) return null;
  let found: Quote | null = null;
  for (let start = original.indexOf(text); start >= 0; start = original.indexOf(text, start + 1)) {
    const end = start + text.length;
    if (exclude && start < exclude.end && end > exclude.start) continue;
    if (/\w/.test(original.charAt(start - 1)) || /\w/.test(original.charAt(end))) continue;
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

    const phrase = locate(original, callsignAsHeard);
    const isAmbiguous = phrase && ambiguous(phrase.text, candidates);
    const callsign = phrase && !isAmbiguous ? validateCallsign(proposal.callsign, candidates) : null;
    let match: GroundedTransmission["match"];
    if (isAmbiguous) match = "ambiguous";
    else if (!callsign) match = proposal.callsign === null ? "unmatched" : "rejected";
    else match = confidence < LOW_CONFIDENCE ? "low_confidence" : "matched";

    const edits: { start: number; end: number; replacement: string }[] = [];
    if (match === "matched" && phrase && callsign) {
      edits.push({ ...phrase, replacement: callsign });
    }

    let runwayUnverified = false;
    const instructions = proposal.instructions.map(({ runway, runwayAsHeard, ...instruction }) => {
      if (runway === null && runwayAsHeard === null) return { ...instruction, runway: null };
      const key = runway && runwayKey(runway);
      const end = key && candidates.runways.find((r) => runwayKey(r.designator) === key);
      const number = locate(original, runwayAsHeard, phrase);
      if (!end || !number || !sameSide(end.designator, number.text)) {
        runwayUnverified = true;
        return { ...instruction, runway: null };
      }
      edits.push({ ...number, replacement: end.designator });
      return { ...instruction, runway: end.designator };
    });

    // Apply right to left so offsets always refer to the untouched transcript.
    let corrected = original;
    let boundary = original.length;
    for (const { start, end, replacement } of edits.sort((a, b) => b.start - a.start)) {
      if (end > boundary) throw new Error("Overlapping transcript edits");
      corrected = corrected.slice(0, start) + replacement + corrected.slice(end);
      boundary = start;
    }
    return {
      speaker,
      match,
      callsign,
      confidence: callsign ? confidence : 0,
      original,
      corrected: !runwayUnverified && (match === "matched" || match === "unmatched")
        ? corrected : null,
      runwayUnverified,
      instructions,
    };
  });
}
