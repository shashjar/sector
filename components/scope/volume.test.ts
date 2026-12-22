import { afterEach, expect, it, vi } from "vitest";

import { liveLevel, readVolume, saveVolume } from "./volume";

afterEach(() => vi.unstubAllGlobals());

it("keeps mute and the previous listening level separate", () => {
  const localStorage = new Map();
  vi.stubGlobal("window", {
    localStorage: { getItem: localStorage.get.bind(localStorage), setItem: localStorage.set.bind(localStorage) },
  });
  saveVolume({ percent: 37, muted: true });
  expect(liveLevel(readVolume())).toBe(0);
  expect(liveLevel({ ...readVolume(), muted: false })).toBe(0.37);
});

it("works without browser storage", () => {
  const fallback = { percent: 100, muted: false };
  expect(readVolume()).toEqual(fallback);
  vi.stubGlobal("window", { get localStorage() { throw new Error("Access denied"); } });
  expect(readVolume()).toEqual(fallback);
  expect(() => saveVolume(fallback)).not.toThrow();
});

it.each(["{", "null", '{"percent":0,"muted":false}', '{"percent":101,"muted":true}', '{"percent":25}'])(
  "discards a damaged preference %s", (raw) => {
    vi.stubGlobal("window", { localStorage: { getItem: () => raw } });
    expect(readVolume()).toEqual({ percent: 100, muted: false });
  },
);
