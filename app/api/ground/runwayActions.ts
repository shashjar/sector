import type { GroundedTransmission } from "@/lib/grounding";

type Instruction = GroundedTransmission["instructions"][number];

// Match the whole action. A runway number, "ready for takeoff", "depart"
// or a paraphrase by the model cannot establish a clearance.
const phrases: Partial<Record<Instruction["type"], RegExp>> = {
  takeoff_clearance: /\bcleared for (?:immediate )?take ?off\b/,
  landing_clearance: /\bcleared to land\b/,
  line_up_and_wait: /\bline up (?:and )?wait\b/,
  hold_short: /\bhold short\b/,
};

// A model may split "not" or "cancel" into a separate turn. A false
// negative is preferable to promoting a rescinded instruction.
const uncertain = /\?|\b(?:no(?! factor\b)|not|never|negative|unable|disregard|correction|correcting|cancel\w*|expect\w*|don['’]?t|isn['’]?t|aren['’]?t|confirm|verify|repeat|say again|stand ?by|instead|except|amend\w*|blocked|if|unless|request\w*|ready|are we|did you|can we|will be|would be|was|were|go around|abort\w*|reject\w*)\b/;

function normalize(text: string) {
  return text.toLowerCase().replace(/[\s\u2010-\u2015-]+/g, " ");
}

export function verifyRunwayActions(
  transcript: string,
  original: string,
  speaker: GroundedTransmission["speaker"],
  proposals: Instruction[],
  trailingCallsign: boolean,
) {
  const words = normalize(original);
  const doubtful = uncertain.test(normalize(transcript));
  let withheld = false;
  let possibleReadback = false;
  const instructions: Instruction[] = [];
  for (const item of proposals) {
    const phrase = phrases[item.type];
    if (!phrase) {
      instructions.push(item);
      continue;
    }
    if (doubtful || speaker === "unknown" || !phrase.test(words)) {
      withheld = true;
      continue;
    }
    // A callsign at the end is consistent with a pilot repeating the words.
    // Don't assert either a controller clearance or a definite speaker then.
    if (speaker === "controller" && trailingCallsign) {
      possibleReadback = true;
      withheld = true;
      continue;
    }
    instructions.push(speaker === "aircraft" ? { ...item, type: "readback" } : item);
  }
  return { instructions, withheld, possibleReadback };
}
