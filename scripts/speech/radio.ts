import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

// TartanAviation, CMU AirLab (CC BY 4.0). See README for the utterance
// selection and attribution. These are listening notes, not official labels.
// "skip" means the audio was too clipped or unclear for a fair judgment.
const radio = [
  [0, "N125XP"], [1, "skip"], [2, "N125XP"], [3, "N125XP"],
  [4, "N626TM"], [5, "N626TM"], [6, "skip"], [7, "N626TM"],
  [8, null, "skip"], [9, "N626TM", "28"], [10, null],
  [7000, "skip"], [7001, "skip"], [7002, "N626TM"], [7003, "skip"],
  [7004, null], [7005, null], [7006, null], [7007, null], [7008, null], [7009, "skip"],
  [7010, null, "28"], [7011, null, "28", "takeoff_clearance"],
] as const;

export const radioLabels = radio.map(([index, callsign, runway, action]) => ({
  id: "kagc-" + index, condition: "radio", callsign, runway: runway ?? null, action: action ?? null,
}));

export async function radioCorpus() {
  const clips = [];
  for (const source of ["cmu", "more"]) {
    const { rows } = JSON.parse(await readFile(".cache/speech/" + source + ".json", "utf8"));
    for (const { row_idx: index, row } of rows) {
      if (!radioLabels.some(label => label.id === "kagc-" + index) || row.airport !== "kagc") throw new Error("Unexpected radio sample");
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
  }
  if (new Set(clips.map(c => c.id)).size !== radioLabels.length) throw new Error("Missing radio sample");
  return clips;
}
