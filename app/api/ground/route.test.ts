import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { runwayCandidates, type CandidateSet } from "@/lib/candidates";
import { GroundingResponse } from "@/lib/grounding";
import { spokenForms } from "@/lib/phonetics";
import { POST } from "./route";
import { groundingModel } from "./model";

vi.mock("ai", () => ({ generateObject: vi.fn() }));

const candidates: CandidateSet = {
  airport: "KSFO",
  facility: "KSFO Tower",
  callsigns: ["N5432L", "N8732L"].map((callsign, index) => ({
    aircraftId: `abc12${index}`,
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

it("uses the evaluated matcher settings and keeps other model overrides provider-neutral", async () => {
  expect(groundingModel()).toEqual({
    model: "anthropic/claude-haiku-5.5",
    providerOptions: { anthropic: { thinking: { type: "disabled" } } },
  });
  expect(groundingModel("other/model")).toEqual({ model: "other/model" });
  await ground(turn.original, [turn]);
  expect(vi.mocked(generateObject).mock.calls[0][0]).toMatchObject(
    groundingModel(process.env.GROUND_MODEL?.trim() || undefined),
  );
});

describe("callsign corrections", () => {
  it.each([
    [null, null, "no_identifier"],
    ["Three two lima", "N5432L", "unclear_quote"],
    [turn.callsignAsHeard, null, "unresolved"],
    [turn.callsignAsHeard, "N444XX", "outside_set"],
    [turn.callsignAsHeard, "N8732L", "words_disagree"],
  ] as const)("explains a failed match for %s and %s", async (callsignAsHeard, callsign, matchReason) => {
    const [result] = await ground(turn.original, [{ ...turn, callsignAsHeard, callsign }]);
    expect(result).toMatchObject({ callsign: null, matchReason });
    if (callsign) expect(JSON.stringify(result)).not.toContain(callsign);
  });

  it("distinguishes an empty traffic snapshot from a conflicting callsign", async () => {
    const [result] = await ground(turn.original, [turn], { ...candidates, callsigns: [] });
    expect(result).toMatchObject({ matchReason: "no_candidates", callsign: null });
  });

  it.each(["Five four three two lima", "N5432L", "Cessna fife four tree two lima"])(
    "rejects another nearby aircraft for %s even with a shared suffix", async (phrase) => {
      const raw = phrase + ", cleared to land.";
      const [result] = await ground(raw, [{ ...turn, callsignAsHeard: phrase, callsign: "N8732L" }]);
      expect(result).toMatchObject({
        match: "rejected", callsign: null, confidence: 0, original: raw, corrected: null,
      });
      expect(JSON.stringify(result)).not.toContain("N8732L");
    },
  );

  it("does not verify an abbreviation carved out of a longer number", async () => {
    const [result] = await ground(turn.original, [{
      ...turn, callsignAsHeard: "three two lima", callsign: "N8732L",
    }], { ...candidates, callsigns: [candidates.callsigns[1]] });
    expect(result).toMatchObject({ match: "rejected", callsign: null, corrected: null });
  });

  it.each(["Piper", "United", "Air Canada", "AAL", "SSF"])(
    "withholds a registration if a proposal skips the %s prefix", async prefix => {
      const original = prefix + " 5432 Lima, runway three zero.";
      const [result] = await ground(original, [{ ...turn, callsignAsHeard: "5432 Lima" }]);
      expect(result).toMatchObject({ original, match: "rejected", callsign: null, corrected: null });
    },
  );

  it("checks an omitted aircraft type against all candidates before replacing the whole quote", async () => {
    const [result] = await ground("Tower, Cessna 5432 Lima, inbound.", [{ ...turn, callsignAsHeard: "5432 Lima" }]);
    expect(result).toMatchObject({ corrected: "Tower, N5432L, inbound.", callsignQuote: "Cessna 5432 Lima" });
  });

  it("never uses a runway as an abbreviated callsign, even with just one aircraft", async () => {
    const [result] = await ground("Hold short runway 32L.", [{ ...turn, callsignAsHeard: "32L" }], {
      ...candidates, callsigns: [candidates.callsigns[0]],
    });
    expect(result).toMatchObject({ match: "rejected", callsign: null, corrected: null });
  });

  it("does not drop a spoken registration suffix from the quote", async () => {
    const [result] = await ground(turn.original, [{
      ...turn, callsignAsHeard: "Five four three two", callsign: "N5432",
    }], {
      ...candidates,
      callsigns: [{ ...candidates.callsigns[0], callsign: "N5432", spoken: spokenForms("N5432") }],
    });
    expect(result).toMatchObject({ match: "rejected", callsign: null, corrected: null });
  });

  it("requires positive evidence even with only one nearby aircraft", async () => {
    const [result] = await ground(turn.original, [{ ...turn, callsign: "N8732L" }], {
      ...candidates, callsigns: [candidates.callsigns[1]],
    });
    expect(result).toMatchObject({ match: "rejected", callsign: null, corrected: null });
  });

  it.each(["United thirteen thirty-four", "United 1334", "UAL1334"])(
    "verifies %s against the operator and flight number", async (phrase) => {
      const context = {
        ...candidates,
        callsigns: ["UAL1334", "DAL1334", "UAL1534"].map((callsign) => ({
          ...candidates.callsigns[0], callsign, spoken: spokenForms(callsign),
        })),
      };
      for (const { callsign } of context.callsigns) {
        const [result] = await ground(phrase, [{ ...turn, callsignAsHeard: phrase, callsign }], context);
        expect(result.match).toBe(callsign === "UAL1334" ? "matched" : "rejected");
      }
    },
  );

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

  it("counts two aliases with a shared suffix as one aircraft", async () => {
    const [first, second] = candidates.callsigns;
    const [result] = await ground("32L, hold.", [{ ...turn, callsignAsHeard: "32L" }], {
      ...candidates, callsigns: [first, { ...second, aircraftId: first.aircraftId }],
    });
    expect(result.match).toBe("matched");
  });

  it("withholds an identical flight ID reported by different aircraft", async () => {
    const first = candidates.callsigns[0];
    const [result] = await ground(turn.original, [turn], {
      ...candidates, callsigns: [first, { ...first, aircraftId: "abc999" }],
    });
    expect(result).toMatchObject({ match: "ambiguous", callsign: null, corrected: null });
  });

  it("accepts the quoted registration but never swaps it for the same aircraft's flight ID", async () => {
    const registration = candidates.callsigns[0];
    const context = {
      ...candidates,
      callsigns: [
        { ...registration, callsign: "UAL123", spoken: spokenForms("UAL123") },
        registration,
      ],
    };
    const [tail] = await ground(turn.original, [turn], context);
    expect(tail).toMatchObject({ match: "matched", callsign: "N5432L" });
    const [flight] = await ground(turn.original, [{ ...turn, callsign: "UAL123" }], context);
    expect(flight).toMatchObject({ match: "rejected", callsign: null });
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
  it("withholds a possible readback mislabeled as a new controller clearance", async () => {
    const original = "Cleared to land, runway two eight left, Five four three two lima.";
    const [result] = await ground(original, [{ ...turn, original, instructions: [{
      type: "landing_clearance", runway: "28L", runwayAsHeard: "two eight left", headingDeg: null,
      altitudeFt: null, speedKt: null, squawk: null, frequencyMhz: null,
    }] }]);
    expect(result).toMatchObject({ speaker: "unknown", original, corrected: null, instructionUnverified: true, instructions: [] });
  });

  async function landing(runway: string, phrase: string, context = candidates, runwayAsHeard = phrase) {
    const original = turn.callsignAsHeard + ", runway " + phrase + ", cleared to land.";
    const instruction = {
      type: "landing_clearance", runway, runwayAsHeard, headingDeg: null, altitudeFt: null,
      speedKt: null, squawk: null, frequencyMhz: null,
    };
    const [result] = await ground(original, [{ ...turn, original, instructions: [instruction] }], context);
    return result;
  }

  it("rejects a runway number quoted from the end of a different number", async () => {
    const result = await landing("1L", "two one left", candidates, "one left");
    expect(result).toMatchObject({ corrected: null, runwayUnverified: true, instructions: [{ runway: null }] });
  });

  it.each(["two eight left", "twenty-eight left", "28L", "unknown left"])(
    "rejects 1L even though the field has that side and the quote is %s", async (phrase) => {
      const result = await landing("1L", phrase);
      expect(result).toMatchObject({
        corrected: null, runwayUnverified: true, instructions: [{ runway: null }],
      });
      expect(result.original).toBe(turn.callsignAsHeard + ", runway " + phrase + ", cleared to land.");
    },
  );

  it.each([
    ["28r", "two eight right", "28R"], ["01L", "one left", "1L"],
    ["28L", "two eight left", "28L"], ["28L", "twenty-eight left", "28L"],
    ["28L", "28 L", "28L"], ["1L", "zero one left", "1L"], ["1L", "01L", "1L"],
  ])(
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

  it.each([
    ["KSFO", "01R", "one right", "1R"],
    ["KDCA", "4", "zero four", "04"],
  ])("normalizes %s snapshot padding to the field's published spelling", async (airport, ident, phrase, expected) => {
    const result = await landing(ident, phrase, {
      ...candidates, airport, runways: runwayCandidates([{ ident, headingTrue: 10 }]),
    });
    expect(result.instructions[0].runway).toBe(expected);
    expect(result.corrected).toContain("runway " + expected);
  });

  it.each(["1L", "1", "001R", "01C"])("never treats %s as 01R in a snapshot", async ident => {
    const result = await landing("01R", "one right", {
      ...candidates, runways: runwayCandidates([{ ident, headingTrue: 10 }]),
    });
    expect(result.instructions[0].runway).toBeNull();
  });

  it("does not drop a spoken side from the quote at a field without parallels", async () => {
    const result = await landing("4", "four left", {
      ...candidates, airport: "KDCA", runways: runwayCandidates([{ ident: "04", headingTrue: 40 }]),
    }, "four");
    expect(result).toMatchObject({ corrected: null, runwayUnverified: true, instructions: [{ runway: null }] });
  });

  it("withholds assignments when the airport has no runway data", async () => {
    const result = await landing("28R", "two eight right", { ...candidates, runways: [] });
    expect(result.instructions[0].runway).toBeNull();
  });
});
