import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { FEEDS } from "@/lib/feeds";

let data: string | null;
const storage = {
  getItem: () => data,
  setItem: (_key: string, value: string) => { data = value; },
  removeItem: () => { data = null; },
};

beforeEach(() => {
  vi.resetModules();
  data = null;
  vi.stubGlobal("window", { localStorage: storage });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

test("only the last six distinct receiver IDs persist, newest first", async () => {
  const { rememberReceiver } = await import("./savedAirports");
  for (const feed of FEEDS.slice(0, 8)) rememberReceiver(feed);
  rememberReceiver(FEEDS[4]);
  rememberReceiver({ ...FEEDS[0], mount: "unknown" });
  expect(JSON.parse(data!)).toEqual({
    favorites: [],
    recent: [4, 7, 6, 5, 3, 2].map((i) => FEEDS[i].mount),
  });
});

test("clearing recent receivers preserves favorites, removing the last entry deletes the storage key", async () => {
  const { rememberReceiver, toggleFavorite, clearRecent } = await import("./savedAirports");
  toggleFavorite("KSQL");
  toggleFavorite("01FL");
  rememberReceiver(FEEDS[1]);
  clearRecent();
  expect(JSON.parse(data!)).toEqual({ favorites: ["01FL", "KSQL"], recent: [] });
  toggleFavorite("KSQL");
  toggleFavorite("01FL");
  expect(data).toBeNull();
});

test("discard malformed and discontinued entries when the saved list is edited", async () => {
  data = JSON.stringify({ favorites: [42, "KSFO", "KSFO", " "], recent: ["old", null, "ksql_twr", "ksql_twr"] });
  const { toggleFavorite } = await import("./savedAirports");
  toggleFavorite("KSQL");
  expect(JSON.parse(data!)).toEqual({ favorites: ["KSQL", "KSFO"], recent: ["ksql_twr"] });
});

test("an older tower ID and its replacement become one recent choice", async () => {
  data = JSON.stringify({ favorites: [], recent: ["klax_twr", "ksql_twr", "khhr1_klax_twr"] });
  const { toggleFavorite } = await import("./savedAirports");
  toggleFavorite("KLAX");
  expect(JSON.parse(data!).recent).toEqual(["khhr1_klax_twr", "ksql_twr"]);
});

test("when storage is blocked, later changes retain choices from this session", async () => {
  vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
  const { toggleFavorite, rememberReceiver } = await import("./savedAirports");
  toggleFavorite("KSQL");
  rememberReceiver(FEEDS[0]);
  vi.stubGlobal("window", { localStorage: storage });
  toggleFavorite("KSFO");
  expect(JSON.parse(data!)).toEqual({ favorites: ["KSFO", "KSQL"], recent: [FEEDS[0].mount] });
});
