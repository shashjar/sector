import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runwayCandidates, type CandidateSet } from "@/lib/candidates";
import { GroundingResponse } from "@/lib/grounding";
import { spokenForms } from "@/lib/phonetics";
import { POST } from "./route";

vi.mock("ai", () => ({ generateObject: vi.fn() }));

const candidates: CandidateSet = {
  airport: "KSFO",
  facility: "KSFO Tower",
  callsigns: ["N5432L", "N8732L"].map((callsign) => ({
    callsign, type: "C172", spoken: spokenForms(callsign, "C172"), altitudeFt: 600, onGround: false,
  })),
  runways: runwayCandidates(["28L", "28R", "1L"].map((ident) => ({ ident, headingTrue: 0 }))),
  frequencies: [],
};

const turn = {
  speaker: "controller",
  original: "Five four three two lima, cleared to land.",
  callsignAsHeard: "Five four three two lima",
  callsign: "N5432L",
  confidence: 0.91,
  instructions: [],
};

beforeEach(() => vi.stubEnv("AI_GATEWAY_API_KEY", "test"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

async function ground(transcript: string, transmissions: unknown[], context = candidates) {
  vi.mocked(generateObject).mockResolvedValueOnce({
    object: { transmissions },
  } as Awaited<ReturnType<typeof generateObject>>);
  const response = await POST(new Request("http://localhost/api/ground", {
    method: "POST",
    body: JSON.stringify({ transcript, candidates: context }),
  }));
  expect(response.status).toBe(200);
  return GroundingResponse.parse(await response.json()).transmissions;
}

describe("callsign corrections", () => {
  it("keeps the original for a rejected callsign, without losing the next turn", async () => {
    const first = {
      ...turn, original: "Seven bravo, hold.", callsignAsHeard: "Seven bravo",
      callsign: "N777BB", corrected: "N777BB, hold.",
    };
    const result = await ground(first.original + " " + turn.original, [first, turn]);
    expect(result[0]).toMatchObject({
      match: "rejected", callsign: null, confidence: 0, original: first.original, corrected: null,
    });
    expect(result[1]).toMatchObject({
      match: "matched", callsign: "N5432L", corrected: "N5432L, cleared to land.",
    });
    expect(JSON.stringify(result)).not.toContain("N777BB");
  });

  it.each(["three two lima", "Cessna tree two lima", "thirty-two Lima", "32L", "32 lima"])(
    "flags the shared abbreviation %s even when the model is confident", async (phrase) => {
      const raw = phrase + ", hold short.";
      const [result] = await ground(raw, [{ ...turn, callsignAsHeard: phrase, confidence: 1 }]);
      expect(result).toMatchObject({ match: "ambiguous", callsign: null, original: raw, corrected: null });
    },
  );

  it("detects ambiguity even when the model declines to choose", async () => {
    const [result] = await ground("32L, hold.", [{ ...turn, callsignAsHeard: "32L", callsign: null }]);
    expect(result.match).toBe("ambiguous");
  });

  it("does not count duplicate observations as different aircraft", async () => {
    const [result] = await ground("32L, hold.", [{ ...turn, callsignAsHeard: "32L", confidence: 0.75 }], {
      ...candidates, callsigns: [candidates.callsigns[0], candidates.callsigns[0]],
    });
    expect(result).toMatchObject({ match: "matched", corrected: "N5432L, hold." });
  });

  it("preserves the wording of a low-confidence match", async () => {
    const [result] = await ground(turn.original, [{ ...turn, confidence: 0.6 }]);
    expect(result).toMatchObject({
      match: "low_confidence", callsign: turn.callsign, original: turn.original, corrected: null,
    });
  });

  it("cannot introduce an unquoted callsign via model prose", async () => {
    const [result] = await ground("Hold short.", [{ ...turn, original: "N999ZZ, hold short." }]);
    expect(result).toMatchObject({
      match: "rejected", callsign: null, original: "Hold short.", corrected: null,
    });
  });
});

describe("runway assignments", () => {
  async function landing(runway: string, runwayAsHeard: string, context = candidates) {
    const original = turn.callsignAsHeard + ", runway " + runwayAsHeard + ", cleared to land.";
    const instruction = {
      type: "landing_clearance", runway, runwayAsHeard, headingDeg: null, altitudeFt: null,
      speedKt: null, squawk: null, frequencyMhz: null,
    };
    const [result] = await ground(original, [{ ...turn, original, instructions: [instruction] }], context);
    return result;
  }

  it.each([["28r", "two eight right", "28R"], ["01L", "one left", "1L"]])(
    "uses the field's canonical designator for %s", async (runway, phrase, expected) => {
      const result = await landing(runway, phrase);
      expect(result.corrected).toBe(`N5432L, runway ${expected}, cleared to land.`);
      expect(result.instructions[0].runway).toBe(expected);
    },
  );

  it.each(["28", "28C", "30", "28R junk"])("withholds invalid runway %s", async (runway) => {
    const result = await landing(runway, "two eight");
    expect(result).toMatchObject({
      corrected: null, runwayUnverified: true, instructions: [{ type: "landing_clearance", runway: null }],
    });
    expect(result.original).toContain("runway two eight");
  });

  it.each(["two eight", "two eight left"])("does not infer 28R from %s", async (phrase) => {
    const result = await landing("28R", phrase);
    expect(result.instructions[0].runway).toBeNull();
  });

  it("rejects KSFO runways in a KSQL request even if supplied by the client", async () => {
    const result = await landing("28R", "two eight right", { ...candidates, airport: "KSQL" });
    expect(result.instructions[0].runway).toBeNull();
    expect(vi.mocked(generateObject).mock.calls[0][0].prompt).not.toContain("28R");
  });

  it("keeps the published leading zero without interpreting four as right", async () => {
    const result = await landing("4", "four", {
      ...candidates, airport: "KDCA", runways: runwayCandidates([{ ident: "04", headingTrue: 40 }]),
    });
    expect(result.instructions[0].runway).toBe("04");
  });

  it("withholds assignments when the airport has no runway data", async () => {
    const result = await landing("28R", "two eight right", { ...candidates, runways: [] });
    expect(result.instructions[0].runway).toBeNull();
  });
});
