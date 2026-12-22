import { resolveCallsign, type CandidateSet } from "@/lib/candidates";
import { findFeed } from "@/lib/feeds";
import { GroundingResponse } from "@/lib/grounding";

import type { TranscriptEntry } from "./useTranscripts";

/** Grounding is optional. Once transcribed, a clip can always display its raw text. */
export async function groundTranscript(
  raw: string,
  candidates: CandidateSet | null,
  mount: string,
  signal?: AbortSignal,
): Promise<TranscriptEntry> {
  if (!candidates || candidates.airport !== findFeed(mount)?.airport) {
    return { status: "done", raw };
  }

  try {
    const response = await fetch("/api/ground", {
      method: "POST",
      signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transcript: raw, candidates }),
    });
    if (response.ok) {
      const { transmissions } = GroundingResponse.parse(await response.json());
      // Resolve against the clip's snapshot. By now the flight ID may have
      // changed or been reused by a different aircraft.
      const grounded = transmissions.map((turn) => {
        if (turn.match !== "matched") return turn;
        const candidate = resolveCallsign(turn.callsign, candidates);
        if (!candidate || candidate === "ambiguous") return turn;
        return { ...turn, aircraftId: candidate.aircraftId };
      });
      return { status: "done", raw, grounded };
    }
    if (response.status === 429) return { status: "done", raw, error: "Traffic matching rate limit reached" };
    if (response.status === 504) return { status: "done", raw, error: "Traffic matching timed out" };
    if (response.status === 503) {
      const code = (await response.json())?.code;
      if (code === "unconfigured") return { status: "done", raw, error: "Traffic matching needs setup" };
      if (code === "access_denied") return { status: "done", raw, error: "Traffic matching access denied" };
    }
  } catch {
    // Network errors, unreadable JSON and malformed transmissions all fall back to raw.
  }
  return { status: "done", raw, error: "Traffic matching unavailable" };
}
