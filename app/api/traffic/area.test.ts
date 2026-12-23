import distance from "@turf/distance";
import { describe, expect, it } from "vitest";

import { sharedArea, withinArea } from "./area";

describe("shared traffic areas", () => {
  it("always covers the whole requested circle within the provider limit", () => {
    for (let lat = -90; lat <= 90; lat += 3.7) {
      for (let lon = -180; lon <= 180; lon += 7.3) {
        for (const radius of [1, 9, 15, 38, 79, 140, 249, 250]) {
          const area = { lat, lon, radius };
          const shared = sharedArea(area);
          const offset = distance([lon, lat], [shared.lon, shared.lat], { units: "nauticalmiles" });
          expect(offset + radius).toBeLessThanOrEqual(shared.radius + 1e-6);
          expect(shared.radius).toBeLessThanOrEqual(250);
          expect(Math.abs(shared.lon)).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  it("checks containment at the precision sent to the provider", () => {
    const area = { lat: 46.16874, lon: -88.43973, radius: 15 };
    const { lat, lon, radius } = sharedArea(area);
    const offset = distance([area.lon, area.lat], [Number(lon.toFixed(5)), Number(lat.toFixed(5))],
      { units: "nauticalmiles" });
    expect(offset + area.radius).toBeLessThanOrEqual(radius);
  });

  it("gives the same area to nearby views and separate areas to distant ones", () => {
    const view = sharedArea({ lat: 37.51313, lon: -122.25084, radius: 38 });
    expect(sharedArea({ lat: 37.53, lon: -122.27, radius: 42 })).toEqual(view);
    expect(sharedArea({ lat: 40.64, lon: -73.78, radius: 38 })).not.toEqual(view);
  });

  it("keeps the exact area when no shared circle can cover it", () => {
    const wide = { lat: 37.6, lon: -122.3, radius: 250 };
    const polar = { lat: 82, lon: 10, radius: 30 };
    expect(sharedArea(wide)).toBe(wide);
    expect(sharedArea(polar)).toBe(polar);
  });

  it("drops aircraft outside the request without changing the observation time", () => {
    const at = (id: string, lat: number, lon = 0) => ({
      id, callsign: id, registration: null, type: null, lat, lon, altitudeFt: null, onGround: false,
      groundSpeedKt: null, trackDeg: null, verticalRateFpm: null, squawk: null, positionAgeSec: 0,
    });
    const picture = { fetchedAt: 123, aircraft: [at("near", 0.4), at("far", 0.6)] };
    const kept = withinArea(picture, { lat: 0, lon: 0, radius: 30 });
    expect(kept).toEqual({ fetchedAt: 123, aircraft: [picture.aircraft[0]] });
    // Across the antimeridian the two sides are neighbors.
    expect(withinArea({ fetchedAt: 1, aircraft: [at("east", 0, -179.9)] }, { lat: 0, lon: 179.9, radius: 30 }).aircraft)
      .toHaveLength(1);
  });
});
