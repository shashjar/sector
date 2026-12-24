import { describe, expect, it } from "vitest";
import { otherGroundAddress, parseCall, type ParsedCall } from "./calls";
import { readbacks } from "../readback";

const request = "Alder Bend Ground, Skyhawk 734KT, request taxi.";
const g1 = "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.";
const partial = "Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.";
const complete = "Runway 27 via Alpha, cross runway 18 at Alpha, Bravo, hold short of runway 27, N734KT.";

function actions(call: ParsedCall) {
  expect(call.issues).toEqual([]);
  return call.fields.filter(f => !f.superseded && f.kind !== "aircraft").map(f => [f.kind, f.value]);
}

describe("Alder Bend, West ramp", () => {
  it.each([
    ["Tower, Tower, unable", "station"],
    ["Alder Bend Tower, Birch Ground, unable N734KT", "station"],
    ["Ground, unable N743KT, N743KT", "aircraft"],
    ["Ground, unable N743KT, N347KT", "aircraft"],
    ["Alder Bend Ground, Ground, unable N734KT", null],
    ["Tower, Ground, unable N734KT", null],
    ["Ground, unable N734KT, N743KT", null],
    ["Ground, unable N743KT, KT", null],
    ["Unable", null],
  ])("only excludes Ground on an unambiguous other address · %s", (text, expected) => {
    const call = parseCall(text);
    expect(otherGroundAddress(call, "Alder Bend Ground", "N734KT")).toBe(expected);
  });

  it("separates an omitted position from a later report without using the expected answer", () => {
    expect(parseCall(request)).toMatchObject({
      text: request, source: "pilot", intent: "request", speaker: "N734KT",
      addressee: "Alder Bend Ground", station: "Alder Bend Ground", position: null, issues: [],
    });
    expect(parseCall("West ramp, Skyhawk 734KT.")).toMatchObject({
      intent: "report", speaker: "N734KT", position: "West ramp", station: null, issues: [],
    });
  });

  it.each([
    "Alder Bend Ground, Skyhawk 734KT, West ramp, request taxi.",
    "Alder Bend Ground, this is Cessna 734KT on the west ramp, request taxi please",
    "Ground 734KT West ramp taxi",
    "GROUND   Cessna seven tree four kilo tango at the west ramp ready to taxi",
    "Ground, N734KT, requesting taxi from West ramp with information Echo",
    "Ground, November Seven Three Four Kilo Tango on West ramp, taxi please",
  ])("accepts the complete request %s", text => {
    expect(parseCall(text)).toMatchObject({
      intent: "request", speaker: "N734KT", position: "West ramp", issues: [],
    });
  });

  it.each(["northwest ramp", "the fuel farm", "not West ramp", "West ramp or East ramp", "West ramp?", "west ramp-ish"])(
    "does not silently supply a position for %s", position => {
      const call = parseCall("Ground N734KT " + position + " request taxi");
      expect(call.position).toBeNull();
      expect(call.issues.some(i => i.kind === "position")).toBe(true);
    },
  );

  it("retains the addressee and action order in an authored call and the pilot's own route order", () => {
    const issued = parseCall(g1, "controller");
    expect(issued).toMatchObject({ intent: "instruction", speaker: null, addressee: "N734KT" });
    expect(actions(issued)).toEqual([["runway", "27"], ["taxiway", "A"], ["taxiway", "B"], ["cross", "18"], ["holdShort", "27"]]);
    expect(actions(parseCall(complete))).toEqual([["runway", "27"], ["taxiway", "A"], ["cross", "18"], ["taxiway", "B"], ["holdShort", "27"]]);
    expect(parseCall(complete).fields.find(f => f.kind === "cross")?.at).toBe("A");
    expect(actions(parseCall("27 via A B cross 18 at A hold short 27 N734KT"))).toEqual(actions(issued));
    expect(actions(parseCall("Alpha, hold short of Runway 18, Skyhawk 734KT."))).toEqual([["taxiway", "A"], ["holdShort", "18"]]);
  });

  it("never infers a missing restriction, location, station or aircraft", () => {
    const first = parseCall(partial);
    expect(first.intent).toBe("readback");
    expect(actions(first)).toEqual([["runway", "27"], ["taxiway", "A"], ["cross", "18"], ["taxiway", "B"]]);
    const repair = parseCall("Hold short of Runway 27, Skyhawk 734KT.");
    expect(actions(repair)).toEqual([["holdShort", "27"]]);
    expect(parseCall("Runway 28R, N246SP").fields[0].kind).toBe("runway");
    expect(parseCall("cross 18")).toMatchObject({ speaker: null, addressee: null, station: null });
    expect(parseCall("cross 18").fields[0].at).toBeUndefined();
  });

  it("keeps UTF-16 offsets into unmodified text including rejected fragments", () => {
    const text = "  Runway  27 via A, cross 18 on Alpha, ⚠️ Bravo, HOLD SHORT of runway TWO SEVEN, N734kt. ";
    const parsed = parseCall(text);
    expect(parsed.text).toEqual(text);
    const words = (span: { start: number; end: number }) => text.slice(span.start, span.end);
    expect(parsed.fields.map(words)).toEqual(["Runway  27", "via A", "cross 18 on Alpha", "Bravo", "HOLD SHORT of runway TWO SEVEN", "N734kt"]);
    expect(parsed.issues.map(words).join("")).toContain("⚠");
  });
});

describe("bounded evidence from the four independent radio exercises", () => {
  it("keeps the speaker and addressee distinct even when both calls sound alike", () => {
    for (const { controller, reply, details } of readbacks) {
      const aircraft = details[0].script;
      expect(parseCall(controller, "controller")).toMatchObject({ intent: "instruction", addressee: aircraft, issues: [] });
      expect(parseCall(reply)).toMatchObject({ intent: "readback", speaker: aircraft, issues: [] });
    }
    expect(parseCall("N246SP, Birch Ground, hold short 28R", "controller").speaker).toBe("Birch Ground");
    expect(parseCall("Hold short 28R N264SP").speaker).toBe("N264SP");
    expect(parseCall("Holding short of runway two eight right, Cessna two four six Sierra Papa")).toMatchObject({
      speaker: "N246SP", intent: "readback", issues: [],
    });
  });

  it.each(["6SP", "KT", "Cessna six Sierra Papa", "N246SP or N264SP", "N246SP, N264SP", "N246SP and 6SP"])(
    "leaves %s unresolved", name => {
      const call = parseCall("Hold short of 28R, " + name);
      expect(call.aircraft).toBeNull();
      expect(call.issues.length).toBeGreaterThan(0);
    },
  );

  it("retains the original and the explicit runway correction", () => {
    const call = parseCall("Hold short 28L, correction 28R, N246SP");
    expect(call.intent).toBe("correction");
    expect(call.fields[0]).toMatchObject({ kind: "holdShort", value: "28L", superseded: true });
    expect(call.fields[1]).toMatchObject({ kind: "holdShort", value: "28R" });
    expect(call.fields.slice(0, 2).map(f => call.text.slice(f.start, f.end))).toEqual(["Hold short 28L", "28R"]);
    expect(actions(call)).toEqual([["holdShort", "28R"]]);
    expect(actions(parseCall("Hold short 28L correction holding short of runway 28 right N246SP"))).toEqual([["holdShort", "28R"]]);
  });

  it.each([
    ["Holding short of runway two eight right", "holdShort", "28R"],
    ["Hold short 28 L", "holdShort", "28L"],
    ["Holding short runway 28", "holdShort", "28"],
    ["Runway zero nine center", "runway", "09C"],
    ["Cross 18 at Bravo", "cross", "18"],
    ["Taxi via Charlie", "taxiway", "C"],
    ["Left heading zero eight zero", "heading", "080"],
    ["right heading 008", "heading", "008"],
    ["climb and maintain four thousand", "altitude", "4000"],
    ["descend and maintain 5,000 ft", "altitude", "5000"],
    ["contact Birch Tower one one eight point six fife", "frequency", "118.650"],
    ["monitor Birch Ground 118.675 MHz", "frequency", "118.675"],
    ["Squawk zero four six two", "squawk", "0462"],
    ["squawking 0264", "squawk", "0264"],
    ["information Echo received", "atis", "E"],
    ["with ATIS F", "atis", "F"],
  ])("preserves the supplied value in %s", (text, kind, value) => {
    expect(actions(parseCall(text + ", N246SP"))).toEqual([[kind, value]]);
  });

  it("binds the action, target and units to each number", () => {
    const vector = parseCall("Right heading 080, descend and maintain 4,000 feet, N264SP");
    expect(vector.fields).toMatchObject([
      { kind: "heading", action: "right", value: "080", unit: "deg" },
      { kind: "altitude", action: "descend", value: "4000", unit: "ft" },
      { kind: "aircraft", value: "N264SP" },
    ]);
    expect(parseCall("Monitor Birch Tower 118.65, N628KA").fields[0]).toMatchObject({
      kind: "frequency", action: "monitor", target: "Birch Tower", value: "118.650", unit: "MHz",
    });
  });

  it.each([
    ["Should I cross 18 N734KT", "clarification"],
    ["Say again, N734KT", "clarification"], ["Confirm cross 18, N734KT", "clarification"],
    ["Squawk 0462, N426SP?", "clarification"], ["N734KT unable to cross 18", "unable"],
    ["Stand by, N734KT", "standby"], ["We'll stay this side, N246SP", "unknown"],
  ])("keeps %s separate from an acknowledgment", (text, intent) => {
    expect(parseCall(text).intent).toBe(intent);
  });

  it.each([
    "hold short 28L 28R", "hold short 27 18", "hold short 28L correction 28R correction 28L",
    "hold short 28L or 28R", "hold short 28R correction", "hold short 28R, correction cross 28R",
    "hold short 28 left right", "cross 18 and hold short of runway 18", "not crossing 18",
    "don't hold short 27", "cross 18 unless told otherwise", "hold short 27 cancel", "via",
    "via Alpha or Bravo", "via Alpha and maybe Bravo", "cross 18 at", "hold short 00",
    "heading 80", "heading 361", "heading 080 or 180", "right heading 080 left heading 090",
    "climb and maintain 4,00", "maintain 4000 feet per minute", "climb 4000 ft/min",
    "contact Tower 11865", "contact Birch Tower 118.655", "contact Birch Tower 118.65 or 119.65",
    "squawk 462", "squawk 0462 or 0264", "squawk 0462/0264", "squawk 0890",
    "information Echo or Foxtrot", "with ATIS", "information Echo information Golf",
    "request taxi cross 18", "Taxi via A, squawk 0462", "cross 18, hold short 27, disregard",
  ])("withholds conflicting or unsupported wording in %s", text => {
    expect(parseCall(text + ", N734KT").issues.length).toBeGreaterThan(0);
  });
});

describe("whole-turn constraints", () => {
  it("distinguishes controller wording from a pilot's readback on the same channel", () => {
    const amended = "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.";
    expect(actions(parseCall(amended, "controller"))).toEqual([["taxiway", "A"], ["holdShort", "18"]]);
    expect(parseCall(amended).issues.length).toBeGreaterThan(0);
    expect(parseCall("Skyhawk 734KT, say position.", "controller")).toMatchObject({
      intent: "clarification", addressee: "N734KT", station: null, issues: [],
    });
    expect(parseCall("N734KT, hold short runway 18 on Alpha", "controller").fields[1]).toMatchObject({
      kind: "holdShort", value: "18", at: "A",
    });
  });

  it("accepts joined route clauses without accepting a trailing or speculative one", () => {
    expect(actions(parseCall("Runway 27 via Alpha and Bravo, cross 18 on Alpha and then hold-short 27, N734KT"))).toEqual(actions(parseCall(g1, "controller")));
    for (const suffix of [" and", " and maybe Alpha", " and then", " but not Bravo", " not 26", " cancel that"]) {
      expect(parseCall(complete + suffix).issues.length).toBeGreaterThan(0);
    }
  });

  it("handles a corrected position and preserves each supporting span", () => {
    const call = parseCall("N734KT, east ramp, correction West ramp, request taxi for a west departure with Echo.");
    expect(call).toMatchObject({ position: "West ramp", intent: "request", issues: [] });
    expect(call.fields.map(f => call.text.slice(f.start, f.end))).toEqual([
      "N734KT", "east ramp", "West ramp", "request taxi for a west departure", "with Echo",
    ]);
  });

  it("cannot turn an added negative, alternative, duplicate or question into a complete reply", () => {
    for (const pilot of [partial, complete, ...readbacks.map(d => d.reply)]) {
      for (const suffix of ["?", " or another", " hold short 27?", " cancel", " say again", " unable", " stand by", " N743KT"]) {
        const parsed = parseCall(pilot + suffix);
        expect(parsed.intent === "readback" && !parsed.issues.length, pilot + suffix).toBe(false);
      }
    }
  });

  it("does not convert a vertical speed into an altitude", () => {
    for (const rate of ["4,000 feet per minute", "4000 ft/min", "four thousand per minute"]) {
      const parsed = parseCall("climb " + rate + ", N264SP");
      expect(parsed.fields.some(f => f.kind === "altitude")).toBe(false);
      expect(parsed.issues.some(i => i.kind === "altitude")).toBe(true);
    }
  });

  it("requires an unambiguous correction", () => {
    for (const text of ["hold short 28L correction correction 28R", "hold short 28L correction 28R or 28C"]) {
      expect(parseCall(text).issues.length).toBeGreaterThan(0);
    }
    expect(parseCall("Correction hold short of runway 27 N734KT")).toMatchObject({ intent: "correction", issues: [] });
  });

  it.each(["Cross 27, correction taxi to runway 18", "via Alpha hold short 27 correction taxiing to runway 18"])(
    "never inherits a crossing or restriction across a new verb in %s", text => {
      const call = parseCall(text + ", N734KT");
      expect(call.issues.some(issue => issue.reason === "conflict")).toBe(true);
      expect(call.fields.at(-2)).toMatchObject({ kind: "runway", value: "18" });
    },
  );

  it.each(["Lima", "Charlie", "Romeo"])("keeps a spelling-alphabet %s separate from a runway side", word => {
    const call = parseCall("Hold short of runway two eight " + word + ", N246SP");
    expect(call.issues.some(issue => issue.kind === "holdShort")).toBe(true);
    expect(call.fields.some(field => field.kind === "holdShort")).toBe(false);
    expect(parseCall("Cross 28 right at " + word + ", N246SP").fields[0]).toMatchObject({
      value: "28R", at: word[0],
    });
    expect(parseCall("Skyhawk two four six " + word + " Papa").aircraft).toBe("N246" + word[0] + "P");
  });

  it("retains leading zeroes and distinguishes explicit parallels from conflicting runway references", () => {
    for (const [cross, stop] of [["09", "9"], ["9L", "09L"], ["09L", "09"], ["9", "9R"]]) {
      const call = parseCall("Cross runway " + cross + " at Alpha, hold short runway " + stop + ", N734KT");
      expect(call.issues.some(issue => issue.reason === "conflict")).toBe(true);
      expect(call.fields[0].value).toBe(cross);
    }
    expect(actions(parseCall("Cross runway 09L at Alpha, hold short runway 09R, N734KT"))).toEqual([
      ["cross", "09L"], ["holdShort", "09R"],
    ]);
  });

  it("withholds an ambiguous speed or altitude without a unit", () => {
    const call = parseCall("Maintain 180, N246SP");
    expect(call.issues.some(issue => issue.kind === "altitude")).toBe(true);
    expect(call.fields.some(field => field.kind === "altitude")).toBe(false);
    expect(actions(parseCall("Maintain 180 feet, N246SP"))).toEqual([["altitude", "180"]]);
  });

  it("does not accept the prefix of an oversized transmission", () => {
    const text = complete + " ".repeat(1000) + "negative";
    expect(parseCall(text)).toMatchObject({ text, fields: [], issues: [{ reason: "limit" }], intent: "unknown" });
    expect(parseCall("   ")).toMatchObject({ fields: [], issues: [{ reason: "incomplete" }] });
  });
});
