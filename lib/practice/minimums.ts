// Comparisons only. Sector does not supply personal, instructor, aircraft or
// regulatory limits. An empty field has no numeric interpretation.
export const measures = {
  ceiling: { label: "Ceiling", unit: "ft AGL", direction: "minimum" },
  visibility: { label: "Visibility", unit: "SM", direction: "minimum" },
  wind: { label: "Peak wind", unit: "kt", direction: "maximum" },
  crosswind: { label: "Peak crosswind", unit: "kt", direction: "maximum" },
} as const;

export type Measure = keyof typeof measures;
export const measureKeys = Object.keys(measures) as Measure[];
export type Inputs = Record<Measure, string>;
export const blankInputs: Inputs = { ceiling: "", visibility: "", wind: "", crosswind: "" };

// All figures below are invented reports for the same fictional day VFR
// exercise. Wind values include gusts and refer to one interval and runway.
export const reports = {
  initial: {
    title: "First report",
    story: "Your instructor suggests a local practice flight. The next student needs the airplane back on time.",
    values: { ceiling: "4200", visibility: "8", wind: "12", crosswind: "6" },
    ask: "How might the return deadline affect your decisions?",
  },
  lower: {
    title: "Lower clouds",
    story: "A cloud layer moves in and visibility drops. The original lesson includes maneuvers in a nearby practice area.",
    values: { ceiling: "2100", visibility: "4", wind: "14", crosswind: "7" },
    ask: "What would you need to know about the route, practice area and return before reconsidering?",
  },
  wind: {
    title: "Wind shift",
    story: "The wind turns across the planned runway. Your instructor asks about recent crosswind experience in this airplane.",
    values: { ceiling: "4200", visibility: "8", wind: "24", crosswind: "16" },
    ask: "Which wind details, aircraft information and recent experience would affect this lesson?",
  },
  missing: {
    title: "Partial report",
    story: "The latest report has gaps. The earlier wind information may no longer describe the planned runway.",
    values: { ceiling: "", visibility: "5", wind: "", crosswind: "" },
    ask: "Which missing conditions could change the plan, and how would you verify them?",
  },
  custom: {
    title: "Your scenario",
    story: "Build a fictional case to discuss with your instructor. Use the same runway and time period for both wind values.",
    values: blankInputs,
    ask: "What assumptions are you making about the airplane, runway, flight area and timing?",
  },
} as const;
export type ReportId = keyof typeof reports;
export const reportKeys = Object.keys(reports) as ReportId[];

type Reading =
  | { kind: "known"; milli: number }
  | { kind: "unknown" | "invalid" | "conflict" };

// Integer thousandths avoid rounding a small positive or negative difference
// to "at limit". The supported SM fractions have exact representations.
export function readValue(measure: Measure, raw: string): Reading {
  const value = raw.trim();
  if (!value) return { kind: "unknown" };
  if (measure === "visibility") {
    const parts = value.match(/^(?:(\d{1,6}) +)?([1-7])\/([248])$/);
    if (parts && +parts[2] < +parts[3]) {
      return { kind: "known", milli: Number(parts[1] ?? 0) * 1000 + Number(parts[2]) * 1000 / Number(parts[3]) };
    }
  }
  const pattern = measure === "ceiling" ? /^\d{1,6}$/ : /^(?:\d{1,6}(?:\.\d{1,3})?|\.\d{1,3})$/;
  if (!pattern.test(value)) return { kind: "invalid" };
  return { kind: "known", milli: Math.round(Number(value) * 1000) };
}

type Comparison = {
  kind: "outside" | "at" | "margin" | "unresolved";
  detail: string;
};

function compare(measure: Measure, observed: Reading, limit: Reading): Comparison {
  if (limit.kind === "invalid") return { kind: "unresolved", detail: "Invalid limit" };
  if (observed.kind === "conflict") return { kind: "unresolved", detail: "Check winds" };
  if (observed.kind === "invalid") return { kind: "unresolved", detail: "Invalid report" };
  if (limit.kind !== "known") return { kind: "unresolved", detail: "Limit unknown" };
  if (observed.kind !== "known") return { kind: "unresolved", detail: "Report unknown" };
  const { direction, unit } = measures[measure];
  const delta = observed.milli - limit.milli;
  if (delta === 0) return { kind: "at", detail: "At limit" };
  const outside = direction === "minimum" ? delta < 0 : delta > 0;
  const amount = Math.abs(delta) / 1000;
  return {
    kind: outside ? "outside" : "margin",
    detail: amount + " " + (unit === "ft AGL" ? "ft" : unit) + (delta < 0 ? " below" : " above"),
  };
}

export function compareLimits(scenario: Inputs, personal: Inputs, instructor: Inputs) {
  const wind = readValue("wind", scenario.wind);
  const crosswind = readValue("crosswind", scenario.crosswind);
  const conflict = wind.kind === "known" && crosswind.kind === "known" && crosswind.milli > wind.milli;
  const rows = measureKeys.map((key) => {
    const observed: Reading = conflict && (key === "wind" || key === "crosswind")
      ? { kind: "conflict" } : readValue(key, scenario[key]);
    const mine = readValue(key, personal[key]);
    const theirs = readValue(key, instructor[key]);
    return {
      key,
      observed,
      personal: { limit: mine, result: compare(key, observed, mine) },
      instructor: { limit: theirs, result: compare(key, observed, theirs) },
    };
  });
  return { conflict, rows };
}

export type ComparisonRow = ReturnType<typeof compareLimits>["rows"][number];

export function formatReading(measure: Measure, reading: Reading) {
  if (reading.kind === "known") return reading.milli / 1000 + " " + measures[measure].unit;
  if (reading.kind === "invalid") return "Invalid";
  if (reading.kind === "conflict") return "Check winds";
  return "Unknown";
}
