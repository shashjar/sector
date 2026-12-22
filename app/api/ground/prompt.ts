import { z } from "zod";
import { describeCandidates, type CandidateSet } from "@/lib/candidates";
import { Proposal } from "./verify";

const Grounded = z.object({
  transmissions: z
    .array(Proposal)
    .describe(
      "One entry per distinct radio transmission in this clip. Usually one; a busy frequency can put several in a single clip.",
    ),
});

const SYSTEM = `You interpret air traffic control radio transmissions.

You are given a transcript produced by a speech model from a short clip of ATC
audio, plus a list of the aircraft actually in range right now. The transcript is
unreliable: the speech model routinely mangles callsigns, runway numbers, and
fix names, because they are rare proper nouns spoken quickly over a noisy AM
channel. It also sometimes invents plausible sentences from clips that contain
no speech at all.

Your job is to decide which of the listed aircraft was addressed, and what was
said, using the candidate list as ground truth.

Rules:

- The callsign you return MUST be copied exactly from the candidate list. If
  nothing in the list plausibly matches what the transcript sounds like, return
  null. A null is a correct answer. Guessing is not — a wrong callsign points
  the display at the wrong aircraft, which is worse than pointing at nothing.
- A flight ID and registration with the same aircraft number are two names for
  one aircraft. Return the identifier that best matches the spoken words.
- Match on how the callsign SOUNDS against the spoken forms given, not on how
  it is spelled. "united thirteen thirty four" is UAL1334. "thirty two lima" is
  N5432L. The speech model will have written it wrong; that is expected.
- If the transcript is nonsense, unrelated to aviation, or clearly hallucinated
  from silence, return an empty transmissions array.
- One clip can contain several transmissions — a clearance, its readback, and a
  call to a different aircraft. Return one entry each, in the order spoken.
- Split the transcript verbatim. Preserve the original wording, case and punctuation.
  Copy the words as heard into callsignAsHeard and runwayAsHeard. Do not expand
  abbreviations in these quotes. Put corrections only in callsign and runway.
- If several candidates fit an abbreviation equally well, return a null callsign
  and keep the abbreviation in callsignAsHeard.
- Only assign a runway listed at this field. Never guess a missing side.
- Label a takeoff or landing clearance only when a controller explicitly
  clears the aircraft. Readiness, taxi instructions, requests, questions,
  cancellations and expected clearances are not permission. Use readback for
  a pilot repeating an instruction, especially if the callsign comes last.
  A pilot reporting ready is not reading back a clearance.
  Never infer hold short or line up and
  wait from a runway mention. Leave unsupported instructions out.
- Set confidence honestly. Below 0.5 means you are guessing.`;

/** Keep the offline comparison and production matcher on the same inputs. */
export function groundingPrompt(transcript: string, candidates: CandidateSet) {
  const context = describeCandidates(candidates);
  return {
    schema: Grounded,
    system: SYSTEM,
    prompt: `${context}

Transcript of the clip:
"""
${transcript}
"""`,
  };
}
