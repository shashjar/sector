import type { GroundedTransmission } from "@/lib/grounding";
import { VHF_MAX_MHZ, VHF_MIN_MHZ } from "@/lib/feeds";
import { groupNumber } from "@/lib/phonetics";

type Instruction = GroundedTransmission["instructions"][number];
type Field = Exclude<keyof Instruction, "type" | "runway">;
const valueFields: Partial<Record<Instruction["type"], Field>> = {
  heading: "headingDeg",
  altitude: "altitudeFt",
  speed: "speedKt",
  squawk: "squawk",
  frequency_change: "frequencyMhz",
};

const digits = new Map([["tree", "3"], ["fife", "5"], ["niner", "9"]]);
for (let i = 0; i < 100; i++) digits.set(groupNumber(String(i))!, String(i));

// Keep adjacent digits together, including any decimal and altitude scales.
// An invalid number must fail as a whole, never leave a usable prefix behind.
function tokens(original: string) {
  const words = original.toLowerCase()
    .replace(/(\d)(?=kts?\b|ft\b|mhz\b)/g, "$1 ")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/(\d)\.(?=\d)/g, "$1 point ")
    .replace(/([a-z])-(?=[a-z])/g, "$1 ")
    .match(/[a-z0-9]+|[^\s]/g) ?? [];
  const result: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const pair = digits.get(word + " " + words[i + 1]);
    if (pair) i++;
    const part = pair ?? digits.get(word) ?? word;
    if (!/^(?:\d+|point|decimal|thousand|hundred)$/.test(part)) {
      result.push(word);
      continue;
    }
    const number = part === "point" || part === "decimal" ? "." : part;
    if (/^(?:\d|hundred|thousand)/.test(result.at(-1) ?? "")) {
      result[result.length - 1] += number;
    } else {
      result.push(number);
    }
  }
  return result;
}

// Only whole feet. Flight levels use a different pressure reference and
// cannot be presented faithfully by the current altitude-in-feet chip.
function feet(value: string) {
  if (/^[1-9]\d{2,4}$/.test(value)) return Number(value);
  const thousands = /^([1-9]\d?)thousand(?:([1-9])hundred)?$/.exec(value);
  if (thousands) return Number(thousands[1]) * 1000 + Number(thousands[2] ?? 0) * 100;
  const hundreds = /^([1-9]\d?)hundred$/.exec(value);
  return hundreds ? Number(hundreds[1]) * 100 : null;
}

// US civil VHF channels are spaced 25 kHz apart. FAA JO 7110.65 §2-4-17
// omits the last digit on air (135.275 is spoken as 135 point 27).
// Handoffs can go to a facility outside the tuned airport's frequency list.
function frequency(value: string) {
  const match = /^(\d{3})\.(\d{1,3})$/.exec(value);
  if (!match) return null;
  const fraction = match[2];
  const suffix = /^[0-9][27]$/.test(fraction) ? "5" : "0";
  const khz = Number(match[1] + fraction.padEnd(3, suffix));
  return khz >= VHF_MIN_MHZ * 1000 && khz < VHF_MAX_MHZ * 1000 && khz % 25 === 0
    ? khz / 1000 : null;
}

// Bind each value to its own radio phrase. For example "wind two seven zero
// at one five" supports neither a heading nor an assigned speed.
function evidence(original: string) {
  const found = new Map<Field, string | number | null>();
  function record(field: Field, value: number | string | null) {
    if (found.has(field) && found.get(field) !== value) found.set(field, null);
    else found.set(field, value);
  }
  if (/\b(?:not|negative|unable|disregard|correction|cancel|expect|don['’]t)\b/i.test(original)) return found;

  const words = tokens(original);
  for (let i = 1; i < words.length; i++) {
    const value = words[i];
    if (!/^\d/.test(value)) continue;
    const before = words.slice(Math.max(i - 4, 0), i).join(" ").replace(/ ,$/, "");
    const after = words[i + 1];
    const knots = /^(?:knots?|kts?)$/.test(after);
    const altitudeUnit = /^(?:feet|ft)$/.test(after);
    const mhz = after === "mhz";
    // The chips have no way to express bounds or rates, e.g. "160 knots
    // or greater" and "1000 feet per minute". Leave these in the transcript.
    const qualifier = knots || altitudeUnit ? words[i + 2] : after;
    if (/^(?:or|to|per|-|\/|meters?|metres?|mph|km|fpm|kph|khz)$/.test(qualifier)) continue;
    if (/^(?:and|,|\.)$/.test(after) && /^\d/.test(words[i + 2])) continue;

    if (/\b(?:heading|hdg)$/.test(before)) {
      const valid = /^\d{3}$/.test(value) && Number(value) > 0 && Number(value) <= 360;
      record("headingDeg", valid && !knots && !altitudeUnit && !mhz ? Number(value) : null);
    } else if (/\bsquawk(?:ing)?$/.test(before)) {
      // 0000 is unassigned. 7777 is reserved for military interception.
      const valid = /^[0-7]{4}$/.test(value) && value !== "0000" && value !== "7777";
      record("squawk", valid && !knots && !altitudeUnit && !mhz ? value : null);
    } else if (/\b(?:contact|monitor|frequency|ground|tower|approach|departure|center|clearance|atis|switch)(?: on| to)?$/.test(before)) {
      record("frequencyMhz", !knots && !altitudeUnit ? frequency(value) : null);
    } else if (/\b(?:speed|slow|reduce|increase)(?: to)?$/.test(before) || (knots && /\bmaintain$/.test(before))) {
      const valid = !/\b(?:wind|vertical) speed/.test(before) && /^\d{1,3}$/.test(value) && Number(value) > 0;
      record("speedKt", valid && !altitudeUnit && !mhz ? Number(value) : null);
    } else if (/\b(?:altitude|climb(?:ing)?|descend(?:ing)?|maintain(?:ing)?)(?: to)?$/.test(before)) {
      const altitude = feet(value);
      // A bare "maintain 180" could refer to speed.
      const ambiguous = /\bmaintain(?:ing)?$/.test(before) && /^\d{3}$/.test(value) && !altitudeUnit;
      record("altitudeFt", !knots && !mhz && !ambiguous ? altitude : null);
    }
  }
  return found;
}

export function verifyInstructionValues(original: string, proposed: Instruction[]) {
  const heard = evidence(original);
  let instructionUnverified = false;
  const instructions: Instruction[] = [];
  for (const proposal of proposed) {
    const instruction = { ...proposal };
    const primary = valueFields[instruction.type];
    for (const field of Object.values(valueFields)) {
      if (instruction[field] === null) continue;
      if (instruction[field] !== heard.get(field) || (primary && field !== primary)) {
        instructionUnverified = true;
        instruction[field] = null;
      }
    }
    // Don't leave a bare "Squawk" or "Contact" chip when its value failed.
    if (!primary || instruction[primary] !== null) instructions.push(instruction);
  }
  return { instructions, instructionUnverified };
}
