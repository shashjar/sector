import { z } from "zod";

import { isAirbandFrequency } from "@/lib/feeds";
import { runwaySpokenForms, spokenForms } from "@/lib/phonetics";
import { readBody } from "../readBody";

// One short transmission and its 15 NM traffic snapshot, including aliases.
const MAX_BYTES = 128 * 1024;

// Check length before asking Zod to validate every item of a malformed array.
function list<T extends z.ZodType>(item: T, limit: number) {
  return z.array(z.unknown()).max(limit).pipe(z.array(item));
}

const line = z.string().trim().min(1).max(128).regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u);
// Includes manufacturer and model variants for both full and short calls.
const spoken = list(line, 20);
const callsign = z.strictObject({
  aircraftId: z.string().regex(/^~?[a-f0-9]{6}$/i),
  // Some ground targets broadcast a dot-prefixed registration as their
  // flight ID. Keep it distinct from the registration alias on that target.
  callsign: z.string().trim().regex(/^[~a-z0-9 _.-]{1,16}$/i).regex(/[a-z0-9]/i),
  type: z.string().regex(/^[a-z0-9-]{1,8}$/i).nullable(),
  altitudeFt: z.number().min(-2000).max(100000).nullable(),
  onGround: z.boolean(),
  spoken,
});
const runway = z.strictObject({
  designator: z.string().regex(/^[A-Z0-9]{1,4}$/),
  headingTrue: z.number().min(0).max(360),
  spoken,
});
const frequency = z.strictObject({
  role: line,
  mhz: z.number().refine(isAirbandFrequency),
});
const payload = z.strictObject({
  transcript: z.string().trim().min(1).max(4096),
  candidates: z.strictObject({
    airport: z.string().regex(/^[A-Z0-9]{3,5}$/).nullable(),
    facility: line.nullable(),
    callsigns: list(callsign, 512),
    runways: list(runway, 48),
    frequencies: list(frequency, 64),
  }),
});

export async function readGroundingRequest(request: Request) {
  const bytes = await readBody(request, MAX_BYTES, "grounding request");
  if (bytes instanceof Response) return bytes;

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const parsed = payload.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid transcript or candidate data" }, { status: 400 });
  }

  // Generate the same pronunciations used in verification, without letting a
  // stale or hand-built client put arbitrary aliases into the model prompt.
  const { candidates } = parsed.data;
  for (const item of candidates.callsigns) item.spoken = spokenForms(item.callsign, item.type);
  for (const item of candidates.runways) item.spoken = runwaySpokenForms(item.designator);
  return parsed.data;
}
