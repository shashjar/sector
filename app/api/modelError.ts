// Provider messages and retry errors can include request bodies, transcripts
// and credentials. Only expose a known status and fixed user-facing copy.
export function modelError(service: "Transcription" | "Traffic matching", error: unknown, signal: AbortSignal) {
  const failure = error && typeof error === "object" && "lastError" in error ? error.lastError : error;
  const status = failure && typeof failure === "object" && "statusCode" in failure ? failure.statusCode : null;
  const name = failure instanceof Error ? failure.name : null;

  if (signal.aborted || name === "AbortError") return new Response(null, { status: 499 });
  if (name === "TimeoutError" || status === 408 || status === 504) {
    return Response.json({ error: `${service} timed out.` }, { status: 504 });
  }
  if (status === 429) {
    return Response.json({ error: `${service} rate limit reached. Try again later.` }, { status: 429 });
  }
  if (status === 401 || status === 402 || status === 403) {
    return Response.json({ code: "access_denied", error: `${service} access denied.` }, { status: 503 });
  }
  if (status === 404 || status === 503) {
    return Response.json({ error: `${service} is temporarily unavailable.` }, { status: 503 });
  }
  return Response.json({ error: `${service} failed for this clip.` }, { status: 502 });
}
