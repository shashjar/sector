import { z } from "zod";

export const Instruction = z.object({
  type: z
    .enum([
      "landing_clearance",
      "takeoff_clearance",
      "line_up_and_wait",
      "taxi",
      "hold_short",
      "heading",
      "altitude",
      "speed",
      "squawk",
      "frequency_change",
      "traffic_advisory",
      "readback",
      "other",
    ])
    .describe("What kind of instruction or report this is."),
  runway: z.string().nullable().describe("Runway designator, e.g. 28R. Null if none."),
  headingDeg: z.number().nullable().describe("Assigned heading in degrees magnetic."),
  altitudeFt: z.number().nullable().describe("Assigned altitude in feet."),
  speedKt: z.number().nullable().describe("Assigned speed in knots."),
  squawk: z.string().nullable().describe("Assigned transponder code, four digits 0-7."),
  frequencyMhz: z.number().nullable().describe("Frequency to contact, e.g. 121.6."),
});

export const Transmission = z.object({
  speaker: z
    .enum(["controller", "aircraft", "unknown"])
    .describe("Who is talking. Controllers issue instructions; aircraft read them back."),
  callsign: z
    .string()
    .nullable()
    .describe(
      "The aircraft this transmission is to or from, written exactly as it appears in the candidate list. Null if no candidate matches.",
    ),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("How confident you are in the callsign match, 0 to 1."),
  original: z.string().min(1).describe("This transmission copied verbatim from the transcript."),
});

export const GroundingResponse = z.object({
  transmissions: z.array(Transmission.extend({
    match: z.enum(["matched", "unmatched", "rejected", "ambiguous", "low_confidence"]),
    callsignQuote: z.string().optional(),
    matchReason: z.enum([
      "no_identifier", "unclear_quote", "no_candidates", "outside_set", "words_disagree", "unresolved",
    ]).optional(),
    corrected: z.string().nullable(),
    runwayUnverified: z.boolean(),
    instructionUnverified: z.boolean().optional(),
    instructions: z.array(Instruction),
  })),
});

export type GroundedTransmission = z.infer<typeof GroundingResponse>["transmissions"][number];
