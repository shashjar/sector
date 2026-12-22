import { hit, type Dimensions, type Marker, type Point } from "./panel";
import type { Photo } from "./panelPhoto";

export const limit = 8;
export const clues = {
  marked: "Mark an existing detail",
  stain: "Add a dark spot",
  line: "Add a crack-like line",
  none: "No planted clue",
} as const;
export type Clue = keyof typeof clues;
export type Picture =
  | { kind: "photo"; photo: Photo }
  | { kind: "illustration"; scene: "gear" | "wing" | "cowling" };

export const prompts = {
  inspect: "What would you inspect?",
  reason: "Why does it matter?",
  source: "Where would you verify an unfamiliar finding?",
};
export type Responses = Record<keyof typeof prompts, string>;
export const keys = Object.keys(prompts) as (keyof Responses)[];
export type Station = {
  picture: Picture;
  name: string;
  clue: Clue;
  point: Point | null;
  guide: Responses;
};
export type Pick = Point | "none" | "unsure";

export function blankResponses(): Responses {
  return { inspect: "", reason: "", source: "" };
}

export function newStation(photo: Photo): Station {
  return {
    picture: { kind: "photo", photo }, name: "", clue: "marked", point: null,
    guide: blankResponses(),
  };
}

export function gaps(station: Station) {
  const missing = [];
  if (!station.name.trim()) missing.push("station name");
  if (station.clue !== "none" && !station.point) missing.push("location on the photo");
  if (!station.guide.inspect.trim()) missing.push("observation");
  if (!station.guide.reason.trim()) missing.push("reason");
  if (!station.guide.source.trim()) missing.push("reference");
  return missing;
}

export function moveStation(stations: Station[], from: number, to: number) {
  if (!stations[from] || !stations[to] || from === to) return stations;
  const copy = stations.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}

export function dimensions(picture: Picture): Dimensions {
  return picture.kind === "photo" ? picture.photo : { width: 900, height: 560 };
}

export function target(station: Station): Marker | null {
  return station.clue !== "none" && station.point ? { ...station.point, size: "large", label: station.name } : null;
}

// Compare location only. A match gives no information about actual condition
// and does not grade the learner's explanation.
export function compare(station: Station, pick: Pick) {
  if (pick === "unsure") return "unsure";
  if (station.clue === "none") return pick === "none" ? "unmarked" : "extra";
  const marker = target(station);
  if (!marker) return "unsure";
  return typeof pick === "object" && hit(pick, marker, dimensions(station.picture)) ? "matched" : "missed";
}

export const comparison = {
  matched: "Your mark is in the exercise area",
  missed: "Compare the highlighted area",
  unmarked: "No clue was planted",
  extra: "No clue was planted here",
  unsure: "Review this station together",
};

export const examples: Station[] = [
  {
    name: "Landing gear", picture: { kind: "illustration", scene: "gear" },
    clue: "stain", point: { x: 284 / 900, y: 455 / 560 },
    guide: {
      inspect: "A dark patch sits near the wheel. Compare the ground, strut and brake area for signs of fluid.",
      reason: "The patch could prompt a leak investigation. Its appearance alone cannot identify the fluid or its source.",
      source: "Review the landing gear section of the FAA Airplane Flying Handbook, chapter 2. Ask your instructor and maintenance to resolve unfamiliar signs using the airplane’s documents.",
    },
  },
  {
    name: "Upper wing", picture: { kind: "illustration", scene: "wing" },
    clue: "none", point: null,
    guide: {
      inspect: "Consider the fuel cap, its fit and the surrounding skin. No discrepancy was drawn here.",
      reason: "The illustration cannot establish that the cap is secure. Explain how you would confirm its condition on the actual airplane.",
      source: "Compare the fuel inspection discussion in the FAA Airplane Flying Handbook, chapter 2, with the current flight manual and checklist for that aircraft.",
    },
  },
  {
    name: "Engine cowling", picture: { kind: "illustration", scene: "cowling" },
    clue: "line", point: { x: 626 / 900, y: 213 / 560 },
    guide: {
      inspect: "There’s a jagged line beside a cowling fastener. Look for signs of damage and consider the attachment points.",
      reason: "A line can raise a question about cracking or the security of the panel. A drawing can’t establish a diagnosis.",
      source: "Review the cowling discussion in the FAA Airplane Flying Handbook, chapter 2. Use the aircraft-specific documents and ask qualified maintenance about possible damage.",
    },
  },
];
