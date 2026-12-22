import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const upstream = vi.fn<typeof fetch>();

function listen(mount = "ksql_twr") {
  const request = new Request(`http://localhost/api/stream/${mount}`);
  const response = GET(request, { params: Promise.resolve({ mount }) });
  return { request, response };
}

beforeEach(() => {
  vi.stubGlobal("fetch", upstream);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  upstream.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LiveATC proxy", () => {
  it("rejects an unknown mount before contacting LiveATC", async () => {
    expect((await listen("unknown").response).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("forwards the live body without buffering and passes the listener's abort signal", async () => {
    const audio = new ReadableStream<Uint8Array>();
    upstream.mockResolvedValue(new Response(audio, {
      headers: { "content-type": "audio/mpeg", "icy-name": "San Carlos Tower" },
    }));
    const { request, response } = listen();
    const result = await response;
    expect(upstream).toHaveBeenCalledWith(
      "https://d.liveatc.net/ksql_twr",
      expect.objectContaining({ signal: request.signal, cache: "no-store", redirect: "follow" }),
    );
    expect(result.body).toBe(audio);
    expect(result.headers.get("content-type")).toBe("audio/mpeg");
    expect(result.headers.get("x-feed-label")).toBe("San Carlos Tower");
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(console.warn).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
    await result.body?.cancel();
  });

  it("distinguishes an offline receiver from a failed connection", async () => {
    upstream.mockResolvedValue(new Response("Not found", { status: 404 }));
    const result = await listen("khwd").response;
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({ error: "feed offline", mount: "khwd" });
    expect(console.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ mount: "khwd", status: 404 }),
    );
    expect(console.error).not.toHaveBeenCalled();
  });

  it("logs the underlying network error only on the server", async () => {
    const cause = Object.assign(new Error("getaddrinfo ENOTFOUND d.liveatc.net"), {
      code: "ENOTFOUND",
    });
    upstream.mockRejectedValue(new TypeError("fetch failed", { cause }));
    const result = await listen().response;
    expect(result.status).toBe(502);
    expect(await result.json()).toEqual({ error: "feed unreachable" });
    expect(console.error).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        stage: "fetch",
        mount: "ksql_twr",
        code: "ENOTFOUND",
        cause: cause.message,
      }),
    );
  });

  it("does not log a listener disconnect as a network failure", async () => {
    upstream.mockRejectedValue(new DOMException("Stopped listening", "AbortError"));
    expect((await listen().response).status).toBe(499);
    expect(console.error).not.toHaveBeenCalled();
  });
});
