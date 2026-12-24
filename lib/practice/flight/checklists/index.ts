// In-memory observations only. The pilot owns recall judgments. A judgment
// cannot operate a switch, verify a position, or authorize a start.
import {
  beginRecall, beginReview, compare, prepareSheet, recordDecision, undoDecision,
  type Decision, type Review, type Sheet,
} from "../../flows";
import { freeze } from "../fixtures/localLesson/freeze";

export type Observations = Readonly<{
  parkingBrake: boolean | null;
  avionics: boolean | null;
  rpm: number | null; // visible tachometer, never inferred from engine state
}>;
type Source = keyof Observations;
export type Item = Readonly<{ title: string } & (
  | { kind: "setting"; source: "parkingBrake" | "avionics"; target: boolean }
  | { kind: "indication"; source: "rpm"; target: number }
  | { kind: "report"; target: string }
)>;
export type Card = Readonly<Omit<Sheet, "items"> & { items: readonly Item[]; limitation?: string }>;

// An original orientation exercise based on the cold fixture in
// docs/product/flight/trainer.md. The disputed pre-start step and everything
// dependent on it are withheld. No aircraft-specific procedure or sign-off.
export const beforeStart: Card = {
  title: "Before start", aircraft: "Trainer A", revision: "1",
  source: "Cold cockpit study", section: "West ramp",
  limitation: "Engine start withheld pending review.",
  items: [
    { title: "Parking brake", kind: "setting", source: "parkingBrake", target: true },
    { title: "Avionics switch", kind: "setting", source: "avionics", target: false },
    { title: "Tachometer", kind: "indication", source: "rpm", target: 0 },
    { title: "Outside scan", kind: "report", target: "I looked outside" },
  ],
};

type Mark = "verified" | "reported" | "stale" | "lost" | null;
export function recheckNotice(mark: Mark) {
  if (mark === "stale") return "Changed since your check.";
  if (mark === "lost") return "Observation was interrupted.";
  return null;
}
export type Attempt = Readonly<{
  card: Card;
  sheet: Sheet;
  stage: "recall" | "compare" | "check";
  draft: string;
  selection: readonly [number, number];
  review: Review;
  interrupted: boolean;
  cursor: number;
  observed: Observations;
  revision: number;
  marks: readonly Mark[];
}>;
export type Command =
  | { kind: "edit"; text: string; start: number; end: number }
  | { kind: "judge"; decision: Decision["kind"] }
  | { kind: "go"; index: number }
  | { kind: "check"; index: number; revision: number }
  | { kind: "pause" | "resume" | "restart" | "reveal" | "back" | "begin" | "repeat" };

export const draftLimit = 1200;

function readings(s: Observations): Observations {
  return {
    parkingBrake: typeof s?.parkingBrake === "boolean" ? s.parkingBrake : null,
    avionics: typeof s?.avionics === "boolean" ? s.avionics : null,
    rpm: s?.rpm !== null && Number.isFinite(s?.rpm) && s.rpm >= 0 ? s.rpm : null,
  };
}

export function beginChecklist(authored: Card, snapshot: Observations): Attempt {
  const card = freeze(structuredClone(authored));
  const sheet = prepareSheet({ ...card, items: card.items.map(i => i.title) });
  // Personal sheets trim empty lines. Dropping an authored row would shift
  // every subsequent comparison away from its observed source.
  if (!sheet || sheet.items.length !== card.items.length || card.items.some(i => {
    switch (i.kind) {
      case "report": return !i.target.trim();
      case "indication": return i.source !== "rpm" || !Number.isFinite(i.target) || i.target < 0;
      case "setting": return !["parkingBrake", "avionics"].includes(i.source) || typeof i.target !== "boolean";
      default: return true;
    }
  })) throw new Error("Invalid fictional checklist");
  return {
    sheet, card, stage: "recall", draft: "", selection: [0, 0], review: beginReview(beginRecall()),
    interrupted: false, cursor: 0, observed: readings(snapshot), revision: 0, marks: card.items.map(() => null),
  };
}

/** Feed every committed observation even while the sheet is folded. Supply
 * changed sources too when an away-and-back pair shared one snapshot. */
export function observeChecklist(s: Attempt, snapshot: Observations, changed: readonly Source[] = []): Attempt {
  const observed = readings(snapshot);
  const moved = (source: Source) => observed[source] !== s.observed[source] || changed.includes(source);
  if (!(Object.keys(observed) as Source[]).some(moved)) return s;
  const marks = s.marks.map((mark, i) => {
    const item = s.card.items[i];
    if (mark !== "verified" || item.kind === "report" || !moved(item.source)) return mark;
    return observed[item.source] === null ? "lost" : "stale";
  });
  return { ...s, observed, revision: s.revision + 1, marks };
}

export function display(item: Item, value: boolean | number | string | null = item.target) {
  if (value === null) return "Unavailable";
  if (item.kind === "report") return item.target;
  if (item.kind === "indication") return value + " rpm";
  if (item.source === "parkingBrake") return value ? "Set" : "Released";
  return value ? "On" : "Off";
}

export function status(s: Attempt, i: number) {
  const item = s.card.items[i], mark = s.marks[i];
  if (item.kind === "report") return mark === "reported" ? "Self-reported" : "Open";
  const value = s.observed[item.source];
  if (value === null) return "Unavailable";
  if (value !== item.target) return "Mismatch";
  if (recheckNotice(mark)) return "Recheck";
  return mark === "verified" ? "Verified" : "Open";
}

function markCurrent(s: Attempt, mark: Mark): Attempt {
  return { ...s, revision: s.revision + 1, marks: s.marks.map((old, index) => index === s.cursor ? mark : old) };
}

export function changeChecklist(s: Attempt, action: Command): Attempt {
  if (action.kind === "restart") return { ...beginChecklist(s.card, s.observed), revision: s.revision + 1 };
  if (action.kind === "pause") return s.interrupted ? s : { ...s, interrupted: true, revision: s.revision + 1 };
  if (action.kind === "resume") return s.interrupted ? { ...s, interrupted: false } : s;
  if (s.interrupted) return s;
  switch (s.stage) {
    case "recall": {
      if (action.kind === "edit") {
        const { text, start, end } = action;
        if (text.length > draftLimit || !Number.isInteger(start) || !Number.isInteger(end)
          || start < 0 || end < start || end > text.length) return s;
        return { ...s, draft: text, selection: [start, end] };
      }
      if (action.kind !== "reveal") return s;
      let review = beginReview({ ...beginRecall(), items: s.draft.split("\n") });
      // The empty-sheet action explicitly says "Nothing recalled".
      if (!review.items.length) {
        review = { ...review, decisions: s.card.items.map(() => ({ kind: "missed", note: "" })) };
      }
      return { ...s, stage: "compare", review };
    }
    case "compare": {
      if (action.kind === "back") return { ...s, review: undoDecision(s.review) };
      if (action.kind === "judge") {
        const review = recordDecision(s.sheet, s.review, action.decision);
        return { ...s, review };
      }
      if (action.kind === "begin" && compare(s.sheet, s.review).complete) return { ...s, stage: "check" };
      return s;
    }
    case "check": {
      if (action.kind === "go" && Number.isInteger(action.index) && s.card.items[action.index]) {
        return { ...s, revision: s.revision + 1, cursor: action.index };
      }
      if (action.kind === "back" && s.cursor > 0) return { ...s, revision: s.revision + 1, cursor: s.cursor - 1 };
      if (action.kind === "repeat") return markCurrent(s, null);
      if (action.kind !== "check" || action.index !== s.cursor || action.revision !== s.revision) return s;
      const current = status(s, s.cursor);
      if (current !== "Open" && current !== "Recheck") return s;
      return markCurrent(s, s.card.items[s.cursor].kind === "report" ? "reported" : "verified");
    }
  }
}
