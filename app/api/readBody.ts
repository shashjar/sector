/**
 * Limit bytes before decoding or parsing, even with a missing or inaccurate
 * Content-Length. Copy chunks into one bounded buffer so arbitrarily many
 * small chunks cannot accumulate their own backing stores.
 */
export async function readBody(request: Request, maxBytes: number, label: string) {
  if (!request.body) return Response.json({ error: `empty ${label}` }, { status: 400 });

  const reader = request.body.getReader();
  async function tooLarge() {
    await reader.cancel().catch(() => {});
    return Response.json({ error: `${label} too large` }, { status: 413 });
  }

  try {
    request.signal.throwIfAborted();
    if (Number(request.headers.get("content-length")) > maxBytes) return await tooLarge();

    const bytes = new Uint8Array(maxBytes);
    let used = 0;
    while (true) {
      const { done, value } = await reader.read();
      request.signal.throwIfAborted();
      if (done) break;
      if (value.byteLength > maxBytes - used) return await tooLarge();
      bytes.set(value, used);
      used += value.byteLength;
    }
    if (!used) return Response.json({ error: `empty ${label}` }, { status: 400 });
    return bytes.subarray(0, used);
  } catch (error) {
    if (request.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
      return new Response(null, { status: 499 });
    }
    return Response.json({ error: `could not read ${label}` }, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}
