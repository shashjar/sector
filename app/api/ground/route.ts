import { generateObject } from "ai";

import { modelError } from "../modelError";
import { monitorUpstream } from "../upstream";
import { groundingModel } from "./model";
import { readGroundingRequest } from "./request";
import { fieldRunways } from "./runways";
import { groundingPrompt } from "./prompt";
import { verifyTransmissions } from "./verify";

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

const matcher = groundingModel(process.env.GROUND_MODEL?.trim() || undefined);
const beginGrounding = monitorUpstream("grounding", matcher.model);

export const maxDuration = 60;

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
    const prompt = groundingPrompt(transcript, candidates);
    attempt = beginGrounding();
    const { object } = await generateObject({
      ...matcher,
      ...prompt,
      maxRetries: 1,
      abortSignal: request.signal,
    });
    attempt.success();

    const transmissions = verifyTransmissions(transcript, object.transmissions, candidates);

    return Response.json({ transmissions, model: matcher.model });
  } catch (error) {
    attempt?.failure(error, request.signal);
    return modelError("Traffic matching", error, request.signal);
  }
}
