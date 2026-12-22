import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { SegmenterState, Transmission } from "@/components/scope/useSegmenter";
import type { TunerState } from "@/components/scope/useTuner";
import { findFeed } from "@/lib/feeds";
import { TunerBar } from "./TunerBar";

vi.mock("@/components/useNow", () => ({ useNow: () => 10_000_000 }));

function clip(ageSec: number, extra: Partial<Transmission> = {}): Transmission {
  return {
    id: String(ageSec), mount: findFeed("ksql_twr")!.mount, receivedAt: 10_000_000 - ageSec * 1000,
    durationSec: 2, audioUrl: "blob:clip", replayOnly: true, candidates: null, reason: "silence",
    ...extra,
  };
}

function render(transmissions: Transmission[], tuner: Partial<TunerState> = {}, capture: Partial<SegmenterState> = {}) {
  return renderToStaticMarkup(createElement(TunerBar, {
    onRecenter: vi.fn(),
    tuner: {
      feed: findFeed("ksql_twr")!, tunedAt: 1000, status: "live", worklet: null, duckGain: null, error: null,
      tune: vi.fn(), stop: vi.fn(), retry: vi.fn(), volume: { percent: 50, muted: true }, setVolume: vi.fn(),
      ...tuner,
    },
    segmenter: { transmissions, error: null, ...capture },
  }));
}

it.each([
  [-0.5, "just now"], [1, "just now"], [2, "2s ago"], [59, "59s ago"],
  [60, "1m ago"], [3599, "59m ago"], [3600, "1h ago"],
] as const)("estimates the last speech age at %s seconds, even during muted replay-only listening", (age, label) => {
  expect(render([clip(age)])).toContain("Possible speech " + label);
});

it("skips noisy clips, previous sessions and other feeds", () => {
  const ignored = [clip(4, { noisePaused: true }), clip(1, { mount: findFeed("ksfo_twr")!.mount })];
  expect(render([clip(120), clip(35), ...ignored], { status: "dropped" })).toContain("Possible speech 35s ago");
  expect(render([clip(120), ...ignored], { tunedAt: 9_940_000 })).toContain("No speech detected yet");
  expect(render(ignored, {}, { noisePaused: true })).toContain("Steady noise detected");
  expect(render([], {}, { error: "No worklet" })).toContain("Speech detection unavailable");
});

it("does not report silence before connecting or carry activity into the idle bar", () => {
  expect(render([], { status: "connecting" })).not.toContain("No speech detected");
  expect(render([clip(20)], { feed: null, tunedAt: null, status: "idle" })).not.toContain("Possible speech");
});
