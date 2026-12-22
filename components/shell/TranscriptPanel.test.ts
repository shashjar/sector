import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { TranscriptEntry } from "@/components/scope/useTranscripts";
import type { GroundedTransmission } from "@/lib/grounding";
import { TranscriptPanel } from "./TranscriptPanel";

const turn: GroundedTransmission = {
  speaker: "controller",
  original: "Three two lima, hold.",
  corrected: "N5432L, hold.",
  match: "matched",
  callsign: "N5432L",
  confidence: 0.9,
  instructions: [],
  runwayUnverified: false,
};

function renderClip(mount: string, entry: Partial<TranscriptEntry> = {}) {
  const clip = {
    id: "clip", mount, durationSec: 3, receivedAt: 0, audioUrl: "blob:clip",
    replayOnly: false, candidates: null, reason: "silence",
  } as const;
  return renderToStaticMarkup(createElement(TranscriptPanel, {
    tuner: {
      feed: null, worklet: null, duckGain: null, error: null, status: "idle", tunedAt: null,
      tune: vi.fn(), stop: vi.fn(), retry: vi.fn(),
      volume: { percent: 100, muted: false }, setVolume: vi.fn(),
    },
    onSelectAircraft: vi.fn(),
    onFlag: vi.fn(),
    onListenFirstChange: vi.fn(),
    replay: { player: null, selectedId: null, speed: 1, setPracticing: vi.fn(), setSpeed: vi.fn(), seek: vi.fn(), playingId: null, toggle: vi.fn() },
    segmenter: {
      transmissions: [clip],
      error: null,
    },
    transcripts: new Map<string, TranscriptEntry>([["clip", { status: "done", raw: turn.original, grounded: [turn], ...entry }]]),
    transcriptionMode: "enabled",
    onTranscribingChange: vi.fn(),
  }));
}

it.each([
  ["ksfo_gnd", "Ground"], ["ksfo_twr", "Tower"], ["koak", "Controller"], ["other", "Controller"],
])("labels a saved %s clip as %s after listening stops", (mount, label) => {
  expect(renderClip(mount)).toContain(`>${label}</span>`);
});

it("keeps the Aircraft label on a ground feed", () => {
  const html = renderClip("ksfo_gnd", { grounded: [{ ...turn, speaker: "aircraft" }] });
  expect(html).toContain(">Aircraft</span>");
});

it("shows raw text on a matching failure", () => {
  const html = renderClip("ksfo_twr", { grounded: undefined, error: "Traffic matching unavailable" });
  expect(html).toContain(turn.original);
  expect(html).toContain("Traffic matching unavailable");
});

it("flags withheld instruction values while preserving the original", () => {
  const html = renderClip("ksfo_twr", {
    grounded: [{ ...turn, corrected: null, instructionUnverified: true }],
  });
  expect(html).toContain("Unverified instruction details hidden");
  expect(html).toContain(turn.original);
  expect(html).not.toContain(turn.corrected);
});

it("explains an unmatched callsign in the card without speculating about equipment", () => {
  const html = renderClip("ksfo_twr", {
    grounded: [{ ...turn, match: "unmatched", callsign: null, corrected: null, matchReason: "no_candidates" }],
  });
  expect(html).toContain("No eligible callsigns");
  expect(html).not.toContain("ADS-B");
});

it.each([
  ["low_confidence", "Low confidence"], ["ambiguous", "Ambiguous callsign"], ["rejected", "Unmatched"],
] as const)("labels %s and displays the original words", (match, label) => {
  const html = renderClip("ksfo_twr", {
    grounded: [{
      ...turn, match, corrected: null, callsign: match === "low_confidence" ? turn.callsign : null,
      confidence: match === "low_confidence" ? 0.6 : 0,
    }],
  });
  expect(html).toContain(label);
  expect(html).toContain(turn.original);
  expect(html).not.toContain(turn.corrected);
  if (match !== "low_confidence") expect(html).not.toContain(turn.callsign);
});

it("shows the processing backlog and distinguishes skipped overflow clips", () => {
  const waiting = renderClip("ksfo_twr", { status: "queued" });
  expect(waiting).toContain("Transcription behind live audio · 1 queued");
  expect(waiting).toContain("Queued for transcription");
  const overflow = renderClip("ksfo_twr", { status: "overflow" });
  expect(overflow).toContain("Queue full · replay only");
  expect(overflow).not.toContain("behind live audio");
});

it("links a verified callsign only when the captured address is known", () => {
  const linked = { ...turn, aircraftId: "abc123" };
  const title = "Show N5432L on the map";
  expect(renderClip("ksfo_twr", { grounded: [linked] })).toContain(title);
  expect(renderClip("ksfo_twr")).not.toContain(title);
  expect(renderClip("ksfo_twr", { grounded: [{ ...linked, match: "low_confidence" }] })).not.toContain(title);
});
