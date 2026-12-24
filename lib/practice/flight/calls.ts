import { spellOut } from "../../phonetics";
import { mhz, parseChannel } from "../avionics";

export const MAX_CALL_LENGTH = 1000;

type Source = "pilot" | "controller";
type Intent = "request" | "instruction" | "readback" | "report" | "correction" | "clarification" | "unable" | "standby" | "unknown";
type Kind = "aircraft" | "station" | "position" | "request" | "atis" | "runway" | "taxiway" |
  "cross" | "holdShort" | "heading" | "altitude" | "frequency" | "squawk";
type Span = { start: number; end: number }; // Half-open offsets into the original JS string.

type Detail = {
  kind: Kind;
  value: string;
  at?: string;
  action?: "left" | "right" | "climb" | "descend" | "maintain" | "contact" | "monitor";
  target?: string;
  unit?: "deg" | "ft" | "MHz";
};
export type CallField = Detail & Span & { superseded?: true };
export type CallIssue = Span & {
  kind: Kind | "wording";
  reason: "unrecognized" | "conflict" | "incomplete" | "negated" | "limit";
};

export type ParsedCall = {
  text: string;
  source: Source;
  speaker: string | null;
  addressee: string | null;
  aircraft: string | null;
  station: string | null;
  position: string | null;
  intent: Intent;
  fields: CallField[];
  issues: CallIssue[];
};

// A repeated address cannot earn credit, but two explicit Tower calls
// still exclude Ground. Missing, clipped or mixed addresses prove nothing.
export function otherGroundAddress(call: ParsedCall, station: string, aircraft: string): "station" | "aircraft" | null {
  function excludes(kind: "station" | "aircraft", ...ours: string[]) {
    if (call.issues.some(issue => issue.kind === kind && issue.reason !== "conflict")) return false;
    const fields = call.fields.filter(f => f.kind === kind && !f.superseded);
    return fields.length > 0 && fields.every(f => !ours.includes(f.value));
  }
  if (excludes("station", station, "Ground")) return "station";
  return excludes("aircraft", aircraft) ? "aircraft" : null;
}

// Fold only the spelling alphabet and spoken digits. Punctuation, including
// questions and decimal points, stays meaningful until a rule consumes it.
const alphabet = new Map<string, string>([["ALPHA", "A"], ["JULIET", "J"], ["XRAY", "X"]]);
for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
  alphabet.set(spellOut(char).toUpperCase(), char);
  alphabet.set(spellOut(char, true).toUpperCase(), char);
}

function tokenize(text: string) {
  const tokens = text.matchAll(/\bX-RAY\b|\d{1,2},\d{3}\b|\d+\.\d+|[a-z0-9]+(?:['’][a-z]+)?|\S/giu);
  return Array.from(tokens, match => {
    const word = match[0].toUpperCase().replace("’", "'");
    const spoken = alphabet.get(word);
    return { word: spoken ?? word, spelledLetter: !!spoken && /^[A-Z]$/.test(spoken), start: match.index, end: match.index + match[0].length };
  });
}

const compact = (s: string) => s.replaceAll(" ", "");
const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
const station = "(?:(?:ALDER BEND|BIRCH|LAKE) )?(?:GROUND|TOWER|DEPARTURE|APPROACH|CENTER)";
const runway = /(?:(?:RUNWAY|RWY) )?(\d ?\d|\d)(?: ?(LEFT|RIGHT|CENTER|[LRC]))?(?! HEADING)/;
const location = /(?: (?:ON|AT) (?:TAXIWAY )?([A-Z]))?/;

function runwayField(kind: "runway" | "cross" | "holdShort", number: string, side?: string, at?: string): Phrase {
  const digits = compact(number);
  if (+digits < 1 || +digits > 36) return { issue: kind };
  return { kind, value: digits + (side?.[0] ?? ""), ...(at && { at }) };
}

type Cue = "amendment" | "clarification" | "unable" | "standby" | "correction";
type Phrase = Detail | { cue: Cue } | { issue: CallIssue["kind"]; reason?: CallIssue["reason"] } | null;
type Rule = { pattern: RegExp; read: (...groups: string[]) => Phrase };

// Match at the cursor, on whole tokens. Every unmatched word is evidence of
// uncertainty, even when the recognizable subsequence is a perfect readback.
function rule(phrase: RegExp | string, read: Rule["read"]): Rule {
  const body = typeof phrase === "string" ? phrase : phrase.source;
  return { pattern: new RegExp("^(?:" + body + ")(?= |$)"), read };
}

const rules: Rule[] = [
  rule(/[,.;!]/, () => null),
  rule(/AMENDED TAXI INSTRUCTIONS/, () => ({ cue: "amendment" })),
  rule(/CORRECTION/, () => ({ cue: "correction" })),
  rule(/(?:CAN|SHOULD|MAY) (?:I|WE)|IS THAT|SAY AGAIN|SAY POSITION|READ BACK HOLD SHORT INSTRUCTION|REPEAT|CONFIRM|VERIFY|CLARIFY|\?/, () => ({ cue: "clarification" })),
  rule(/UNABLE|CANNOT|CAN'T/, () => ({ cue: "unable" })),
  rule(/STAND ?BY/, () => ({ cue: "standby" })),
  rule(/NO|NOT|NEGATIVE|DON'T|CANCEL|DISREGARD/, () => ({ issue: "wording", reason: "negated" })),

  // The lesson uses three digits and two letters. A clipped suffix or a
  // partial correction cannot identify the speaker, even if it sounds unique.
  rule(/(?:THIS IS )?(?:(?:CESSNA|SKY ?HAWK) )?(?:N ?)?([1-9] ?\d ?\d(?:[A-Z]{2}| [A-Z] [A-Z]| (?!AT|ON|IS|BY|TO)[A-Z]{2}))/,
    tail => ({ kind: "aircraft", value: "N" + compact(tail) })),
  rule(/(?:CESSNA|SKY ?HAWK|N\d+[A-Z]*|\d{1,2}[A-Z]{2}|KT|SP)/, () => ({ issue: "aircraft" })),
  rule("(" + station + ")", name => ({ kind: "station", value: title(name) })),
  rule(/(?:(?:FROM|AT|ON) )?(?:THE )?(WEST|EAST|NORTH|SOUTH) RAMP/,
    direction => ({ kind: "position", value: title(direction) + " ramp" })),
  rule(/(?:AT|FROM|ON|RAMP)/, () => ({ issue: "position" })),
  rule(/(?:(?:REQUEST(?:ING)?|READY (?:FOR|TO)) TAXI(?: PLEASE)?|TAXI (?:PLEASE|REQUEST))(?: FOR (?:A )?(?:(?:WEST|EAST|NORTH|SOUTH) )?DEPARTURE)?/,
    () => ({ kind: "request", value: "taxi" })),
  rule(/(?:(?:WITH )?(?:ATIS|INFORMATION|INFO)|WITH) ([A-Z])(?: RECEIVED)?/,
    code => ({ kind: "atis", value: code })),
  rule(/ATIS|INFO|INFORMATION/, () => ({ issue: "atis" })),

  rule(/HOLD(?:ING)?(?: | - )SHORT (?:OF )?/.source + runway.source + location.source,
    (number, side, at) => runwayField("holdShort", number, side, at)),
  rule(/CROSS(?:ING)? /.source + runway.source + location.source,
    (number, side, at) => runwayField("cross", number, side, at)),
  rule(/(?:TAXI(?:ING)? TO )?/.source + runway.source,
    (number, side) => runwayField("runway", number, side)),
  rule(/(?:(?:TAXI(?:ING)? )?VIA |TAXI(?:ING)? )?(?:TAXIWAY )?([A-Z])/,
    letter => ({ kind: "taxiway", value: letter })),

  rule(/TAXI/, () => ({ kind: "request", value: "taxi" })),
  rule(/(?:TURN )?(?:(LEFT|RIGHT) )?(?:HEADING|HDG) (\d ?\d ?\d)(?: DEGREES)?/, (turn, number) => {
    const value = compact(number);
    if (+value > 360) return { issue: "heading" };
    return { kind: "heading", value, unit: "deg", action: turn === "LEFT" ? "left" : turn === "RIGHT" ? "right" : undefined };
  }),
  rule(/(CLIMB|DESCEND|MAINTAIN)(?: AND MAINTAIN| TO)? (\d{1,2} THOUSAND|\d{1,2},\d{3}|\d{3,5})(?: (FEET|FT))?(?! (?:FEET|FT|PER|\/))/,
    (verb, height, unit) => verb === "MAINTAIN" && height.length === 3 && !unit ? { issue: "altitude" } : ({
      kind: "altitude", value: height.replace(" THOUSAND", "000").replace(",", ""), unit: "ft",
      action: verb === "CLIMB" ? "climb" : verb === "DESCEND" ? "descend" : "maintain",
    })),
  rule("(CONTACT|MONITOR) (" + station + ") " + /(\d{3}\.\d{1,3}|\d ?\d ?\d POINT \d(?: ?\d){0,2})(?: MHZ)?/.source,
    (verb, name, value) => {
      const channel = parseChannel(compact(value).replace("POINT", "."));
      return channel === null ? { issue: "frequency" } : {
        kind: "frequency", value: mhz(channel), unit: "MHz", target: title(name), action: verb === "CONTACT" ? "contact" : "monitor",
      };
    }),
  rule(/SQUAWK(?:ING)? ([0-7] ?[0-7] ?[0-7] ?[0-7])/, code => ({ kind: "squawk", value: compact(code) })),

  // Keep incomplete numerical and surface phrases distinct from omissions.
  rule(/HEADING|HDG/, () => ({ issue: "heading" })),
  rule(/CLIMB|DESCEND|MAINTAIN/, () => ({ issue: "altitude" })),
  rule(/CONTACT|MONITOR/, () => ({ issue: "frequency" })),
  rule(/SQUAWK(?:ING)?/, () => ({ issue: "squawk" })),
  rule(/VIA|TAXIWAY/, () => ({ issue: "taxiway" })),
  rule(/CROSS(?:ING)?/, () => ({ issue: "cross" })),
  rule(/HOLD(?:ING)?/, () => ({ issue: "holdShort" })),
];

function readPhrase(input: string): { phrase: Phrase; count: number } {
  for (const { pattern, read } of rules) {
    const match = pattern.exec(input);
    if (match) return { phrase: read(...match.slice(1)), count: match[0].split(" ").length };
  }
  return { phrase: { issue: "wording" }, count: 1 };
}

function family(kind: Kind) {
  if (kind === "runway" || kind === "taxiway" || kind === "cross" || kind === "holdShort") return "surface";
  if (kind === "heading" || kind === "altitude") return "vector";
  if (kind === "squawk" || kind === "frequency") return kind;
  return null;
}

// A missing side cannot distinguish two parallel runways. Preserve the
// reported digits in the fields, but compare the number independent of padding.
export function mayBeSameRunway(a: string, b: string) {
  const left = a.replace(/^\d+/, "");
  const right = b.replace(/^\d+/, "");
  return parseInt(a, 10) === parseInt(b, 10) && (!left || !right || left === right);
}

function checkFields(fields: CallField[], issues: CallIssue[]) {
  const seen = new Map<Kind, CallField>();
  const actions = new Set<string>();
  for (const field of fields) {
    if (field.superseded) continue;
    const { kind, start, end, value } = field;
    const group = family(kind);
    if (group) actions.add(group);
    const other = kind === "cross" ? seen.get("holdShort") : kind === "holdShort" ? seen.get("cross") : null;
    if ((kind !== "taxiway" && seen.has(kind)) || (other && mayBeSameRunway(other.value, value))) {
      issues.push({ kind, start, end, reason: "conflict" });
    }
    seen.set(kind, field);
  }
  if (actions.size > 1 || (actions.size && (seen.has("request") || seen.has("position")))) {
    issues.push({ kind: "wording", reason: "conflict", start: fields[0].start, end: fields[fields.length - 1].end });
  }
  return seen;
}

/**
 * Interpret a complete fictional turn, never a fragment of live audio. The
 * caller supplies who keyed the radio. The parser has no access to the answer.
 * A consumer must check issues, intent, identity, routing and current revision
 * before comparing any fields. Words alone never issue permission.
 */
export function parseCall(text: string, source: Source = "pilot"): ParsedCall {
  const fields: CallField[] = [];
  const issues: CallIssue[] = [];
  const cues = new Set<Cue>();
  const tokens = text.length <= MAX_CALL_LENGTH ? tokenize(text) : [];
  let input = tokens.map(t => t.word).join(" ");
  let correction: Span | null = null;

  if (!tokens.length) {
    issues.push({ kind: "wording", reason: text.length > MAX_CALL_LENGTH ? "limit" : "incomplete", start: 0, end: text.length });
  }
  for (let i = 0; i < tokens.length;) {
    // Allow natural joins between route elements. Trailing "and" or a
    // connector before a different kind of phrase remains unresolved.
    const join = /^(AND THEN|AND|THEN) /.exec(input);
    if (join && fields.length && family(fields[fields.length - 1].kind) === "surface") {
      const next = readPhrase(input.slice(join[0].length)).phrase;
      if (next && "kind" in next && family(next.kind) === "surface") {
        input = input.slice(join[0].length);
        i += join[1].split(" ").length;
        continue;
      }
    }
    const { phrase, count } = readPhrase(input);
    const bareNumber = /^\d/.test(input);
    const designator = bareNumber || /^(RUNWAY|RWY) /.test(input);
    const span = { start: tokens[i].start, end: tokens[i + count - 1].end };
    const matched = tokens.slice(i, i + count);
    for (let token = 0; token < count; token++) input = input.slice(tokens[i++].word.length + 1);
    if (!phrase) continue;
    if ("issue" in phrase) {
      issues.push({ ...span, kind: phrase.issue, reason: phrase.reason ?? "unrecognized" });
    } else if ("cue" in phrase) {
      if (phrase.cue === "amendment" && source !== "controller") {
        issues.push({ ...span, kind: "wording", reason: "unrecognized" });
      }
      if (phrase.cue === "correction") {
        if (cues.has("correction")) issues.push({ ...span, kind: "wording", reason: "conflict" });
        correction = span;
      }
      cues.add(phrase.cue);
    } else {
      const field: CallField = { ...phrase, ...span };
      // A typed “R” can name a side. “Romeo” following a number cannot.
      const namesRunway = field.kind === "runway" || field.kind === "cross" || field.kind === "holdShort";
      if (namesRunway && matched.some((t, n) => t.spelledLetter && n > 0 && /\d$/.test(matched[n - 1].word))) {
        issues.push({ ...span, kind: field.kind, reason: "unrecognized" });
        continue;
      }
      const previous = fields.at(-1);
      if (field.kind === "runway" && bareNumber && !correction && previous && family(previous.kind)) {
        // "Hold short 28L 28R" is ambiguous. Never treat the extra number as
        // a destination runway just because the hold already has a value.
        issues.push({ ...span, kind: "runway", reason: "conflict" });
      }
      if (correction) {
        if (previous && (family(previous.kind) || previous.kind === "position")) {
          // "Hold short 28L, correction 28R" supplies only a new designator.
          if (designator && field.kind === "runway" && (previous.kind === "holdShort" || previous.kind === "cross")) {
            field.kind = previous.kind;
          }
          if (field.kind === previous.kind) previous.superseded = true;
          else issues.push({ ...correction, kind: previous.kind, reason: "conflict" });
        }
        correction = null;
      }
      fields.push(field);
    }
  }
  if (correction) issues.push({ ...correction, kind: "wording", reason: "incomplete" });

  const seen = checkFields(fields, issues);
  // A request with no position invites "say position". An unresolved location
  // needs clarification and must never default to the ramp in the scenario.
  const uncertainty = issues.find(i => i.kind === "wording");
  const positionOrRequest = seen.get("position") ?? seen.get("request");
  if (positionOrRequest && (uncertainty || cues.has("clarification"))) {
    const { start, end } = uncertainty ?? positionOrRequest;
    issues.push({ start, end, kind: "position", reason: "unrecognized" });
  }

  const hasAction = fields.some(f => family(f.kind));
  const intent: Intent = cues.has("unable") ? "unable"
    : cues.has("standby") ? "standby"
    : cues.has("clarification") ? "clarification"
    : seen.has("request") ? "request"
    : issues.length ? "unknown"
    : hasAction && cues.has("correction") ? "correction"
    : hasAction ? source === "pilot" ? "readback" : "instruction"
    : seen.has("position") || seen.has("atis") ? "report" : "unknown";

  function value(kind: Kind) {
    return issues.some(i => i.kind === kind) ? null : seen.get(kind)?.value ?? null;
  }
  const aircraft = value("aircraft");
  const station = value("station");
  const position = value("position");
  return {
    text, source, aircraft, station, position, fields, issues, intent,
    speaker: source === "pilot" ? aircraft : station,
    addressee: source === "pilot" ? station : aircraft,
  };
}
