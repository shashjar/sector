// A report marks one side of the fictional field. Never interpolate a position
// or move another aircraft just because a later call names the same area.
export const directions = [
  "North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest",
] as const;

export type Direction = typeof directions[number];
export type Choice = Direction | "Unsure";
export type Attempt = Partial<Record<string, Choice>>;
type Call = { aircraft: string; area: Direction; landmark: string };
type Round = { title: string; calls: readonly Call[] };

export const rounds: readonly Round[] = [
  {
    title: "Two aircraft",
    calls: [
      { aircraft: "Kite", area: "West", landmark: "over the lake" },
      { aircraft: "Heron", area: "Southeast", landmark: "by the rail bridge" },
    ],
  },
  {
    title: "A new report",
    calls: [
      { aircraft: "Swift", area: "North", landmark: "over the mill" },
      { aircraft: "Kite", area: "East", landmark: "by the quarry" },
      { aircraft: "Swift", area: "Northeast", landmark: "over the ridge" },
    ],
  },
  {
    title: "Three aircraft",
    calls: [
      { aircraft: "Heron", area: "Southwest", landmark: "near the dam" },
      { aircraft: "Swift", area: "East", landmark: "by the quarry" },
      { aircraft: "Kite", area: "Northwest", landmark: "over the orchard" },
      { aircraft: "Heron", area: "South", landmark: "by the station" },
      { aircraft: "Kite", area: "West", landmark: "over the lake" },
    ],
  },
];

export function callText({ aircraft, area, landmark }: Call) {
  return `${aircraft}, ${area.toLowerCase()} of the field, ${landmark}.`;
}

export function lastReports(calls: readonly Call[]) {
  const latest = new Map<string, { aircraft: string; area: Direction; number: number }>();
  calls.forEach(({ aircraft, area }, index) => {
    latest.set(aircraft, { aircraft, area, number: index + 1 });
  });
  return [...latest.values()];
}

export function compareReports(calls: readonly Call[], attempt: Attempt) {
  const reports = lastReports(calls);
  if (!reports.length || reports.some(({ aircraft }) => !attempt[aircraft])) return null;
  return reports.map(report => {
    const choice = attempt[report.aircraft]!;
    const earlier = calls.findIndex(call => call.aircraft === report.aircraft && call.area === choice);
    return {
      ...report, choice,
      earlierCall: choice !== report.area && earlier >= 0 ? earlier + 1 : null,
    };
  });
}
