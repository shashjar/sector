import { expect, it } from "vitest";
import { FEEDS, feedsFor, findFeed, isComChannel, receiverForChannel } from "./feeds";

it("keeps receiver IDs unambiguous for replay, links and recent choices", () => {
  const mounts = FEEDS.flatMap(feed => [feed.mount, ...(feed.backups ?? [])]);
  expect(new Set(mounts).size).toBe(mounts.length);
  for (const mount of mounts) expect(mount).toMatch(/^[a-z0-9_]+$/);
  for (const feed of FEEDS) {
    expect(findFeed(feed.mount)).toBe(feed);
    for (const backup of feed.backups ?? []) expect(findFeed(backup)).toBe(feed);
    expect(feed.mhz.every(isComChannel), feed.label).toBe(true);
    expect(new Set(feed.mhz).size).toBe(feed.mhz.length);
    expect(feedsFor(feed.airport).filter(f => f.positions === feed.positions)).toHaveLength(1);
  }
});

it("offers Boston tower, ground and ATIS first, then favors dedicated frequencies over scanners", () => {
  const boston = feedsFor("KBOS");
  expect(boston.slice(0, 3).map(f => f.mount)).toEqual(["kbos1_twr", "kbos1_gnd_121900", "kbos1_atis"]);
  expect(receiverForChannel(boston, 132.225)?.mount).toBe("kbos1_twr_132225");
  expect(receiverForChannel(boston, 128.8)?.mount).toBe("kbos1_twr_128800");
  expect(receiverForChannel(boston, 121.75)).toBeUndefined();
  expect(receiverForChannel(boston, 135)?.positions).toBe("ATIS");
});

it("lists three nearby GA fields and avoids recommending a known offline Hanscom tower", () => {
  for (const id of ["KASH", "KLWM"]) {
    expect(feedsFor(id).slice(0, 3).map(f => f.positions)).toEqual(["Tower", "Ground", "ATIS"]);
  }
  const bedford = feedsFor("KBED");
  expect(bedford[0].mount).toBe("kbed_murp_atis2");
  expect(bedford.find(f => f.positions === "Tower")?.down).toBe(true);
  expect(receiverForChannel(bedford, 118.5)).toBeUndefined();
});

it("uses the San Francisco scanner for tower, a dedicated ground receiver and no stale ATIS shortcut", () => {
  const sfo = feedsFor("KSFO");
  expect(sfo[0].mount).toBe("ksfo_twr2");
  expect(receiverForChannel(sfo, 120.5)?.mount).toBe("ksfo_gnd_twr");
  expect(receiverForChannel(sfo, 121.8)?.mount).toBe("ksfo_gnd");
  expect(receiverForChannel(sfo, 118.85)).toBeUndefined();
  expect(receiverForChannel(feedsFor("KSQL"), 118.025)?.mount).toBe("ksql_gnd");
});
