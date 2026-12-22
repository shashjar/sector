import { expect, it } from "vitest";
import { bookmark, withTranscripts } from "./bookmarks";

const clip = {
  id: "a", receivedAt: 0, durationSec: 2, mount: "ksql_twr", audioUrl: "blob:test", reason: "silence",
  candidates: { airport: "KSQL", facility: null, callsigns: [], runways: [], frequencies: [] }, replayOnly: true,
} as const;

it("does not preserve audio handles, traffic or receiver processing context", () => {
  const saved = bookmark({ ...clip, candidates: null }, { status: "transcribing" });
  expect(saved).toEqual({ id: "a", receivedAt: 0, durationSec: 2, mount: "ksql_twr", raw: "", note: "" });
});

it("keeps a note through late transcription and retuning", () => {
  const before = [{ ...bookmark({ ...clip, candidates: null }), note: "my note" }];
  expect(withTranscripts(before, new Map())).toBe(before);
  const after = withTranscripts(before, new Map([["a", { status: "grounding", raw: "hold" }]]));
  expect(after).toEqual([{ ...before[0], raw: "hold" }]);
  expect(withTranscripts(after, new Map([["other", { status: "done", raw: "wrong" }]]))).toBe(after);
  expect(withTranscripts(after, new Map([["a", { status: "done", raw: "hold" }]]))).toBe(after);
});
