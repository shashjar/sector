import { afterEach, expect, it, vi } from "vitest";

import type { Transmission } from "./useSegmenter";
import { createTranscriptQueue, MAX_QUEUED, type TranscriptEntry } from "./useTranscripts";

const tower = "ksfo_twr";
function clip(id: string, mount = tower): Transmission {
  return {
    id, mount, receivedAt: 0, durationSec: 2, reason: "silence", audioUrl: "blob:" + id,
    replayOnly: false,
    candidates: { airport: "KSFO", facility: null, callsigns: [], runways: [], frequencies: [] },
  };
}

const three = [clip("a"), clip("b"), clip("c")];
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

// Deliberately ignore abort in the transport. Even a successful late reply
// must never cause another upload or write into the new session.
function start(holdAudio = false) {
  const pending: { url: string; signal: AbortSignal; resolve: (response: Response) => void }[] = [];
  const request = vi.fn((url: string, { signal }: { signal: AbortSignal }) => {
    if (url.startsWith("blob:") && !holdAudio) return Promise.resolve(new Response(url));
    const { promise, resolve } = Promise.withResolvers<Response>();
    pending.push({ url, signal, resolve });
    return promise;
  });
  vi.stubGlobal("fetch", request);
  const publish = vi.fn<(entries: Map<string, TranscriptEntry>) => void>();
  const onPause = vi.fn();
  const queue = createTranscriptQueue(publish, onPause);
  return {
    ...queue, publish, pending, onPause,
    entries: () => publish.mock.lastCall![0],
    requests: () => request.mock.calls.map(([url]) => url),
  };
}

afterEach(() => vi.unstubAllGlobals());

it("switching off aborts both uploads and cannot ground or upload queued clips later", async () => {
  const { sync, pending, entries, requests } = start();
  sync(three, true, tower);
  await flush();
  expect(pending.map((req) => req.url)).toEqual(["/api/transcribe", "/api/transcribe"]);
  expect(entries().get("c")?.status).toBe("queued");

  sync(three, false, tower);
  expect(pending.every((req) => req.signal.aborted)).toBe(true);
  const clips = [...three, clip("d")];
  sync(clips, false, tower);
  pending[0].resolve(Response.json({ text: "hold short" }));
  await flush();
  sync(clips, true, tower);
  pending[1].resolve(Response.json({ text: "cleared to land" }));
  await flush();
  expect(requests()).toEqual(["blob:a", "blob:b", "/api/transcribe", "/api/transcribe"]);
  expect([...entries().values()].map((e) => e.status)).toEqual(Array(4).fill("skipped"));

  sync([...clips, { ...clip("e"), replayOnly: true }, clip("f")], true, tower);
  await flush();
  expect(requests().slice(4)).toEqual(["blob:f", "/api/transcribe"]);
  expect(entries().get("e")?.status).toBe("skipped");
});

it("cannot start uploading after a delayed local read", async () => {
  const { sync, pending, requests } = start(true);
  sync(three, true, tower);
  sync(three, false, tower);
  for (const read of pending) {
    expect(read.signal.aborted).toBe(true);
    read.resolve(new Response("audio"));
  }
  await flush();
  expect(requests()).toEqual(["blob:a", "blob:b"]);
});

it("keeps completed transcripts and raw text when cancelling matching", async () => {
  const { sync, pending, entries } = start();
  sync(three.slice(0, 2), true, tower);
  await flush();
  pending[0].resolve(Response.json({ text: "hold" }));
  pending[1].resolve(Response.json({ text: "" }));
  await flush();
  expect(pending[2].url).toBe("/api/ground");
  expect(entries().get("a")).toEqual({ status: "grounding", raw: "hold" });
  sync(three.slice(0, 2), false, tower);
  expect(pending[2].signal.aborted).toBe(true);
  pending[2].resolve(Response.json({ transmissions: [] }));
  await flush();
  expect(entries().get("a")).toEqual({ status: "done", raw: "hold", error: "Matching canceled" });
  expect(entries().get("b")).toEqual({ status: "done", raw: "", grounded: [] });
});

it("retunes before the old list clears, releasing both slots without waiting on abort", async () => {
  const { sync, pending, entries, requests } = start();
  sync(three, true, tower);
  await flush();
  pending[0].resolve(Response.json({ text: "hold" }));
  await flush();
  const ground = "ksfo_gnd";
  sync(three, true, ground);
  expect(entries().size).toBe(0);
  expect(pending[1].signal.aborted).toBe(true);
  expect(pending[2].signal.aborted).toBe(true);

  sync(three.map(({ id }) => clip(id, ground)), true, ground);
  await flush();
  pending[1].resolve(Response.json({ text: "late" }));
  pending[2].resolve(Response.json({ transmissions: [] }));
  await flush();
  expect(requests().slice(5)).toEqual(["blob:a", "blob:b", "/api/transcribe", "/api/transcribe"]);
  expect([...entries().values()].map((e) => e.status)).toEqual(["transcribing", "transcribing", "queued"]);
});

it("evicts active and waiting clips without disturbing retained work", async () => {
  const { sync, pending, entries, requests } = start();
  sync([...three, clip("d")], true, tower);
  await flush();
  sync([three[1], clip("d")], true, tower);
  expect(pending[0].signal.aborted).toBe(true);
  expect(pending[1].signal.aborted).toBe(false);
  pending[0].resolve(Response.json({ text: "late" }));
  await flush();
  expect([...entries().keys()]).toEqual(["b", "d"]);
  expect(requests().slice(4)).toEqual(["blob:d", "/api/transcribe"]);
});

it("aborts work on unmount and never publishes or dispatches again", async () => {
  const { sync, pending, requests, dispose, publish } = start();
  sync(three, true, tower);
  await flush();
  dispose();
  for (const upload of pending) {
    expect(upload.signal.aborted).toBe(true);
    upload.resolve(Response.json({ text: "late" }));
  }
  await flush();
  expect(requests()).toHaveLength(4);
  expect(publish).toHaveBeenCalledOnce();
});

it("bounds waiting work, dropping the oldest waiters and draining the rest in order", async () => {
  const { sync, pending, entries, requests } = start();
  const clips = Array.from({ length: MAX_QUEUED + 4 }, (_, i) => clip(String(i)));
  for (let i = 1; i <= clips.length; i++) sync(clips.slice(0, i), true, tower);
  await flush();
  expect([...entries().values()].map((e) => e.status)).toEqual([
    "transcribing", "transcribing", "overflow", "overflow", ...Array(MAX_QUEUED).fill("queued"),
  ]);
  for (let i = 0; i < MAX_QUEUED + 2; i++) {
    pending[i].resolve(Response.json({ text: "" }));
    await flush();
  }
  sync(clips, true, tower);
  expect(requests().filter((url) => url.startsWith("blob:"))).toEqual([
    "blob:0", "blob:1", ...clips.slice(4).map((c) => c.audioUrl),
  ]);
  expect(entries().get("2")?.status).toBe("overflow");
  expect([...entries().values()].filter((e) => e.status === "done")).toHaveLength(MAX_QUEUED + 2);
});

it.each([
  [503, { code: "unconfigured" }, "unconfigured"],
  [503, { code: "access_denied" }, "access_denied"],
  [503, {}, "unavailable"],
  [429, {}, "rate_limited"],
] as const)("pauses immediately on HTTP %s and resumes only for new clips", async (status, body, reason) => {
  const { sync, pending, entries, requests, onPause } = start();
  sync(three, true, tower);
  await flush();
  pending[0].resolve(Response.json(body, { status }));
  await flush();
  expect(onPause).toHaveBeenCalledExactlyOnceWith(reason);
  expect(pending[1].signal.aborted).toBe(true);
  expect([...entries().values()].every((e) => e.status === "skipped")).toBe(true);

  const duringPause = [...three, clip("d")];
  // An arrival can race the React commit which turns off transcription.
  sync(duringPause, true, tower);
  pending[1].resolve(Response.json({ text: "late text" }));
  await flush();
  expect(requests()).toHaveLength(4);

  const paused = [...duringPause, { ...clip("e"), replayOnly: true }];
  sync(paused, false, tower);
  sync([...paused, clip("f")], true, tower);
  await flush();
  expect(requests().slice(4)).toEqual(["blob:f", "/api/transcribe"]);
});

it("keeps raw text when an outage interrupts matching", async () => {
  const { sync, pending, entries } = start();
  sync(three, true, tower);
  await flush();
  pending[0].resolve(Response.json({ text: "hold short" }));
  await flush();
  expect(pending[2].url).toBe("/api/ground");
  pending[1].resolve(new Response("offline", { status: 503 }));
  await flush();
  expect(pending[2].signal.aborted).toBe(true);
  expect(entries().get("a")).toEqual({ status: "done", raw: "hold short", error: "Matching canceled" });
});

it("pauses only after consecutive service failures and ignores isolated clip errors", async () => {
  const { sync, pending, entries, onPause } = start();
  const clips = Array.from({ length: 9 }, (_, index) => clip(String(index)));
  sync(clips, true, tower);
  await flush();
  for (const [index, status] of [400, 413, 415, 502, 504, 200, 502, 502, 502].entries()) {
    expect(onPause).not.toHaveBeenCalled();
    const payload = status === 200 ? { text: "" } : { error: "private provider response" };
    pending[index].resolve(Response.json(payload, { status }));
    await flush();
    expect(entries().get(String(index))?.error ?? "").not.toContain("private");
  }
  expect(onPause).toHaveBeenCalledExactlyOnceWith("unavailable");
});

it("ignores late failure responses from a previous feed", async () => {
  const { sync, pending, onPause } = start();
  sync(three, true, tower);
  await flush();
  sync([], true, "ksfo_gnd");
  pending[0].resolve(new Response(null, { status: 503 }));
  await flush();
  expect(onPause).not.toHaveBeenCalled();
});

it("cancels the backlog on steady noise and only uploads new clean clips after recovery", async () => {
  const { sync, pending, entries, requests, onPause } = start(true);
  sync(three, true, tower);
  const noisy = { ...clip("static"), replayOnly: true, noisePaused: true };
  const paused = [...three, noisy];
  sync(paused, true, tower);
  for (const read of pending) {
    expect(read.signal.aborted).toBe(true);
    read.resolve(new Response("old clip"));
  }
  await flush();
  expect(requests()).toEqual(["blob:a", "blob:b"]);
  expect([...entries().values()].map((e) => e.status)).toEqual(Array(4).fill("skipped"));
  expect(onPause).not.toHaveBeenCalled();

  sync(paused, false, tower);
  sync(paused, true, tower);
  const recovered = [...paused, { ...noisy, id: "static2" }, clip("recovered")];
  sync(recovered, true, tower);
  pending.at(-1)!.resolve(new Response("clean clip"));
  await flush();
  expect(requests().slice(2)).toEqual(["blob:recovered", "/api/transcribe"]);
  expect(entries().get("static2")?.status).toBe("skipped");
});

it("cannot reopen replay-only audio when the noise clears with transcription off", async () => {
  const { sync, requests, entries } = start();
  const noisy = { ...clip("static"), noisePaused: true };
  sync([noisy], true, tower);
  const retained = [noisy, { ...clip("clear"), replayOnly: true }];
  sync(retained, false, tower);
  sync(retained, true, tower);
  await flush();
  expect(requests()).toEqual([]);
  expect([...entries().values()].every((entry) => entry.status === "skipped")).toBe(true);
});

it("handles the pause and recovery in one batch without reviving earlier work", async () => {
  const { sync, requests } = start();
  sync([...three, { ...clip("static"), noisePaused: true }, clip("clean")], true, tower);
  await flush();
  expect(requests()).toEqual(["blob:clean", "/api/transcribe"]);
});

it("permits exactly the chosen replay-only clip, and only after a configuration check", async () => {
  const { sync, retry, entries, pending, requests } = start();
  const local = three.map(item => ({ ...item, replayOnly: true }));
  sync(local, false, tower, true);
  expect(retry(local[1])).toBe("started");
  expect(retry(local[1])).toBe("expired");
  expect(retry({ ...local[0] })).toBe("expired");
  sync([...local, clip("d")], false, tower, true);
  expect(requests()).toEqual(["/api/transcribe"]);
  pending[0].resolve(Response.json({ configured: true }));
  await flush();
  expect(requests()).toEqual(["/api/transcribe", "blob:b", "/api/transcribe"]);
  pending[1].resolve(Response.json({ text: "Hold short" }));
  await flush();
  expect(entries().get("b")).toMatchObject({ manual: true, raw: "Hold short" });
  pending[2].resolve(Response.json({ transmissions: [] }));
  await flush();
  sync(local, true, tower);
  expect(requests()).toHaveLength(4);
  expect(entries().get("b")).toEqual({ status: "done", raw: "Hold short", grounded: [] });
  expect(entries().get("a")?.status).toBe("skipped");
  expect(retry(local[1])).toBe("expired");
});

it("rejects manual requests while unavailable, for a noisy clip or on a failed configuration check", async () => {
  const { sync, retry, onPause, pending, requests } = start();
  sync(three, false, tower, false);
  expect(retry(three[0])).toBe("expired");
  const noisy = { ...clip("static"), noisePaused: true };
  sync([...three, noisy], false, tower, true);
  expect(retry(noisy)).toBe("expired");
  expect(retry(three[0])).toBe("started");
  pending[0].resolve(Response.json({ configured: false }));
  await flush();
  expect(onPause).toHaveBeenCalledWith("unconfigured");
  expect(requests()).toEqual(["/api/transcribe"]);
  expect(retry(three[1])).toBe("expired");
});

it.each(["eviction", "retune", "cancel", "dispose"])("withdraws one-shot consent before a late configuration response on %s", async action => {
  const { sync, retry, cancelRetry, dispose, requests, pending } = start();
  sync(three, false, tower, true);
  expect(retry(three[0])).toBe("started");
  if (action === "eviction") sync(three.slice(1), false, tower, true);
  if (action === "retune") sync(three, false, "ksfo_gnd", true);
  if (action === "cancel") cancelRetry(three[0]);
  if (action === "dispose") dispose();
  expect(pending[0].signal.aborted).toBe(true);
  pending[0].resolve(Response.json({ configured: true }));
  await flush();
  expect(requests()).toEqual(["/api/transcribe"]);
});

it("shares automatic slots without displacing queued audio and aborts manual requests on opt-out", async () => {
  const local = { ...clip("local"), replayOnly: true };
  const { sync, retry, requests, pending, entries } = start();
  sync([...three, local], true, tower);
  expect(retry(local)).toBe("busy");
  await flush();
  pending[0].resolve(Response.json({ text: "" }));
  await flush();
  expect(retry(local)).toBe("busy");
  pending[1].resolve(Response.json({ text: "" }));
  await flush();
  expect(retry(local)).toBe("started");
  await flush();
  expect(requests().slice(-2)).toEqual(["blob:local", "/api/transcribe"]);
  sync([...three, local], false, tower, true);
  expect(pending[3].signal.aborted).toBe(true);
  expect(entries().get(local.id)?.status).toBe("skipped");
});

it("retries failed matching with existing text and no second upload", async () => {
  const { sync, retry, entries, pending, requests } = start();
  sync([three[0]], true, tower);
  await flush();
  pending[0].resolve(Response.json({ text: "Hold short" }));
  await flush();
  pending[1].resolve(new Response("unavailable", { status: 502 }));
  await flush();
  expect(entries().get("a")?.error).toBeTruthy();
  expect(retry(three[0])).toBe("started");
  await flush();
  expect(requests()).toEqual(["blob:a", "/api/transcribe", "/api/ground", "/api/ground"]);
  pending[2].resolve(Response.json({ transmissions: [] }));
  await flush();
  expect(entries().get("a")).toEqual({ status: "done", raw: "Hold short", grounded: [] });
});
