import { describe, expect, it } from "vitest";

import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { EMPTY_FILTER, filterTranscript, transcriptOptions, type TranscriptTag } from "./filterTranscript";

const clip: Transmission = {
  id: "1", mount: "ksfo_twr", receivedAt: 0, durationSec: 1, audioUrl: "blob:first",
  replayOnly: false, candidates: null, reason: "silence",
};
const hold: TranscriptTurn["instructions"][number] = {
  type: "hold_short", runway: "28L", altitudeFt: null, headingDeg: null,
  speedKt: null, squawk: null, frequencyMhz: null,
};
const first: TranscriptTurn = {
  speaker: "controller", match: "matched", callsign: "N5432L", confidence: 1, runwayUnverified: false,
  original: "Three two Lima, hold short two eight left.",
  corrected: "N5432L, hold short 28L.", instructions: [hold],
};
const second: TranscriptTurn = {
  ...first, callsign: "UAL90", original: "United ninety, cleared for takeoff two eight right.",
  corrected: "UAL90, cleared for takeoff 28R.",
  instructions: [{ ...hold, type: "takeoff_clearance", runway: "28R" }],
};
const call: TranscriptTag = { group: "Verified callsigns", label: "N5432L" };
const entries = new Map<string, TranscriptEntry>([
  ["1", { status: "done", raw: first.original + " " + second.original, grounded: [first, second] }],
]);

describe("session transcript search", () => {
  it("matches all criteria within one turn, leaving the clip and original transcript intact", () => {
    const matched = filterTranscript([clip], entries, { tag: call, query: "hold short" });
    expect(matched.clips[0]).toBe(clip);
    expect(matched.entries.get("1")?.grounded).toEqual([first]);
    expect(filterTranscript([clip], entries, { tag: call, query: "TAKEOFF" }).clips).toEqual([]);
    expect(filterTranscript([clip], entries, { tag: call, query: "28R" }).clips).toEqual([]);
    expect(filterTranscript([clip], entries, EMPTY_FILTER).entries).toBe(entries);
    expect(entries.get("1")?.grounded).toHaveLength(2);
  });

  it.each(["n5432l", "three two lima", "hold-short", "RWY28L", "runway 28 left", "rwy 28 L"])(
    "finds just the expected turn by %s", (query) => {
      const view = filterTranscript([clip], entries, { tag: null, query });
      expect(view.entries.get("1")?.grounded).toEqual([first]);
    },
  );

  it("finds the displayed instruction labels and values and the instruction type", () => {
    const instructions: TranscriptTurn["instructions"] = [
      { ...hold, type: "heading", runway: null, headingDeg: 90 },
      { ...hold, type: "altitude", runway: null, altitudeFt: 2100 },
      { ...hold, type: "frequency_change", runway: null, frequencyMhz: 121.6 },
    ];
    const entry = { ...entries.get("1")!, grounded: [{ ...first, instructions }] };
    const data = new Map([["1", entry]]);
    for (const query of ["Heading 090", "2,100 ft", "altitude 2100", "Frequency 121.600", "frequency change"]) {
      expect(filterTranscript([clip], data, { query, tag: null }).clips).toEqual([clip]);
    }
    expect(transcriptOptions(data, null).flatMap(({ labels }) => labels)).not.toContain("Runway 28L");
  });

  it("keeps raw words searchable without manufacturing a verified filter", () => {
    const data = new Map<string, TranscriptEntry>([["1", {
      status: "done", raw: "N5432L hold short", error: "Traffic matching unavailable",
    }]]);
    expect(filterTranscript([clip], data, { query: "hold", tag: null }).clips).toEqual([clip]);
    expect(filterTranscript([clip], data, { query: "", tag: call }).clips).toHaveLength(0);
    expect(transcriptOptions(data, null)).toHaveLength(0);
  });

  it("excludes uncertain and suggested identities from verified filters", () => {
    const uncertain = { ...first, corrected: null, callsign: null };
    const data = new Map<string, TranscriptEntry>([["1", {
      status: "done", raw: first.original, grounded: [
        { ...uncertain, callsign: "N5432L", match: "low_confidence" },
        { ...uncertain, match: "ambiguous" },
        { ...uncertain, match: "rejected" },
        { ...uncertain, match: "unmatched", suggestion: { callsign: "N5432L", elapsedSec: 20, sameClip: false } },
      ],
    }]]);
    expect(filterTranscript([clip], data, { query: "", tag: call }).clips).toHaveLength(0);
    expect(filterTranscript([clip], data, { query: "N5432L", tag: null }).clips).toHaveLength(0);
    expect(transcriptOptions(data, null).map(({ group }) => group)).toEqual(["Runways", "Instructions"]);
  });

  it("keeps an exact filter selected after its last matching clip is evicted", () => {
    const data = new Map([["2", { ...entries.get("1")!, grounded: [second] }]]);
    expect(transcriptOptions(data, call)[0]).toEqual({
      group: "Verified callsigns", labels: ["N5432L", "UAL90"],
    });
    const clips = [{ ...clip, id: "2" }];
    expect(filterTranscript(clips, data, { query: "", tag: call }).clips).toEqual([]);
    expect(filterTranscript(clips, data, { query: "", tag: { group: "Runways", label: "Runway 28R" } }).clips).toEqual(clips);
  });
});

describe("Flagged by me", () => {
  const tag: TranscriptTag = { group: "Review", label: "Flagged by me" };
  const raw = entries.get("1")!.raw!;
  const flags = ["Incorrect callsign", "Transcript error", "Callsign and transcript errors"] as const;
  const clips = flags.map((_, i) => ({ ...clip, id: String(i + 1) }));
  const flagged = new Map<string, TranscriptEntry>(clips.map(({ id }, i) =>
    [id, { status: "done", raw, flag: flags[i] }]));

  it("includes each retained, flagged clip once, in capture order, regardless of reason", () => {
    const other = { ...clip, id: "other" };
    const data = new Map(flagged).set(other.id, entries.get("1")!);
    const view = filterTranscript([clips[2], other, clips[1], clip], data, { tag, query: "" });
    expect(view.clips).toEqual([clips[2], clips[1], clip]);
    expect(view.clips[0]).toBe(clips[2]);
    expect(view.entries).toEqual(flagged);
    expect(transcriptOptions(flagged, null)).toEqual([{ group: tag.group, labels: [tag.label] }]);
  });

  it("only searches the original clip, even if derived turns were supplied", () => {
    const entry = { ...flagged.get("1")!, grounded: [first, second] };
    const data = new Map([["1", entry]]);
    expect(transcriptOptions(data, null)).toEqual([{ group: tag.group, labels: [tag.label] }]);
    for (const query of ["N5432L", "UAL90", "28L", "Runway 28R", "Incorrect callsign"]) {
      expect(filterTranscript([clip], data, { tag, query }).clips).toEqual([]);
    }
    expect(filterTranscript([clip], data, { tag: call, query: "" }).clips).toEqual([]);
    const found = filterTranscript([clip], data, { tag, query: "UNITED ninety" });
    expect(found.entries.get("1")).toEqual(flagged.get("1"));
    expect(entry.grounded).toEqual([first, second]);
  });

  it("keeps an empty selection when the last flag is cleared or clip is evicted", () => {
    expect(transcriptOptions(entries, tag)).toContainEqual({ group: tag.group, labels: [tag.label] });
    expect(filterTranscript([clip], entries, { tag, query: "" }).clips).toEqual([]);
    expect(filterTranscript([], flagged, { tag, query: "" }).entries.size).toBe(0);
    expect(filterTranscript([clip], entries, EMPTY_FILTER).clips).toEqual([clip]);
  });
});
