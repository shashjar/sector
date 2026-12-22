import { describe, expect, it } from "vitest";

import { normalizeAircraft } from "./adsb";
import { buildCandidateSet, type TunedField } from "./candidates";
import { findFeed } from "./feeds";

const tower = findFeed("ksfo_twr")!;
const ground = findFeed("ksfo_gnd")!;
const field: TunedField = {
  ident: "KSFO", position: [-122.37482, 37.61981],
  runways: [{ ident: "28L", headingTrue: 298 }],
  frequencies: [{ type: "TWR", description: "Tower", mhz: 120.5 }],
};
const clip = { mount: tower.mount, receivedAt: 50_000 };
const plane = normalizeAircraft({
  hex: "abc123", flight: "UAL123", lon: field.position[0], lat: field.position[1],
  alt_baro: 12000, seen_pos: 9.999,
})!;

describe("callsign snapshots", () => {
  it("applies the field radius, ceiling and 30-second position limit at clip receipt", () => {
    const picture = {
      fetchedAt: 30_000,
      aircraft: [
        plane,
        { ...plane, callsign: "UAL124", altitudeFt: 12001 },
        { ...plane, callsign: "UAL125", lat: plane.lat + 0.26 },
        { ...plane, callsign: "UAL126", positionAgeSec: 10, onGround: true },
        { ...plane, callsign: "UAL127", onGround: true, lat: plane.lat + 0.24 },
      ],
    };
    const first = buildCandidateSet(clip, tower, field, picture)!;
    const next = buildCandidateSet({ ...clip, receivedAt: 50_001 }, tower, field, picture)!;
    expect(next.callsigns).toEqual([]);
    expect(first.callsigns.map((target) => target.callsign)).toEqual(["UAL123", "UAL127"]);
  });

  it("rejects a late clip, an unresolved field and a previous airport's metadata", () => {
    const sql = findFeed("ksql_twr")!;
    const picture = { aircraft: [plane], fetchedAt: clip.receivedAt };
    expect(buildCandidateSet(clip, null, field, picture)).toBeNull();
    expect(buildCandidateSet(clip, tower, null, picture)).toBeNull();
    expect(buildCandidateSet(clip, ground, field, picture)).toBeNull();
    expect(buildCandidateSet({ ...clip, mount: sql.mount }, sql, field, picture)).toBeNull();
    const result = buildCandidateSet({ ...clip, mount: ground.mount }, ground, field, null);
    expect(result).toMatchObject({
      airport: "KSFO", facility: "KSFO Ground", callsigns: [],
      runways: [{ designator: "28L" }], frequencies: [{ role: "Tower", mhz: 120.5 }],
    });
  });
});
