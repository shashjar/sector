import { afterEach, expect, it, vi } from "vitest";

import { groundTranscript } from "./groundTranscript";

const raw = "Seven bravo, hold short.";
const candidates = {
  airport: "KSFO", facility: "KSFO Ground", callsigns: [], runways: [], frequencies: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ["an HTTP error", () => Response.json({ error: "internal details" }, { status: 502 })],
  ["unreadable JSON", () => new Response("<html>")],
  ["an unexpected payload", () => Response.json({ transmissions: "invalid" })],
  ["a malformed transmission", () => Response.json({ transmissions: [{ speaker: "aircraft" }] })],
] as const)("keeps a successful transcription after %s", async (_, respond) => {
  vi.stubGlobal("fetch", respond);
  expect(await groundTranscript(raw, candidates, "ksfo_gnd")).toEqual({
    status: "done", raw, error: "Traffic matching unavailable",
  });
});

it("preserves raw text even when no transmissions are identified", async () => {
  vi.stubGlobal("fetch", () => Response.json({ transmissions: [] }));
  expect(await groundTranscript(raw, candidates, "ksfo_gnd")).toEqual({ status: "done", raw, grounded: [] });
});

it("does not apply runway context from a different airport", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await groundTranscript(raw, candidates, "ksql_twr")).toEqual({ status: "done", raw });
  expect(fetch).not.toHaveBeenCalled();
});
