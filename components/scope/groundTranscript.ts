import type { CandidateSet } from "@/lib/candidates";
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
      return { status: "done", raw, grounded: transmissions };
    }
  } catch {
    // Network errors, unreadable JSON and malformed transmissions all fall back to raw.
  }
  return { status: "done", raw, error: "Traffic matching unavailable" };
}
