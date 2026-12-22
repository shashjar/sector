/**
 * How a callsign is written versus how it is said.
 *
 * This is the translation layer the whole grounding step rests on. ADS-B gives
 * us `N5432L` and `UAL1334`; a controller never says either of those.
 */

import { aircraftNames, TELEPHONY } from "./radioNames";

/** ICAO spelling alphabet. */
const LETTERS: Record<string, string> = {
  A: "alfa",
  B: "bravo",
  C: "charlie",
  D: "delta",
  E: "echo",
  F: "foxtrot",
  G: "golf",
  H: "hotel",
  I: "india",
  J: "juliett",
  K: "kilo",
  L: "lima",
  M: "mike",
  N: "november",
  O: "oscar",
  P: "papa",
  Q: "quebec",
  R: "romeo",
  S: "sierra",
  T: "tango",
  U: "uniform",
  V: "victor",
  W: "whiskey",
  X: "x-ray",
  Y: "yankee",
  Z: "zulu",
};

const DIGITS: Record<string, string> = {
  "0": "zero",
  "1": "one",
  "2": "two",
  "3": "three",
  "4": "four",
  "5": "five",
  "6": "six",
  "7": "seven",
  "8": "eight",
  "9": "nine",
};

/**
 * Radio-specific digit pronunciations.
 */
const RADIO_DIGITS: Record<string, string> = {
  "3": "tree",
  "5": "fife",
  "9": "niner",
};

const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

const TEENS = [
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const LETTER_WORDS = new Set([...Object.values(LETTERS), "alpha", "juliet", "xray"]);

export function isLetterWord(token: string): boolean {
  return /^[a-z]$/i.test(token) || LETTER_WORDS.has(token.toLowerCase());
}

const NUMBER_WORDS = new Set([
  ...Object.values(DIGITS), ...Object.values(RADIO_DIGITS), ...TEENS, ...TENS.slice(2),
]);

export function isNumberWord(token: string): boolean {
  return /^\d+$/.test(token) || NUMBER_WORDS.has(token.toLowerCase());
}

/** 0–99 as spoken English. Used for the grouped forms of flight numbers. */
function twoDigitWords(value: number): string {
  if (value < 10) return DIGITS[String(value)];
  if (value < 20) return TEENS[value - 10];
  const tens = TENS[Math.floor(value / 10)];
  const ones = value % 10;
  return ones === 0 ? tens : `${tens} ${DIGITS[String(ones)]}`;
}

/** Each character spoken individually: "5432L" → "five four three two lima". */
export function spellOut(text: string, radioDigits = false): string {
  return [...text.toUpperCase()]
    .map((char) => {
      if (char in DIGITS) {
        return radioDigits && char in RADIO_DIGITS ? RADIO_DIGITS[char] : DIGITS[char];
      }
      return LETTERS[char] ?? char;
    })
    .filter((word) => word.trim() !== "")
    .join(" ");
}

export function radioWords(value: string): string {
  return value.toLowerCase()
    .replace(/[^a-z]+/g, " ").trim()
    .replace(/\btree\b/g, "three")
    .replace(/\bfife\b/g, "five")
    .replace(/\bniner\b/g, "nine")
    .replace(/\balpha\b/g, "alfa")
    .replace(/\bjuliet\b/g, "juliett");
}

export function spokenWords(phrase: string): string {
  const expanded = phrase.replace(/[a-z0-9]+/gi, (token) =>
    token.length === 1 || /\d/.test(token) ? spellOut(token) : token,
  );
  return radioWords(expanded);
}

/**
 * A flight number as controllers group it: 1334 becomes "thirteen thirty-four",
 * 2058 "twenty fifty-eight", 679 "six seventy-nine".
 */
export function groupNumber(digits: string): string | null {
  if (!/^\d+$/.test(digits)) return null;

  if (digits.length === 4) {
    const high = Number(digits.slice(0, 2));
    const low = Number(digits.slice(2));
    // A leading zero is read as a digit — "zero six", never "six".
    const highWords = digits[0] === "0" ? spellOut(digits.slice(0, 2)) : twoDigitWords(high);
    const lowWords = digits[2] === "0" && low < 10 ? spellOut(digits.slice(2)) : twoDigitWords(low);
    return `${highWords} ${lowWords}`;
  }

  if (digits.length === 3) {
    const low = Number(digits.slice(1));
    const lowWords = digits[1] === "0" && low < 10 ? spellOut(digits.slice(1)) : twoDigitWords(low);
    return `${DIGITS[digits[0]]} ${lowWords}`;
  }

  if (digits.length <= 2) return digits[0] === "0" ? spellOut(digits) : twoDigitWords(Number(digits));
  return null;
}

/** Separate full registrations from abbreviations so a short call can
 * never serve as proof that the full identifier was previously spoken. */
export function registrationForms(callsign: string, aircraftType?: string | null) {
  const raw = callsign.trim().toUpperCase();
  const match = raw.match(/^N(\d+[A-Z]{0,2})$/);
  if (!match) return null;
  const tail = match[1];
  const names = aircraftNames(aircraftType);
  const full = new Set([spellOut(raw), spellOut(raw, true), spellOut(tail)]);
  for (const name of names) full.add(`${name} ${spellOut(tail)}`);

  const short = new Set<string>();
  if (tail.length >= 3) {
    const suffix = tail.slice(-3);
    short.add(spellOut(suffix));
    const pair = suffix.match(/^(\d{2})([A-Z])$/);
    if (pair) short.add(`${groupNumber(pair[1])} ${LETTERS[pair[2]]}`);
    for (const identifier of [...short]) {
      for (const name of names) short.add(`${name} ${identifier}`);
    }
    if (tail.length === 3) {
      for (const form of short) full.add(form);
      short.clear();
    }
  }
  return { full, short };
}

/**
 * Every way a callsign might be spoken.
 *
 * Ordered roughly most to least likely, though the model sees the whole list
 * rather than being asked to prefer one. `aircraftType` is used only for the
 * "Cessna three two lima" form, which is how a tower addresses light aircraft
 * whose type it can see.
 */
export function spokenForms(callsign: string, aircraftType?: string | null): string[] {
  const raw = callsign.trim().toUpperCase();
  if (raw === "") return [];

  const forms = new Set<string>();

  // Airline: three-letter operator code followed by a flight number.
  const airline = raw.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
  if (airline) {
    const [, code, flight] = airline;
    const digits = flight.replace(/\D/g, "");
    const suffix = flight.slice(digits.length);
    const spelledSuffix = suffix ? ` ${spellOut(suffix)}` : "";

    const grouped = groupNumber(digits);
    for (const name of TELEPHONY[code] ?? []) {
      forms.add(`${name} ${spellOut(digits)}${spelledSuffix}`);
      if (grouped) forms.add(`${name} ${grouped}${spelledSuffix}`);
    }
    // Some operators have no telephony name in the table, and controllers do
    // occasionally read the raw code — keep an unnamed form either way.
    forms.add(`${spellOut(code)} ${spellOut(digits)}${spelledSuffix}`.toLowerCase());
    return [...forms];
  }

  const registration = registrationForms(raw, aircraftType);
  if (registration) return [...new Set([...registration.full, ...registration.short])];

  // Anything else — foreign registrations, tactical callsigns — spelled out.
  forms.add(spellOut(raw).toLowerCase());
  return [...forms];
}

/**
 * How a runway is said. "28R" is "two eight right".
 */
export function runwaySpokenForms(designator: string): string[] {
  const raw = designator.trim().toUpperCase();
  const parsed = raw.match(/^(\d{1,2})([LRC]?)$/);
  if (!parsed) return [spellOut(raw).toLowerCase()];

  const [, digits, side] = parsed;
  const sideWord = side === "L" ? " left" : side === "R" ? " right" : side === "C" ? " center" : "";

  const forms = new Set<string>();
  forms.add(`${spellOut(digits)}${sideWord}`.toLowerCase());
  // Runways can omit the leading zero, unlike aircraft identifiers.
  const grouped = groupNumber(String(Number(digits)));
  if (grouped && grouped !== spellOut(digits)) {
    forms.add(`${grouped}${sideWord}`.toLowerCase());
  }
  return [...forms];
}
