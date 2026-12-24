import { PerspectiveCamera } from "three";
import { afterAll, describe as suite, expect, it } from "vitest";
import { forward, setCabinCamera, setCamera, viewport } from "@/lib/practice/flight/projection";
import type { Observation, Targets } from "@/lib/practice/flight/trafficView";
import { prepareWeather } from "@/lib/practice/flight/weather";
import { changing } from "@/lib/practice/flight/weather/fixtures";
import { clockPosition, describe } from "../outside/describe";
import { createShell } from "../outside/shell";
import { trafficText } from "./sightlines";

const shell = createShell();
afterAll(() => { shell.geometry.dispose(); shell.material.dispose(); });

function glance(east: number, yawDeg: number) {
  const cabin = new PerspectiveCamera(), camera = new PerspectiveCamera();
  const area = viewport(1280, 720);
  const weather = prepareWeather(changing);
  if (!weather.ok) throw new Error(weather.path);
  const look = { ...forward, yawDeg };
  const pose = { positionM: [east, -260, 0] as const, headingTrueDeg: 90, pitchDeg: 0, bankDeg: 0 };
  setCamera(camera, pose, look, area);
  setCabinCamera(cabin, look, area);
  return describe(weather.timeline[0], area, camera, cabin, shell, false, pose.headingTrueDeg);
}

suite("anonymous cues from this seat", () => {
  it("retains the nose reference around north and on both sides of the tail", () => {
    expect([359, -361, -45.1, -44.9, -90, 90, 179, -179, 30].map(clockPosition)).toEqual(
      [12, 12, 10, 11, 9, 3, 6, 6, 1].map(hour => hour + " o’clock"));
  });

  it("keeps markings hidden below the cowl or below the legibility threshold", () => {
    expect(glance(-95, 0)).not.toContain("stripes");
    expect(glance(-70, 0)).toContain("12 o’clock · yellow stripes");
    expect(glance(-66, 0)).not.toContain("stripes");
    expect(glance(-70, 0)).not.toMatch(/holding|18|27|Alpha|Runway/i);
  });

  it("withholds a building behind the hangar even when looking toward it", () => {
    expect(glance(-600, 40)).not.toContain("orange trim");
    expect(glance(-440, 40)).toMatch(/o’clock · a small building with orange trim/);
    expect(glance(-440, 40)).not.toMatch(/shed|hangar/i);
  });

  it("reads only apparent shapes and never announces bearings from blocked tracks", () => {
    const shape = { headingTrueDeg: 0, positionM: [0, 0, 0] as const };
    const targets: Targets = { tick: 10, shapes: [shape, shape] };
    const lost: Observation = { rangeM: 476, relativeDeg: -90, limit: "cabin", cue: null };
    const partial: Observation = { rangeM: 1727, relativeDeg: 32, limit: "partial", cue: "A small mark." };
    expect(trafficText({ targets, pair: [lost, partial] })).toBe("1 o’clock · A small mark.");
    expect(trafficText({ targets, pair: [lost, { ...lost, limit: "weather" }] })).toBe("No distinct aircraft shape in this view.");
    expect(trafficText(null)).toBe("Traffic view unavailable.");
  });
});
