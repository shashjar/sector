import type { GroundedTransmission } from "./grounding";
import { spellOut } from "./phonetics";

const publications = "https://www.faa.gov/air_traffic/publications/atpubs/";
export const FAA_GLOSSARY = publications + "pcg_html/index.html";
export const FAA_RADIO = publications + "aim_html/chap4_section_2.html";
export const FAA_AIRPORTS = publications + "aim_html/chap4_section_3.html";

type Turn = GroundedTransmission & { suggestion?: unknown };
type Instruction = Turn["instructions"][number]["type"];

interface Term {
  phrase: RegExp;
  name: string;
  meaning: string;
  /** An instruction label must also have evidence in the original words. */
  instruction?: Instruction;
}

const readback = {
  name: "Readback",
  meaning: "Repeating a message so the sender can check what was heard.",
};

// Local teaching definitions, based on the FAA Pilot/Controller Glossary
// and AIM 4-2 / 4-3. Never interpolate instructions, runway IDs or values.
const glossary: Term[] = [
  {
    phrase: /\bcleared to land\b/, instruction: "landing_clearance", name: "Cleared to land",
    meaning: "The phrase a controller uses to authorize a landing.",
  },
  {
    phrase: /\bcleared for take ?off\b/, instruction: "takeoff_clearance", name: "Cleared for takeoff",
    meaning: "The phrase a controller uses to authorize departure from a runway.",
  },
  {
    phrase: /\b(?:line up and wait|luaw)\b/, instruction: "line_up_and_wait", name: "Line up and wait (LUAW)",
    meaning: "The aircraft lines up on the departure runway. Takeoff needs a separate clearance.",
  },
  {
    phrase: /\bhold(?:ing)? short\b/, instruction: "hold_short", name: "Hold short",
    meaning: "A movement limit. The aircraft stays on the near side of the specified point.",
  },
  {
    phrase: /\b(?:contact|monitor)\b/, instruction: "frequency_change", name: "Frequency change",
    meaning: "“Contact” calls for radio communication with another station. “Monitor” means listening for a call.",
  },
  {
    phrase: /\b(?:speed|knots|kt|kts)\b/, instruction: "speed", name: "Speed adjustment",
    meaning: "Controllers use speed changes to space flights. The abbreviation kt means knots.",
  },
  {
    phrase: /\b(?:climb|descend|maintain|altitude|feet|ft|flight level)\b/, instruction: "altitude", name: "Altitude",
    meaning: "A vertical position relative to a reference level, often expressed in feet (ft).",
  },
  {
    phrase: /\btraffic\b(?! pattern)/, instruction: "traffic_advisory", name: "Traffic advisory",
    meaning: "Information drawing attention to another aircraft nearby or along the route.",
  },
  {
    phrase: /\b(?:taxi|taxiing)\b/, name: "Taxi",
    meaning: "Movement of an aircraft on the airport surface under its own power.",
  },
  {
    phrase: /\b(?:heading|hdg)\b/, name: "Heading (HDG)",
    meaning: "The direction the aircraft’s nose points, expressed in degrees.",
  },
  {
    phrase: /\bsquawk(?:ing)?\b/, name: "Squawk",
    meaning: "A reference to the aircraft’s transponder, often followed by a four-digit code.",
  },
  { phrase: /\bread ?back\b/, ...readback },
  {
    phrase: /\bradar contact\b/, name: "Radar contact",
    meaning: "A controller has identified the aircraft on a surveillance display.",
  },
  {
    phrase: /\bnegative contact\b/, name: "Negative contact",
    meaning: "A pilot reports unseen traffic or an unsuccessful radio call on another frequency.",
  },
  {
    phrase: /\btraffic in sight\b/, name: "Traffic in sight",
    meaning: "The pilot reports seeing the aircraft the controller pointed out.",
  },
  {
    phrase: /\b(?:runway|rwy)(?:\b|(?=\d))/, name: "Runway (RWY)",
    meaning: "The prepared strip for takeoffs and landings. Its number usually reflects its approximate magnetic direction.",
  },
  {
    phrase: /\btraffic pattern\b/, name: "Traffic pattern",
    meaning: "The usual flow of aircraft arriving at and departing from an airport.",
  },
  {
    phrase: /\bdownwind\b/, name: "Downwind",
    meaning: "The part of the traffic pattern parallel to the runway, opposite the landing direction.",
  },
  {
    phrase: /\b(?:left base|right base|base leg)\b/, name: "Base leg",
    meaning: "The part of a typical traffic pattern between downwind and final.",
  },
  {
    phrase: /\b(?:on final|short final|final approach|turning final|mile final)\b/, name: "Final approach",
    meaning: "The path toward the runway along its extended centerline.",
  },
  {
    phrase: /\btouch and go\b/, name: "Touch and go",
    meaning: "A landing followed by takeoff without stopping or leaving the runway.",
  },
  {
    phrase: /\bgo ?around\b/, name: "Go-around",
    meaning: "An approach to landing ends with the aircraft continuing in flight.",
  },
  {
    phrase: /\b(?:atis|a t i s)\b/, name: "ATIS",
    meaning: "Automatic Terminal Information Service. A repeating broadcast of airport and weather information.",
  },
  {
    phrase: /\b(?:atc|a t c)\b/, name: "ATC",
    meaning: "Air traffic control. The service that manages the safe, orderly flow of aircraft.",
  },
  {
    phrase: /\b(?:ads ?b|a d s b)\b/, name: "ADS-B",
    meaning: "Automatic Dependent Surveillance–Broadcast. ADS-B Out sends position and identification information.",
  },
  {
    phrase: /\b(?:ctaf|c t a f)\b/, name: "CTAF",
    meaning: "Common Traffic Advisory Frequency. A shared channel for airport traffic when no tower is operating.",
  },
  {
    phrase: /\b(?:ifr|i f r)\b/, name: "IFR",
    meaning: "Instrument flight rules. The term can also describe a type of flight plan.",
  },
  {
    phrase: /\b(?:vfr|v f r)\b/, name: "VFR",
    meaning: "Visual flight rules. The term can also describe weather suitable for visual flight under those rules.",
  },
  {
    phrase: /\b(?:ils|i l s)\b/, name: "ILS",
    meaning: "Instrument Landing System. It provides precise lateral and vertical guidance for an approach.",
  },
  {
    phrase: /\b(?:rnav|r nav)\b/, name: "RNAV",
    meaning: "Area navigation. Aircraft can follow a route between waypoints using available navigation systems.",
  },
  {
    phrase: /\baltimeter\b/, name: "Altimeter",
    meaning: "An instrument that indicates altitude. An altimeter setting is the pressure reference it uses.",
  },
  { phrase: /\broger\b/, name: "Roger", meaning: "The speaker received the last message. Agreement is a separate question." },
  { phrase: /\bwilco\b/, name: "Wilco", meaning: "The speaker understood the message and intends to comply." },
  { phrase: /\baffirmative\b/, name: "Affirmative", meaning: "A yes answer." },
  { phrase: /\bnegative\b/, name: "Negative", meaning: "A no answer, a refusal or a correction." },
  { phrase: /\bunable\b/, name: "Unable", meaning: "The speaker cannot comply with a request or instruction." },
  { phrase: /\bstand ?by\b/, name: "Stand by", meaning: "A brief pause before a reply. The request is still pending." },
  { phrase: /\bsay again\b/, name: "Say again", meaning: "A request to repeat some or all of a message." },
  { phrase: /\bcorrection\b/, name: "Correction", meaning: "The speaker is replacing an error in the message." },
];

function spelling(turn: Turn) {
  const id = turn.callsign?.trim().toUpperCase();
  if (!id || turn.match !== "matched" || turn.suggestion || !/^[A-Z0-9]+(?:-[A-Z0-9]+)?$/.test(id)) return null;
  return Array.from(id.replace("-", ""), (character) => {
    const word = spellOut(character, true);
    return /\d/.test(character) ? word : word[0].toUpperCase() + word.slice(1);
  }).join(" ");
}

export function studyNotes(turn: Turn) {
  // Search only the original words outside an identified callsign. Neither
  // proposed corrections nor nearby callsigns supply teaching material.
  const original = turn.callsignQuote ? turn.original.replace(turn.callsignQuote, " ") : turn.original;
  const words = original.toLowerCase().replace(/[^a-z0-9]+/g, " ");
  const uncertain = turn.runwayUnverified || turn.instructionUnverified ||
    turn.match === "low_confidence" || turn.match === "ambiguous" || turn.match === "rejected" ||
    original.includes("?") || /\b(?:no|not|never|unable|negative|cancel\w*|request\w*|expect\w*|verify|confirm|correction)\b/.test(words) ||
    /\w+n t\b/.test(words);
  const matches = glossary.flatMap((term) => {
    if (term.instruction && (uncertain || !turn.instructions.some((i) => i.type === term.instruction))) return [];
    const match = words.match(term.phrase);
    if (!match || match.index === undefined) return [];
    return [{ start: match.index, end: match.index + match[0].length, term }];
  });
  // Keep the specific phrase ("negative contact") over its shorter parts.
  matches.sort((a, b) => a.start - b.start || b.end - a.end);
  const terms = [];
  let end = 0;
  for (const match of matches) {
    if (match.start < end) continue;
    end = match.end;
    terms.push({ name: match.term.name, meaning: match.term.meaning });
  }
  // The Readback chip names a kind of reply, not a clearance. Explain
  // its label without asserting which previous message it answered.
  if (!uncertain && turn.speaker === "aircraft" && turn.instructions.some((i) => i.type === "readback") &&
    !terms.some((term) => term.name === readback.name)) terms.push(readback);
  return { spelling: spelling(turn), terms };
}
