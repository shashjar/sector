import { NoTranscriptGeneratedError, transcribe } from "ai";

import { validateClip } from "@/lib/wav";
import { modelError } from "../modelError";
import { readBody } from "../readBody";
import { monitorUpstream } from "../upstream";

/**
 * Transcribe one transmission.
 *
 * Deliberately unassisted. The model gets the audio and nothing else — no
 * vocabulary hints, no list of callsigns, no mention that this is aviation
 * radio.
 */

/**
 * Clips are 16 kHz mono 16-bit PCM and capped at 25 seconds by the segmenter,
 * so roughly 800 KB at the limit.
 */
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Chosen by testing four models on the same five KSFO Tower transmissions,
 * because general benchmarks say nothing useful about narrowband radio full of
 * proper nouns. An environment variable so the comparison can be repeated
 * without a deploy.
 *
 *   gpt-4o-transcribe   Best. Two of five effectively perfect, including
 *                       "Tower, United 1334, ILS 28R" and "line up and wait" —
 *                       exact phraseology, and the correct spoken form of a
 *                       callsign. Truncates rather than invents.
 *   whisper-1           Close. Captured the most complete exchange of any
 *                       model, but rambles, and on quiet audio hallucinates
 *                       whole sentences that were never said.
 *   gpt-4o-mini         Disqualified. Reported "runway 33R" where the aircraft
 *                       was cleared to 28R. A fabricated runway number is the
 *                       worst error this app can make.
 *   grok-stt            Unusable here. "Sorry, 9 13 34 L S 2 8 right."
 *
 * Truncation beats invention for our purposes: a missing word is a gap the
 * grounding layer can work around, while a confident wrong runway is not.
 */
const MODEL = process.env.TRANSCRIBE_MODEL ?? "openai/gpt-4o-transcribe";
const beginTranscription = monitorUpstream("transcription", MODEL);

export const maxDuration = 60;

function configured() {
  return Boolean(process.env.AI_GATEWAY_API_KEY?.trim());
}

/** Availability probe only. Never upload a clip to check configuration. */
export function GET() {
  return Response.json({ configured: configured() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!configured()) {
    return Response.json(
      { code: "unconfigured", error: "AI Gateway is not configured." },
      { status: 503 },
    );
  }

  const audio = await readBody(request, MAX_BYTES, "audio");
  if (audio instanceof Response) return audio;

  const issue = validateClip(audio);
  if (issue === "format") {
    return Response.json({ error: "Expected a 16 kHz mono 16-bit PCM WAV clip." }, { status: 415 });
  }
  if (issue === "duration") {
    return Response.json({ error: "Clips must be between 0.25 and 25 seconds." }, { status: 400 });
  }

  const attempt = beginTranscription();
  try {
    const result = await transcribe({
      model: MODEL,
      audio,
      // One retry. A transmission is worth a second attempt and not a third:
      // by the time a third would land, several more have already arrived.
      maxRetries: 1,
      abortSignal: request.signal,
    });
    attempt.success();

    return Response.json({
      text: result.text.trim(),
      model: MODEL,
      durationSec: result.durationInSeconds ?? null,
    });
  } catch (error) {
    // A valid clip of static can yield no words. Return the same empty
    // result as a blank transcript so silence never pauses the receiver.
    if (!request.signal.aborted && NoTranscriptGeneratedError.isInstance(error)) {
      attempt.success();
      return Response.json({ text: "", model: MODEL, durationSec: null });
    }
    attempt.failure(error, request.signal);
    return modelError("Transcription", error, request.signal);
  }
}
