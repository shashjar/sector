import { setMaxListeners } from "node:events";
import { afterAll, describe, expect, it, vi } from "vitest";

import { watchTraffic } from "@/components/scope/useTraffic";

// Opt-in simulation, not a pass/fail check. Real browser polling and the real
// route run against a synthetic provider on a fake clock. See
// docs/experiments/traffic-sharing.md. Run with SECTOR_TRAFFIC_SIM=1.
const fields = [[37.51, -122.25], [40.64, -73.78], [33.94, -118.41]];
type Place = (index: number, random: () => number) => [lat: number, lon: number, radius: number];
const near = (field: number[], random: () => number): [number, number, number] =>
  [field[0] + (random() - 0.5) * 0.33, field[1] + (random() - 0.5) * 0.42, Math.round(25 + random() * 30)];
const places: Record<string, Place> = {
  "spread out": (index) => [30 + index, -100, 30],
  "same airport": (_, random) => [fields[0][0], fields[0][1], Math.round(25 + random() * 30)],
  "one metro": (_, random) => near(fields[0], random),
  "three metros": (index, random) => near(fields[index % 3], random),
};
const cases = Object.keys(places).flatMap((place) => [1, 5, 10, 20].map((viewers) => ({ place, viewers })));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const WARMUP_SEC = 30;
const SAMPLE_SEC = 600;

describe.runIf(process.env.SECTOR_TRAFFIC_SIM === "1")("traffic sharing simulation", () => {
  const rows: string[] = [];
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    process.stdout.write(rows.join("\n") + "\n");
  });

  it.each(cases)("$place, $viewers viewers", async ({ place, viewers }) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const page = Object.assign(new EventTarget(), { hidden: false });
    setMaxListeners(viewers, page);
    vi.stubGlobal("document", page);
    let provider = 0, requests = 0, refused = 0, unseen = 0, slowest = 0, worst = 0;
    const ages: number[] = [];
    for (const seed of [1, 2, 3]) {
      let state = seed;
      const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
      vi.resetModules();
      // Reinstall both clocks per seed. Clearing timers and rewinding Date
      // alone can leave performance.now() negative on later runs.
      vi.useFakeTimers({ now: 1.8e12 });
      const priorRequests = requests;
      const { GET } = await import("./route");
      vi.stubGlobal("fetch", async (url: string) => {
        if (url.startsWith("https://")) {
          provider++;
          await wait(200 + random() * 400);
          return Response.json({ ac: [] });
        }
        requests++;
        const sentAt = Date.now();
        await wait(20 + random() * 60);
        const response = await GET(new Request("http://localhost" + url));
        if (response.status === 429) refused++;
        await wait(20 + random() * 60);
        slowest = Math.max(slowest, Date.now() - sentAt);
        return response;
      });
      const latest: number[] = [];
      const watchers: ReturnType<typeof watchTraffic>[] = [];
      for (let index = 0; index < viewers; index++) {
        const [lat, lon, radius] = places[place](index, random);
        const map = {
          getCenter: () => ({ lng: lon, lat }),
          getBounds: () => ({ getEast: () => lon, getNorth: () => lat + radius / 60.05 }),
          on() {}, off() {},
        } as unknown as Parameters<typeof watchTraffic>[0];
        setTimeout(() => watchers.push(watchTraffic(map, ({ picture }) => {
          if (picture) latest[index] = picture.fetchedAt;
        })), random() * 5000);
      }
      await vi.advanceTimersByTimeAsync(WARMUP_SEC * 1000);
      const totals = Array(viewers).fill(0), counts = Array(viewers).fill(0);
      for (let second = 0; second < SAMPLE_SEC; second++) {
        await vi.advanceTimersByTimeAsync(1000);
        for (let index = 0; index < viewers; index++) {
          if (!latest[index]) { unseen++; continue; }
          const age = (Date.now() - latest[index]) / 1000;
          ages.push(age); totals[index] += age; counts[index]++;
        }
      }
      watchers.forEach((watcher) => watcher.stop());
      vi.useRealTimers();
      expect(requests, "each seed must exercise polling").toBeGreaterThan(priorRequests);
      worst = Math.max(worst, ...totals.map((total, index) => counts[index] ? total / counts[index] : Infinity));
    }
    ages.sort((a, b) => a - b);
    const mean = ages.reduce((sum, age) => sum + age, 0) / ages.length;
    rows.push(`| ${place} | ${viewers} | ${Math.round(100 * refused / requests)}% | ` +
      `${Math.round(provider / 3 / (WARMUP_SEC + SAMPLE_SEC) * 3600)} | ${mean.toFixed(1)} s | ` +
      `${ages[Math.floor(ages.length * 0.95)].toFixed(1)} s | ${worst === Infinity ? "never" : worst.toFixed(1) + " s"} | ` +
      `${Math.round(100 * unseen / (3 * SAMPLE_SEC * viewers))}% | ${(slowest / 1000).toFixed(1)} s |`);
  }, 120_000);
});
