import { generateObject } from "ai";
import { z } from "zod";

import { describeCandidates } from "@/lib/candidates";
import { modelError } from "../modelError";
import { monitorUpstream } from "../upstream";
import { readGroundingRequest } from "./request";
import { fieldRunways } from "./runways";
import { Proposal, verifyTransmissions } from "./verify";

/**
 * Turn a raw transcript into typed transmissions, grounded in what is actually
 * on frequency.
 *
 * The model is not asked to transcribe — that already happened. It is asked to
 * *choose*: given this text and the aircraft actually in range, which one was
 * addressed and what were they told. That converts an open-vocabulary problem
 * into a closed-set one, which is the only reason callsigns come out right.
 *
 * Whatever it returns is then checked against the candidate set before it
 * reaches the client. Only verified replacements can change the text.
 */

/**
 * Instruction-following matters more than raw capability here: the job is to
 * pick from a supplied list and fill a schema, not to reason. Swappable by
 * environment variable through AI Gateway — the same one key reaches every
 * provider, so trying a different model costs a redeploy, not an integration.
 */
const MODEL = process.env.GROUND_MODEL ?? "anthropic/claude-haiku-4.5";
const beginGrounding = monitorUpstream("grounding", MODEL);

export const maxDuration = 60;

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
- Set confidence honestly. Below 0.5 means you are guessing.`;

export async function POST(request: Request) {
  if (!process.env.AI_GATEWAY_API_KEY?.trim()) {
    return Response.json({ code: "unconfigured", error: "AI Gateway is not configured." }, { status: 503 });
  }

  const payload = await readGroundingRequest(request);
  if (payload instanceof Response) return payload;
  const { transcript, candidates } = payload;

  let attempt: ReturnType<typeof beginGrounding> | undefined;
  try {
    candidates.runways = await fieldRunways(candidates);
    const context = describeCandidates(candidates);
    attempt = beginGrounding();
    const { object } = await generateObject({
      model: MODEL,
      schema: Grounded,
      system: SYSTEM,
      prompt: `${context}

Transcript of the clip:
"""
${transcript}
"""`,
      maxRetries: 1,
      abortSignal: request.signal,
    });
    attempt.success();

    const transmissions = verifyTransmissions(transcript, object.transmissions, candidates);

    return Response.json({ transmissions, model: MODEL });
  } catch (error) {
    attempt?.failure(error, request.signal);
    return modelError("Traffic matching", error, request.signal);
  }
}
