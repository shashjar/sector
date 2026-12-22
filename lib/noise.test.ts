import { describe, expect, it } from "vitest";

import { createNoiseGuard, noiseProfile } from "./noise";

function sample(rate: number, seconds: number, varying = false) {
  let seed = 2345;
  const pcm = new Float32Array(Math.floor(rate * seconds));
  for (let i = 0; i < pcm.length; i++) {
    seed = (seed * 16807) % 2147483647;
    const gain = varying ? 1 + 0.9 * Math.sin(2 * Math.PI * i * 4 / rate) : 1;
    pcm[i] = (seed / 2147483647 - 0.5) * 0.075 * gain;
  }
  return pcm;
}

describe("local noise protection", () => {
  it.each([8000, 16000, 44100, 48000])("ignores quiet preroll and hang at %i Hz", (rate) => {
    const clip = new Float32Array(Math.floor(rate * 1.65));
    clip.set(sample(rate, 1), Math.round(rate * 0.3));
    expect(noiseProfile(clip, rate)).toBe("steady");
    clip.set(sample(rate, 1, true), Math.round(rate * 0.3));
    expect(noiseProfile(clip, rate)).toBe("varying");
    expect(noiseProfile(new Float32Array(rate), rate)).toBe("uncertain");
  });

  it("pauses after two full-length steady clips, tolerating an ambiguous burst until clear modulation", () => {
    const observe = createNoiseGuard();
    const carrier = sample(16000, 25);
    expect(observe(carrier, 16000, 25000, "max-length")).toBe(false);
    expect(observe(carrier, 16000, 49700, "max-length")).toBe(true);
    expect(observe(carrier, 16000, 74400, "max-length")).toBe(true);
    expect(observe(new Float32Array(100), 16000, 75500, "silence")).toBe(true);
    expect(observe(sample(16000, 2, true), 16000, 78500, "silence")).toBe(false);
    expect(observe(carrier, 16000, 103500, "max-length")).toBe(false);
  });

  it("does not assume a busy frequency is noise from clip length, rate or count", () => {
    const observe = createNoiseGuard();
    const busy = sample(8000, 25, true);
    const burst = sample(8000, 0.4);
    let time = 0;
    for (let i = 0; i < 12; i++) {
      expect(observe(busy, 8000, time += 25000, "max-length")).toBe(false);
    }
    for (let i = 0; i < 20; i++) {
      const clip = i % 3 === 0 ? sample(8000, 1, true) : burst;
      expect(observe(clip, 8000, time += 1600, "silence")).toBe(false);
    }
  });

  it("hears a short call over an open carrier, but ignores clicks and dropouts", () => {
    const observe = createNoiseGuard();
    const carrier = sample(8000, 25);
    expect(observe(carrier, 8000, 25000, "max-length")).toBe(false);
    expect(observe(carrier, 8000, 50000, "max-length")).toBe(true);
    carrier[1500] = 1;
    carrier.fill(0, 5000, 6400);
    expect(observe(carrier, 8000, 75000, "max-length")).toBe(true);
    carrier.set(sample(8000, 1, true).map((v) => v * 4), 16000);
    expect(observe(carrier, 8000, 100000, "max-length")).toBe(false);
  });

  it("recovers on short quiet speech or repeated gentler changes in level", () => {
    const observe = createNoiseGuard();
    const carrier = sample(8000, 25);
    const quiet = sample(8000, 0.26, true).map((v) => v * 0.07);
    const moderate = sample(8000, 1).map((v, i) => v * (1 + 0.32 * Math.sin(2 * Math.PI * i * 4 / 8000)));
    expect(observe(carrier, 8000, 25000, "max-length")).toBe(false);
    expect(observe(carrier, 8000, 50000, "max-length")).toBe(true);
    expect(observe(quiet, 8000, 51000, "silence")).toBe(false);
    expect(observe(carrier, 8000, 76000, "max-length")).toBe(false);
    expect(observe(carrier, 8000, 101000, "max-length")).toBe(true);
    expect(observe(moderate, 8000, 102000, "silence")).toBe(true);
    expect(observe(moderate, 8000, 103000, "silence")).toBe(false);
  });

  it("counts only nearby bursts and starts fresh for a new audio graph", () => {
    const observe = createNoiseGuard();
    const burst = sample(8000, 0.5);
    for (const t of [1000, 2000, 3000, 14000, 15000, 16000]) {
      expect(observe(burst, 8000, t, "silence")).toBe(false);
    }
    expect(observe(burst, 8000, 17000, "silence")).toBe(true);
    expect(createNoiseGuard()(burst, 8000, 18000, "silence")).toBe(false);
  });
});
