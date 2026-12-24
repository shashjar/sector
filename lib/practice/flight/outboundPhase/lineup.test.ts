import { describe, expect, it } from "vitest";
import { groundWeather } from "../ground";
import { practiceHold } from "../rampPhase";
import { recordedRamp } from "./bravo";
import { lineup } from "./lineup";
import { otherAircraft } from "./traffic";

function turn(at: number, speedMps = 4, eastM = 880) {
  const initial = { northM: at, eastM, speedMps, parkingBrake: false, headingTrueDeg: 0, pitchDeg: 0 };
  const c = { drive: .1, brake: 0, rudder: 0 };
  let t = lineup(initial, c, true);
  while (t?.turning && !t.limit) t = lineup(t.surface, c, true);
  while (t?.surface.speedMps && !t.limit) t = lineup(t.surface, { ...c, brake: 1, drive: 0 }, false);
  return t;
}

describe("The physical hold, line and prior departure", () => {
  it("replays the submitted ramp actions into a real, stationary Bravo checkpoint", () => {
    const replay = recordedRamp("example");
    let result = replay.next(), yields = 0;
    while (!result.done) { result = replay.next(); yields++; }
    const session = result.value;
    expect(yields).toBe(Math.floor(session.tick / 150));
    const w = session.world!;
    expect(practiceHold(w)).toBe("b");
    expect(session.status).toBe("paused");
    expect(w.airplane.systems.fuelL).toBeLessThan(79);
    expect(w.station.notes.at(-1)?.text).toContain("hold short 27");
    expect(w.track.aircraft.northM).toBeCloseTo(-69.81592654);
    expect(w.track.aircraft.speedMps).toBe(0);
    expect(w.station.ground.copies[0].reportId).toBe(1);
    expect(w.station.ground.ledger[0]).toMatchObject({ acknowledged: true, delivery: "received" });
  }, 30_000);

  it("accepts over 2 seconds of turn choices, never relocates the airplane", () => {
    for (let i = -110; i <= -60; ++i) {
      const at = i / 5;
      const t = turn(at);
      expect(t, "turn at " + at).toMatchObject({ aligned: true, limit: null });
      const { eastM, northM, headingTrueDeg } = t!.surface;
      // 158 whole intervals. Arc length = 20 π/2, then the 5 m stop.
      expect(eastM).toBeCloseTo(860 - (31.6 - 10 * Math.PI) - 5, 8);
      expect(northM).toBeCloseTo(at + 20, 8);
      expect(headingTrueDeg).toBe(270);
    }
    expect(turn(-27)?.limit).toMatch(/pavement/);
    expect(turn(-10)?.limit).toMatch(/pavement/);
    expect(turn(-20, 4.01)?.limit).toMatch(/4 m/);
  });

  it("allows ordinary slower turns, including partial last steps at the west heading", () => {
    // Each additional 30% power tick adds .02 m/s. After 5–10 seconds,
    // roll at 10% power to maintain the chosen speed through the turn.
    for (let tick = 100; tick <= 200; ++tick) {
      const speed = .02 * tick;
      for (const at of [-22, -19.9, -16, -12]) {
        const t = turn(at, speed);
        expect(t, "speed " + speed + ", y " + at).toMatchObject({ aligned: true, limit: null });
        expect(t?.surface.northM).toBeCloseTo(at + 20, 8);
        expect(t?.surface.headingTrueDeg).toBe(270);
      }
    }
  }, 20000);

  it("keeps both measured traffic shapes at the correct time, including a conservative contact on release", () => {
    const origin = 12000;
    let n = otherAircraft(origin, origin, groundWeather);
    for (let i = 1; i <= 5200; ++i) {
      n = otherAircraft(origin + i, origin, groundWeather, n);
      if (i === 760 || i === 1138) {
        expect(n.protected27).toBe(true);
        expect(n.targets.shapes[0].positionM).toEqual([864, -150, 0]);
        expect(n.targets.shapes[1].positionM[0]).toBeCloseTo(i === 760 ? 860 : 538.511);
      }
      if (i === 1138) expect(n.air?.groundMps[0]).toBeCloseTo(-34.02, 9);
      if (i >= 1140) expect(n.protected27 || n.protected18).toBe(false);
    }
    expect(n.departurePath).toBe(false);
  });
});
