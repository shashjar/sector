import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GroundedTransmission } from "@/lib/grounding";
import { POST } from "./route";

vi.mock("ai", () => ({ generateObject: vi.fn() }));
beforeEach(() => vi.stubEnv("AI_GATEWAY_API_KEY", "test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

type Instruction = GroundedTransmission["instructions"][number];
const empty = {
  headingDeg: null, altitudeFt: null, speedKt: null, squawk: null,
  frequencyMhz: null, runway: null,
};
const candidates = {
  airport: "KSQL", facility: "KSQL Tower", callsigns: [], runways: [],
  frequencies: [{ role: "Ground", mhz: 121.6 }],
};

function turn(original: string, ...instructions: Partial<Instruction>[]) {
  return {
    speaker: "controller", original, callsignAsHeard: null, callsign: null, confidence: 0.99,
    instructions: instructions.map((item) => ({ ...empty, runwayAsHeard: null, ...item })),
  };
}

async function ground(...transmissions: ReturnType<typeof turn>[]) {
  vi.mocked(generateObject).mockResolvedValueOnce({
    object: { transmissions },
  } as Awaited<ReturnType<typeof generateObject>>);
  const transcript = transmissions.map((item) => item.original).join(" ");
  const response = await POST(new Request("http://localhost/api/ground", {
    method: "POST",
    body: JSON.stringify({ transcript, candidates }),
  }));
  expect(response.status).toBe(200);
  return (await response.json()).transmissions;
}

describe("numeric instruction verification", () => {
  it.each<[string, Partial<Instruction>]>([
    ["Turn left heading zero niner zero", { type: "heading", headingDeg: 90 }],
    ["Fly heading, tree six zero", { type: "heading", headingDeg: 360 }],
    ["Heading 005", { type: "heading", headingDeg: 5 }],
    ["Heading two seventy-five", { type: "heading", headingDeg: 275 }],
    ["Squawk zero fife one two and ident", { type: "squawk", squawk: "0512" }],
    ["Squawking 1200", { type: "squawk", squawk: "1200" }],
    ["Contact tower 118.000", { type: "frequency_change", frequencyMhz: 118 }],
    ["Monitor ground one two one decimal six", { type: "frequency_change", frequencyMhz: 121.6 }],
    ["Contact approach on one twenty six point fifty five", { type: "frequency_change", frequencyMhz: 126.55 }],
    ["Contact center one tree fife point two seven", { type: "frequency_change", frequencyMhz: 135.275 }],
    ["Departure 136.975 MHz", { type: "frequency_change", frequencyMhz: 136.975 }],
    ["Climb and maintain one two thousand five hundred", { type: "altitude", altitudeFt: 12500 }],
    ["Descend to fifteen hundred", { type: "altitude", altitudeFt: 1500 }],
    ["Maintain 3,000ft", { type: "altitude", altitudeFt: 3000 }],
    ["Climb to one zero thousand", { type: "altitude", altitudeFt: 10000 }],
    ["Descend and maintain two thousand five hundred feet", { type: "altitude", altitudeFt: 2500 }],
    ["Reduce speed to one eight zero knots", { type: "speed", speedKt: 180 }],
    ["Maintain 160kt", { type: "speed", speedKt: 160 }],
  ])("retains values supported by “%s”", async (original, proposed) => {
    const [result] = await ground(turn(original, proposed));
    expect(result).toMatchObject({ corrected: original, instructions: [{ ...empty, ...proposed }] });
    expect(result.instructionUnverified).toBeUndefined();
  });

  it.each<[string, Partial<Instruction>]>([
    ["Heading 000", { type: "heading", headingDeg: 0 }],
    ["Heading 361", { type: "heading", headingDeg: 361 }],
    ["Heading 270.5", { type: "heading", headingDeg: 270 }],
    ["Heading two seven zero five", { type: "heading", headingDeg: 270 }],
    ["Heading 240, speed 270 knots", { type: "heading", headingDeg: 270 }],
    ["Heading 270, heading 240", { type: "heading", headingDeg: 270 }],
    ["Disregard heading 270", { type: "heading", headingDeg: 270 }],
    ["Wind 270 at 15 knots", { type: "heading", headingDeg: 270 }],
    ["Squawk 7819", { type: "squawk", squawk: "7819" }],
    ["Squawk 123", { type: "squawk", squawk: "0123" }],
    ["Squawk 0123", { type: "squawk", squawk: "123" }],
    ["Squawk 0000", { type: "squawk", squawk: "0000" }],
    ["Squawk 7777", { type: "squawk", squawk: "7777" }],
    ["Squawk one two one three", { type: "squawk", squawk: "1214" }],
    ["Squawk VFR", { type: "squawk", squawk: "1200" }],
    ["Cessna 1200, maintain 1200 feet", { type: "squawk", squawk: "1200" }],
    ["Contact ground", { type: "frequency_change", frequencyMhz: 121.6 }],
    ["Contact ground point six", { type: "frequency_change", frequencyMhz: 121.6 }],
    ["Contact ground 121.625", { type: "frequency_change", frequencyMhz: 121.6 }],
    ["Contact ground 121.645", { type: "frequency_change", frequencyMhz: 121.645 }],
    ["Contact ground 121.6001", { type: "frequency_change", frequencyMhz: 121.6 }],
    ["Contact ground 137.000", { type: "frequency_change", frequencyMhz: 137 }],
    ["Contact ground 117.975", { type: "frequency_change", frequencyMhz: 117.975 }],
    ["Maintain one thousand five hundred", { type: "altitude", altitudeFt: 1000 }],
    ["Maintain one thousand, five hundred", { type: "altitude", altitudeFt: 1000 }],
    ["Maintain two thousand and five hundred", { type: "altitude", altitudeFt: 2000 }],
    ["Maintain one point five thousand", { type: "altitude", altitudeFt: 5000 }],
    ["Maintain 3000.5", { type: "altitude", altitudeFt: 3000 }],
    ["Maintain 3000 feet per minute", { type: "altitude", altitudeFt: 3000 }],
    ["Climb to 3000 metres", { type: "altitude", altitudeFt: 3000 }],
    ["Climb and maintain flight level two four zero", { type: "altitude", altitudeFt: 24000 }],
    ["Descending to FL180", { type: "altitude", altitudeFt: 18000 }],
    ["Maintain 180 knots", { type: "altitude", altitudeFt: 180 }],
    ["Maintain 3,000 feet", { type: "altitude", altitudeFt: 300 }],
    ["Maintain 170", { type: "altitude", altitudeFt: 170 }],
    ["Expect 12,000 in ten minutes", { type: "altitude", altitudeFt: 12000 }],
    ["Heading 180, maintain one six zero knots", { type: "speed", speedKt: 180 }],
    ["Wind 270 at 15 knots", { type: "speed", speedKt: 15 }],
    ["Wind speed 15 knots", { type: "speed", speedKt: 15 }],
    ["Maintain speed 150 mph", { type: "speed", speedKt: 150 }],
    ["Maintain 160 knots or greater", { type: "speed", speedKt: 160 }],
    ["Reduce speed to 180.5 knots", { type: "speed", speedKt: 180.5 }],
    ["Speed 0", { type: "speed", speedKt: 0 }],
  ])("withholds unsupported numbers from “%s”", async (original, proposed) => {
    const [result] = await ground(turn(original, proposed));
    expect(result).toMatchObject({ original, corrected: null, instructions: [], instructionUnverified: true });
  });

  it("cannot borrow a value from another turn", async () => {
    const [first, second] = await ground(
      turn("Heading 135.", { type: "heading", headingDeg: 315 }),
      turn("Heading 315.", { type: "heading", headingDeg: 315 }),
    );
    expect(first).toMatchObject({ corrected: null, instructions: [], instructionUnverified: true });
    expect(second).toMatchObject({ corrected: "Heading 315.", instructions: [{ headingDeg: 315 }] });
  });

  it("separates numbers in a compound readback", async () => {
    const original = "Heading zero six zero, maintaining 2,500 feet, speed one seven zero knots, squawk 0510, contact tower 119.0";
    const instruction = {
      type: "readback", headingDeg: 60, altitudeFt: 2500, speedKt: 170, squawk: "0510", frequencyMhz: 119,
    } as const;
    const [result] = await ground(turn(original, instruction));
    expect(result).toMatchObject({ corrected: original, instructions: [instruction] });
  });

  it("keeps verified siblings and strips unrelated values from mixed instructions", async () => {
    const [result] = await ground(turn("Heading 270, squawk 6543, maintain 3000 feet",
      { type: "heading", headingDeg: 270, squawk: "6543" },
      { type: "readback", squawk: "6543", altitudeFt: 3000, frequencyMhz: 121.6 },
    ));
    expect(result).toMatchObject({
      corrected: null, instructionUnverified: true,
      instructions: [
        { ...empty, type: "heading", headingDeg: 270 },
        { ...empty, type: "readback", squawk: "6543", altitudeFt: 3000 },
      ],
    });
  });
});

describe("runway action evidence", () => {
  it.each([
    "Citation Five One Eight Alpha Romeo ready for takeoff runway two eight.",
    "Alpha Three depart.",
    "Runway two eight, clear for takeoff.",
    "Not cleared for takeoff.",
    "Cleared for takeoff? Confirm.",
    "We were cleared for takeoff earlier.",
    "Request to be cleared for takeoff.",
    "If cleared for takeoff, turn left.",
    "You are not yet cleared for takeoff.",
    "Cleared for takeoff, correction, hold short.",
    "Cleared for takeoff. Cancel takeoff clearance.",
    "Expect to be cleared for takeoff.",
    "Are we cleared for takeoff",
    "Cleared for takeoff, disregard.",
  ])("withholds unsupported takeoff permission for %s", async original => {
    const [result] = await ground(turn(original, { type: "takeoff_clearance" }));
    expect(result).toMatchObject({ original, corrected: null, instructionUnverified: true, instructions: [] });
  });

  it.each([
    ["Runway 28, cleared for immediate take-off.", "takeoff_clearance"],
    ["Runway 28, CLEARED FOR TAKEOFF.", "takeoff_clearance"],
    ["Runway two eight, cleared to land.", "landing_clearance"],
    ["Line up and wait.", "line_up_and_wait"],
    ["Hold short of runway 28.", "hold_short"],
  ] as const)("keeps an explicit controller action in %s", async (text, type) => {
    const [result] = await ground(turn(text, { type }));
    expect(result.instructions).toEqual([{ ...empty, type }]);
    expect(result.instructionUnverified).toBeUndefined();
  });

  it.each([
    ["Traffic on final for runway two eight.", "landing_clearance"],
    ["Cleared for the option.", "landing_clearance"],
    ["Line up behind the departing traffic.", "line_up_and_wait"],
    ["Holding short of runway 28.", "hold_short"],
    ["Hold your position.", "hold_short"],
    ["Wind three zero zero at five, runway two eight.", "takeoff_clearance"],
  ] as const)("requires an exact action in %s", async (text, type) => {
    const [result] = await ground(turn(text, { type }));
    expect(result.instructions).toEqual([]);
  });

  it("treats a pilot repeating an explicit clearance as a readback", async () => {
    const [result] = await ground({ ...turn("Cleared to land.", { type: "landing_clearance" }), speaker: "aircraft" });
    expect(result.instructions).toEqual([{ ...empty, type: "readback" }]);
  });

  it("does not issue a clearance when the speaker is unknown", async () => {
    const [result] = await ground({ ...turn("Cleared to land.", { type: "landing_clearance" }), speaker: "unknown" });
    expect(result.instructions).toEqual([]);
  });

  it("does not let a model split isolate negation or cancellation", async () => {
    const results = await ground(turn("Not"), turn("cleared for takeoff.", { type: "takeoff_clearance" }));
    expect(results[1].instructions).toEqual([]);
    const cancelled = await ground(turn("Cleared to land.", { type: "landing_clearance" }), turn("Go around."));
    expect(cancelled[0].instructions).toEqual([]);
  });

  it("keeps verified numeric instructions and never borrows another turn's clearance", async () => {
    const [first, second] = await ground(
      turn("Fly heading two two zero.", { type: "heading", headingDeg: 220 }, { type: "takeoff_clearance" }),
      turn("Cleared for takeoff.", { type: "takeoff_clearance" }),
    );
    expect(first.instructions).toEqual([{ ...empty, type: "heading", headingDeg: 220 }]);
    expect(second.instructions).toEqual([{ ...empty, type: "takeoff_clearance" }]);
  });
});
