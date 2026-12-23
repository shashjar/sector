import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { createTrafficFrames } from "@/components/scope/useTraffic";
import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry, TranscriptTurn } from "@/components/scope/useTranscripts";
import { normalizeAircraft } from "@/lib/adsb";
import { AircraftPanel } from "./AircraftPanel";

const aircraft = normalizeAircraft({
  hex: "ABC123", flight: "UAL123", r: "N123AB", t: "B738", alt_baro: 6700,
  track: 0, gs: 233, baro_rate: -500, squawk: "0234", lon: -122, lat: 37,
})!;
const clip: Transmission = {
  id: "one", mount: "ksfo_twr", receivedAt: 1000, durationSec: 3,
  audioUrl: "blob:one", replayOnly: false, candidates: null, reason: "silence",
};
const turn: TranscriptTurn = {
  speaker: "controller", callsign: "N123AB", aircraftId: aircraft.id,
  original: "Hold.", corrected: "N123AB, hold.", confidence: 1, instructions: [],
  match: "matched", runwayUnverified: false,
};

function render(
  target: typeof aircraft | null,
  transcripts = new Map<string, TranscriptEntry>(),
  position?: [number, number],
) {
  const traffic = createTrafficFrames();
  traffic.setView({ status: "ok", picture: { aircraft: target ? [target] : [], fetchedAt: Date.now() - 7400 } });
  traffic.select(aircraft.id);
  const contact = traffic.getSelection();
  if (contact && position) vi.spyOn(traffic, "getSelection").mockReturnValue({ ...contact, position });
  return renderToStaticMarkup(createElement(AircraftPanel, {
    selection: aircraft,
    mapRef: { current: null },
    traffic,
    transmissions: [clip, { ...clip, id: "two", receivedAt: 2000, audioUrl: "blob:two" }],
    transcripts,
    replay: { player: null, selectedId: null, speed: 1, setPracticing: vi.fn(), setSpeed: vi.fn(), seek: vi.fn(), playingId: "two", toggle: vi.fn() },
    onClose: vi.fn(),
  }));
}

it("shows the selected aircraft's live values, preserving a north track and squawk zeros", () => {
  const html = render(aircraft);
  for (const value of [
    "UAL123", "N123AB", "B738", "6,700 ft", "233 kt", "000°T", "-500 ft/min", "0234", "7s ago",
  ]) expect(html).toContain(value);
  expect(html).toContain("Estimated map position");
  expect(html).toContain("straight line");
  expect(html).toContain("No recent clips");
  expect(html).toContain('aria-label="Follow aircraft"');
});

it("distinguishes ground and zero speed from unknown values", () => {
  const html = render({ ...aircraft, onGround: true, trackDeg: null, groundSpeedKt: 0, verticalRateFpm: 0 });
  expect(html).toContain(">Ground<");
  expect(html).toContain(">0 kt<");
  expect(html).toContain(">0 ft/min<");
  expect(html).toContain(">—<");
  expect(html).not.toContain("000°");
  expect(html).toContain("Last reported position");
});

it("uses either changed coordinate, even when report age and motion data are identical", () => {
  const { lon, lat } = aircraft;
  expect(render(aircraft, undefined, [lon, lat])).toContain("Last reported position");
  expect(render(aircraft, undefined, [lon + 0.01, lat])).toContain("Estimated map position");
  expect(render(aircraft, undefined, [lon, lat + 0.01])).toContain("Estimated map position");
});

it.each([
  { groundSpeedKt: 0, trackDeg: 0, speed: "0 kt", track: "000°T" },
  { groundSpeedKt: null, trackDeg: 0, speed: "—", track: "000°T" },
  { groundSpeedKt: 233, trackDeg: null, speed: "233 kt", track: "—" },
])("keeps a reported point at speed $speed and track $track", ({ groundSpeedKt, trackDeg, speed, track }) => {
  const html = render({ ...aircraft, groundSpeedKt, trackDeg });
  expect(html).toContain("Last reported position");
  expect(html).not.toContain("Estimated map position");
  expect(html).toContain("7s ago");
  expect(html).toContain(`>${speed}<`);
  expect(html).toContain(`>${track}<`);
});

it("keeps only this address's verified turns in capture order, with a replay per retained clip even after loss", () => {
  const html = render(null, new Map([
    ["two", { status: "done", raw: "second", grounded: [
      { ...turn, callsign: "UAL123", corrected: "UAL123, continue." },
    ] }],
    ["evicted", { status: "done", raw: "gone", grounded: [{ ...turn, corrected: "Expired" }] }],
    ["one", { status: "done", raw: "first", grounded: [
      turn,
      { ...turn, speaker: "aircraft", corrected: "Holding." },
      { ...turn, aircraftId: "abc999", corrected: "Same registration, different target" },
      { ...turn, match: "low_confidence", corrected: "Uncertain" },
    ] }],
  ]));
  expect(html).toContain("No longer tracked");
  expect(html).not.toMatch(/Estimated map position|Last reported position|7s ago/);
  expect(html).not.toContain('aria-label="Follow aircraft"');
  expect(html).not.toContain("6,700 ft");
  expect(html).toMatch(/Tower.*N123AB, hold\..*Aircraft.*Holding\..*UAL123, continue\./);
  expect(html).not.toMatch(/Expired|different target|Uncertain/);
  expect(html.match(/aria-pressed=/g)).toHaveLength(2);
  expect(html).toContain('aria-pressed="true"');
});
