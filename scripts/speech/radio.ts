import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// TartanAviation, CMU AirLab (CC BY 4.0). See README for the utterance
// selection and attribution. These are listening notes, not official labels.
// "skip" means the audio was too clipped or unclear for a fair judgment.
type Note = readonly [number, string | null, (string | null)?, (string | null)?];
const radio: Note[] = [
  [0, "N125XP"], [1, "skip"], [2, "N125XP"], [3, "N125XP"],
  [4, "N626TM"], [5, "N626TM"], [6, "skip"], [7, "N626TM"],
  [8, null, "skip"], [9, "N626TM", "28"], [10, null],
  [7000, "skip"], [7001, "skip"], [7002, "N626TM"], [7003, "skip"],
  [7004, null], [7005, null], [7006, null], [7007, null], [7008, null], [7009, "skip"],
  [7010, null, "28"], [7011, null, "28", "takeoff_clearance"],
];

// Two listening passes before scoring. Omit disputed fields, even if the
// other fields on the same transmission were intelligible.
const extended: Note[] = [
  [16003, "N544TH", "28", "skip"], [16006, "N1743L"], [16008, "N1743L"], [16015, "N544TH"],
  [16016, "N544TH"], [16022, null], [16023, null], [16025, "N1743L"], [45002, null, "skip"],
  [45005, null, "28"], [45006, null], [45008, null], [45009, null, "28", "takeoff_clearance"],
  [45018, null, "28"], [45020, null], [45023, null], [67521, "N412FB", "skip"],
  [67522, "N412FB", "28", "landing_clearance"], [67523, "N412FB", "28"], [67524, "N412FB"],
  [67527, "N412FB"], [67528, "N412FB"], [67537, "N241TM"], [67539, "N727SA"], [90001, "LBQ870"],
  [90007, "CNS434", "28", "landing_clearance"], [90011, "CNS434"], [90016, "N624AQ"],
  [90017, "skip"], [90019, "skip"], [124007, null], [124008, null], [124009, "N213PC"],
  [124010, "N213PC", "28", "landing_clearance"], [124022, "N213PC"], [124032, null],
  [124033, null], [180001, "skip"], [180004, "skip", "28", "skip"], [180005, null, "28", "skip"],
  [180012, "N430U", "28", "skip"], [180015, "N1743L"], [180021, "N430U"], [180022, "N430U"],
  [180026, "N430U", "28"], [310001, null, "10", "landing_clearance"], [310005, null],
  [310006, null, "10"], [310008, null], [310011, null], [310014, null], [310021, null],
  [310022, null],
];

export type RadioSet = "radio" | "extended";

export function radioLabels(condition: RadioSet) {
  return (condition === "radio" ? radio : extended).map(([index, callsign, runway, action]) => ({
    id: "kagc-" + index, condition, callsign, runway: runway ?? null, action: action ?? null,
  }));
}

export async function radioCorpus(condition: RadioSet) {
  const labels = radioLabels(condition);
  const clips = [];
  const { rows } = JSON.parse(await readFile(".cache/speech/" + condition + ".json", "utf8"));
  for (const { row_idx: index, row } of rows) {
    if (!labels.some(label => label.id === "kagc-" + index) || row.airport !== "kagc") throw new Error("Unexpected radio sample");
    const bytes = await readFile(".cache/speech/cmu-" + index + ".wav");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const candidates = {
      airport: "KAGC", facility: "KAGC Tower",
      callsigns: row.tails.map((callsign: string, i: number) => ({
        aircraftId: (i + 1).toString(16).padStart(6, "0"), callsign, type: null, altitudeFt: null, onGround: false, spoken: [],
      })),
      runways: ["10", "28", "13", "31"].map(designator => ({
        designator, headingTrue: Number(designator) * 10, spoken: [],
      })),
      frequencies: [],
    };
    clips.push({ id: "kagc-" + index, wav: new Blob([bytes]), candidates, sha256, seconds: (bytes.length - 44) / 32000 });
  }
  if (clips.length !== labels.length || new Set(clips.map(c => c.id)).size !== labels.length) throw new Error("Missing or duplicate radio sample");
  return clips;
}
