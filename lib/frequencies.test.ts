import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { primary, upcoming } from "./nasr";
import type { Frequency } from "./airspace";
import { buildCandidateSet } from "./candidates";
import { findFeed, isAirbandFrequency, isComChannel, isPublishedFrequency } from "./feeds";

describe.each([primary, upcoming])("FAA airport frequencies · $base", ({ base, frequencies }) => {
  const data: Record<string, Frequency[]> = JSON.parse(readFileSync(`public${base}/frequencies.json`, "utf8"));

  function channels(ident: string, type: string) {
    return data[ident].filter(isPublishedFrequency).filter((f) => f.type === type).map((f) => f.mhz);
  }

  it("ships the published number of usable channels without duplicate assignments", () => {
    expect(Object.keys(data)).toHaveLength(frequencies.counts.airports);
    const all = Object.values(data).flat();
    expect(all).toHaveLength(frequencies.counts.frequencies);
    expect(all.every(isPublishedFrequency)).toBe(true);
    expect(Object.values(data).every(rows =>
      new Set(rows.map(row => row.type + row.mhz)).size === rows.length,
    )).toBe(true);
  });

  it("preserves NAV broadcasts and distinguishes military ATIS from civil COM", () => {
    expect(channels("KSFO", "ATIS")).toEqual([118.85, 113.7, 115.8]);
    expect(channels("KJFK", "ATIS")).toEqual([128.725, 115.4, 117.7]);
    expect(data.KJFK).toContainEqual({ type: "ATIS", mhz: 117.7, description: "D-ATIS · NAV · ARR-NE" });
    expect(channels("KMZZ", "AWOS")).toContain(108.6);
    expect(channels("KDMA", "ATIS")).toContain(270.1);
    expect(channels("KFBG", "ATIS")).toContain(139.25);
  });

  it("keeps different assignments on one channel and uses the updated San Carlos ground frequency", () => {
    expect(channels("KSQL", "TWR")).toEqual([119]);
    expect(channels("KSQL", "CTAF")).toEqual([119]);
    expect(channels("KSQL", "GND")).toEqual([118.025]);
    expect(channels("KSQL", "APP")).toContain(133.95);
    expect(channels("KSQL", "DEP")).toContain(135.65);
  });

  it("sends only COM channels to grounding", () => {
    const feed = findFeed("ksfo_twr")!;
    const set = buildCandidateSet({ mount: feed.mount, receivedAt: 0 }, feed, {
      ident: "KSFO", position: [-122.375, 37.619], runways: [],
      frequencies: [...data.KSFO, ...data.KDMA, ...data.KFBG],
    }, null)!;
    expect(set.frequencies).toContainEqual({ role: "D-ATIS", mhz: 118.85 });
    expect(set.frequencies.every((f) => isComChannel(f.mhz))).toBe(true);
  });

  it("enforces US channel spacing and limits broadcast exceptions to the right services", () => {
    expect(isComChannel(118)).toBe(true);
    expect(isComChannel(136.975)).toBe(true);
    expect(isAirbandFrequency(137)).toBe(false);
    for (const [type, mhz] of [
      ["TWR", 113.7], ["GND", 270.1], ["ATIS", 27.01], ["ATIS", 117.975],
      ["ATIS", 108.025], ["ATIS", 137], ["AWOS", 121.07], ["APP", NaN],
    ] as const) {
      expect(isPublishedFrequency({ type, mhz, description: type })).toBe(false);
    }
  });
});
