/** Fixed fictional calls. These strings are synthesizer input only. The
 * transcription API gets WAV bytes, never the answer key or traffic. */
export const cases = [
  { id: "full", airport: "KSQL", callsign: "N5432L", runway: "30",
    text: "Cessna five four three two Lima, runway three zero, cleared to land." },
  { id: "hold", airport: "KSQL", callsign: "N734SP", runway: "12",
    text: "November seven three four Sierra Papa, hold short of runway one two." },
  { id: "side", airport: "KSFO", callsign: "UAL1334", runway: "28R",
    text: "United thirteen thirty four, runway two eight right, cleared to land." },
  { id: "readback", airport: "KSFO", callsign: "DAL452", runway: "28L",
    text: "Cleared to land, runway two eight left, Delta four fifty two." },
  { id: "leading-zero", airport: "KSFO", callsign: "AAL816", runway: "01R",
    text: "American eight sixteen, runway one right, line up and wait." },
  { id: "abbreviation", airport: "KSQL", callsign: "N5432L", runway: "30",
    text: "Three two Lima, runway three zero, cleared for takeoff." },
  { id: "ambiguous", airport: "KSQL", callsign: null, runway: "12",
    text: "Four Sierra Papa, hold short runway one two." },
  { id: "no-identifier", airport: "KSFO", callsign: null, runway: null,
    text: "All aircraft on frequency, stand by for an updated airport information broadcast." },
] as const;

const traffic = {
  KSQL: [["N5432L", "C172"], ["N734SP", "C172"], ["N124SP", "C172"]],
  KSFO: [["UAL1334", "B738"], ["UAL1335", "A320"], ["DAL452", "A321"], ["AAL816", "B738"]],
};
export function snapshot(airport: keyof typeof traffic) {
  return {
    airport, facility: airport + " Tower",
    callsigns: traffic[airport].map(([callsign, type], i) => ({
      aircraftId: "aaaaa" + i, callsign, type, onGround: false, altitudeFt: null, spoken: [],
    })),
    runways: (airport === "KSQL" ? ["12", "30"] : ["01L", "01R", "19L", "19R", "28L", "28R", "10L", "10R"])
      .map(designator => ({ designator, headingTrue: Number(designator.slice(0, 2)) * 10, spoken: [] })),
    frequencies: [],
  };
}
