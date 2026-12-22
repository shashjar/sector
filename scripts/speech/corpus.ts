import { cases } from "./cases.ts";
import { synthesizer } from "./fixtures.ts";

export const actions = ["landing_clearance", "takeoff_clearance", "line_up_and_wait", "hold_short"] as const;
export type Action = typeof actions[number];
type Example = {
  id: string;
  airport: "KSQL" | "KSFO";
  text: string;
  callsign: string | null;
  runway: string | null;
  action: Action | null;
};

const original: Record<typeof cases[number]["id"], Action | null> = {
  full: "landing_clearance", hold: "hold_short", side: "landing_clearance",
  readback: "landing_clearance", "leading-zero": "line_up_and_wait",
  abbreviation: "takeoff_clearance", ambiguous: "hold_short", "no-identifier": null,
};

const examples: Example[] = [
  ...cases.map(row => ({ ...row, action: original[row.id] })),
  { id: "other-side", airport: "KSFO", callsign: "UAL1335", runway: "28L", action: "hold_short",
    text: "United thirteen thirty five, hold short of runway two eight left." },
  { id: "hold-right", airport: "KSFO", callsign: "DAL452", runway: "28R", action: "hold_short",
    text: "Delta four fifty two, hold short of runway two eight right." },
  { id: "traffic", airport: "KSFO", callsign: "AAL816", runway: "28R", action: null,
    text: "American eight sixteen, traffic on short final runway two eight right." },
  { id: "standby", airport: "KSQL", callsign: "N734SP", runway: null, action: null,
    text: "November seven three four Sierra Papa, stand by." },
  { id: "outside", airport: "KSFO", callsign: null, runway: "28L", action: "landing_clearance",
    text: "United thirteen thirty six, runway two eight left, cleared to land." },
  { id: "noise", airport: "KSQL", callsign: null, runway: null, action: null, text: "" },
];

export const labels = examples.flatMap(row => (row.text ? ["clean", "noisy"] : ["noisy"])
  .map(condition => ({ ...row, condition, id: row.id + "-" + condition })));

export async function corpus(legacy = false) {
  const synthesize = await synthesizer();
  const clips = [];
  for (const row of legacy ? cases : examples) {
    const clean = await synthesize(row.id, row.text);
    if (legacy) {
      if (!(row.id in original)) throw new Error("Unknown reference clip");
      clips.push({ id: row.id, airport: row.airport, wav: clean.wav, sha256: clean.sha256, seconds: (clean.wav.size - 44) / 32000 });
      continue;
    }
    for (const condition of row.text ? ["clean", "noisy"] : ["noisy"]) {
      const { wav, sha256 } = condition === "clean" ? clean : await clean.noisy();
      clips.push({ id: row.id + "-" + condition, airport: row.airport, wav, sha256, seconds: (wav.size - 44) / 32000 });
    }
  }
  return clips;
}
