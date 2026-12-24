import { z } from "zod";
import { MAX_CALL_LENGTH } from "../calls";

// SEC-077. No real approvals. The private test must inject this in-process
// marker. A saved preference, serialized profile or actual API cannot do so.
export const fixtureProfile = Object.freeze({
  marker: Symbol("synthetic review"),
  engine: "fake-1", runtime: "stub-1", model: "none-1", platform: "fixture-1",
  device: "test-1", locale: "en-US", offline: true, approved: true,
  peakMiB: 128, extraBatteryPoints: 2, controlP95Ms: 100, frameP95Ms: 34, draftP95Ms: 1500,
});

export interface DraftStub {
  inspect(): unknown;
  // No audio, identity, expected fields, candidate list or session handle.
  request(id: symbol, signal: AbortSignal, deliver: (id: symbol, value: unknown) => void): void;
}

export function approvalExpiry(stub?: DraftStub) {
  try {
    const claim = stub?.inspect() as (typeof fixtureProfile & { expiresMs: number }) | undefined;
    if (!claim || !Object.hasOwn(claim, "expiresMs") ||
        !Number.isSafeInteger(claim.expiresMs) || !(claim.expiresMs > Date.now())) return null;
    // Pin the complete synthetic profile, including the tested upper bounds.
    const fields = Object.keys(fixtureProfile) as (keyof typeof fixtureProfile)[];
    return Object.keys(claim).length === fields.length + 1
      && fields.every(key => Object.hasOwn(claim, key) && claim[key] === fixtureProfile[key]) ? claim.expiresMs : null;
  } catch {
    return null;
  }
}

const span = z.strictObject({ start: z.int().nonnegative(), end: z.int().positive() });
const final = z.strictObject({
  kind: z.literal("final"), speaker: z.literal("pilot"),
  text: z.string().max(MAX_CALL_LENGTH),
  uncertain: z.array(span).max(MAX_CALL_LENGTH),
});

export function usable(text: string) {
  return typeof text === "string" && text.length <= MAX_CALL_LENGTH && !!text.trim()
    && !/[\p{Cs}\p{Cf}]/u.test(text) && !/\p{Cc}/u.test(text.replace(/[\n\t]/g, ""));
}

// Offsets always refer to the untouched UTF-16 input. Never highlight a
// partial code point or silently clip, reorder or complete tentative words.
export function tentative(value: unknown) {
  try {
    // Bound work before walking any spans, including sparse arrays.
    if (!value || typeof value !== "object" || !("uncertain" in value) ||
        !Array.isArray(value.uncertain) || value.uncertain.length > MAX_CALL_LENGTH) return null;
    const parsed = final.safeParse(value);
    if (!parsed.success || !usable(parsed.data.text)) return null;
    const { text, uncertain } = parsed.data;
    let last = 0;
    for (const { start, end } of uncertain) {
      if (start < last || end <= start || end > text.length || !usable(text.slice(start, end))) return null;
      last = end;
    }
    return { text, uncertain };
  } catch {
    return null;
  }
}
