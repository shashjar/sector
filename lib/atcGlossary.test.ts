import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { TranscriptTurn } from "@/components/scope/useTranscripts";
import { StudentNotes } from "@/components/shell/StudentNotes";
import { FAA_AIRPORTS, FAA_GLOSSARY, FAA_RADIO, studyNotes } from "./atcGlossary";

const hold: TranscriptTurn = {
  speaker: "controller", match: "matched", callsign: "N5432L", confidence: 0.95,
  original: "Three two Lima, hold short runway three zero.", callsignQuote: "Three two Lima",
  corrected: "N5432L, hold short runway 30.", runwayUnverified: false,
  instructions: [{
    type: "hold_short", runway: "30", headingDeg: null, altitudeFt: null,
    speedKt: null, squawk: null, frequencyMhz: null,
  }],
};
const names = (turn: TranscriptTurn) => studyNotes(turn).terms.map(({ name }) => name);
const markup = (turn: TranscriptTurn) => renderToStaticMarkup(createElement(StudentNotes, { turn }));

describe("study notes", () => {
  it("spells the full verified identifier, separate from the words used on frequency", () => {
    expect(studyNotes(hold).spelling).toBe("November fife four tree two Lima");
    expect(studyNotes({ ...hold, callsign: "UAL90" }).spelling).toBe("Uniform Alfa Lima niner zero");
    expect(studyNotes({ ...hold, callsign: "g-ajxy" }).spelling).toBe("Golf Alfa Juliett X-ray Yankee");
    expect(studyNotes({ ...hold, callsign: "?N123" }).spelling).toBeNull();
    expect(studyNotes({ ...hold, callsign: null }).spelling).toBeNull();
  });

  it.each(["low_confidence", "ambiguous", "rejected", "unmatched"] as const)(
    "never spells a %s identifier", (match) => {
      expect(studyNotes({ ...hold, match }).spelling).toBeNull();
    },
  );

  it("never promotes a suggestion, or treats corrections or callsign words as glossary terms", () => {
    const turn: TranscriptTurn = {
      ...hold, match: "unmatched", callsign: null, original: "Roger Two, stand by.", callsignQuote: "Roger Two",
      suggestion: { callsign: "N5432L", elapsedSec: 8, sameClip: false },
    };
    expect(names(turn)).toEqual(["Stand by"]);
    expect(markup(turn)).not.toContain("N5432L");
    expect(studyNotes({ ...turn, callsign: "N5432L", match: "matched" }).spelling).toBeNull();
  });

  it("matches phrases at word boundaries in speaking order, preferring the more specific phrase", () => {
    const turn = {
      ...hold, original: "NEGATIVE CONTACT. Radar contact, I.F.R. standby, stand-by. Roger. Traffic in sight.",
      instructions: [{ ...hold.instructions[0], type: "traffic_advisory" as const }],
    };
    expect(names(turn)).toEqual(["Negative contact", "Radar contact", "IFR", "Stand by", "Roger", "Traffic in sight"]);
    expect(names({ ...hold, original: "Air taxiway after headington, VFR123." })).toEqual([]);
  });

  it("provides phrase definitions without exposing unverified values or guessing an instruction", () => {
    expect(names(hold)).toEqual(["Hold short", "Runway (RWY)"]);
    expect(names({ ...hold, runwayUnverified: true })).toEqual(["Runway (RWY)"]);
    expect(names({ ...hold, instructionUnverified: true })).toEqual(["Runway (RWY)"]);
    expect(names({ ...hold, instructions: [] })).toEqual(["Runway (RWY)"]);
    expect(names({ ...hold, original: "Three two Lima." })).toEqual([]);
    const result = markup({ ...hold, runwayUnverified: true });
    expect(result).not.toContain("30");
    expect(result).not.toContain("Hold short");
  });

  it.each(["Not cleared for takeoff", "Cleared for takeoff?", "Verify cleared for takeoff", "Takeoff clearance canceled"])(
    "does not explain an apparent clearance in %s", (original) => {
      const instructions = [{ ...hold.instructions[0], type: "takeoff_clearance" as const }];
      expect(names({ ...hold, instructions, original })).toEqual([]);
      expect(names({ ...hold, instructions, original: "Cleared for take-off" })).toEqual(["Cleared for takeoff"]);
    },
  );

  it("distinguishes line up and wait from a takeoff clearance", () => {
    const result = studyNotes({
      ...hold, original: "LUAW.", instructions: [{ ...hold.instructions[0], type: "line_up_and_wait" }],
    });
    expect(result.terms).toEqual([{
      name: "Line up and wait (LUAW)", meaning: expect.stringContaining("separate clearance"),
    }]);
  });

  it("explains a readback label once without inventing a previous clearance", () => {
    const reply: TranscriptTurn = {
      ...hold, speaker: "aircraft", original: "Three two Lima, runway three zero.",
      instructions: [{ ...hold.instructions[0], type: "readback" }],
    };
    expect(names(reply)).toEqual(["Runway (RWY)", "Readback"]);
    expect(names({ ...reply, original: "Readback." })).toEqual(["Readback"]);
    expect(names({ ...reply, instructionUnverified: true })).toEqual(["Runway (RWY)"]);
  });

  it("expands common abbreviations while leaving similar identifiers alone", () => {
    expect(names({ ...hold, original: "ATIS, ADS-B, IFR, RNAV, ILS, VFR and CTAF." }))
      .toEqual(["ATIS", "ADS-B", "IFR", "RNAV", "ILS", "VFR", "CTAF"]);
    expect(names({ ...hold, original: "UAL123, VFR01, CTACT." })).toEqual([]);
  });

  it("hides an empty disclosure and provides links to FAA sources for the definitions", () => {
    expect(markup({ ...hold, match: "unmatched", callsign: null, original: "Thank you." })).toBe("");
    const html = markup(hold);
    expect(html).toContain("Study notes");
    expect(html).not.toContain("open=\"\"");
    for (const url of [FAA_AIRPORTS, FAA_GLOSSARY, FAA_RADIO]) expect(html).toContain(url);
    expect(html).toContain("For study only");
  });
});
