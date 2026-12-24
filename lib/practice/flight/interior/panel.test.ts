import { describe, expect, it } from "vitest";
import { changeCom } from "../com";
import { instrumentLayout, panelSample, panelY, readInstrument, stackLayout } from "./panel";

describe("Trainer A seated panel", () => {
  const approach = panelSample("approach");
  const ready = panelSample("ready");

  it("keeps 18 distinct openings on the same raked sheet, with clear space around each rim", () => {
    const apertures = [...instrumentLayout, ...stackLayout].map(part => {
      const y = panelY(part.u);
      expect(y * Math.cos(Math.atan(0.2)) + 1.1).toBeCloseTo(part.u, 8);
      const size = "diameter" in part ? part.diameter + (part.id === "compass" ? 0.008 : 0.010) : null;
      return {
        id: part.id, x: part.r, y,
        w: "width" in part ? part.width : size!,
        h: "height" in part ? part.height : size!,
      };
    });
    expect(new Set(apertures.map(a => a.id)).size).toBe(18);
    for (const [index, a] of apertures.entries()) {
      for (const b of apertures.slice(index + 1)) {
        const dx = Math.abs(a.x - b.x) - (a.w + b.w) / 2;
        const dy = Math.abs(a.y - b.y) - (a.h + b.h) / 2;
        expect(Math.max(dx, dy), a.id + " / " + b.id).toBeGreaterThan(0);
      }
    }
  });

  it("indicates airspeed in knots and static altitude MSL, including the edge of each scale", () => {
    expect(readInstrument("airspeed", approach)).toBe("62 kt");
    expect(readInstrument("altitude", approach)).toBe("297 ft MSL · 29.92 inHg");
    expect(readInstrument("vertical", approach)).toBe("-330 ft/min");
    const low = 10 * 3600 / 1852;
    for (const airspeedKt of [null, 0, low - 0.001, 120.01]) {
      expect(readInstrument("airspeed", { ...ready, airspeedKt })).toBe("Off scale");
    }
    expect(readInstrument("airspeed", { ...ready, airspeedKt: low })).toBe("19 kt");
    expect(readInstrument("airspeed", { ...ready, airspeedKt: 120 })).toBe("120 kt");
    for (const sign of [-1, 1]) {
      const verticalFpm = sign * 2000;
      expect(readInstrument("vertical", { ...ready, verticalFpm })).toBe(verticalFpm + " ft/min");
      expect(readInstrument("vertical", { ...ready, verticalFpm: verticalFpm + sign })).toBe("Off scale");
    }
    // At tick 40 of the go-around the aircraft has already begun to climb.
    expect(readInstrument("vertical", { ...approach, verticalFpm: -241.5 })).toBe("-241 ft/min");
  });

  it("keeps pitch, bank, turn rate, ball, heading and independent compass separate", () => {
    const turn = { ...approach, pitchDeg: -4, bankDeg: 20, turnRateDegPerSec: 3, ball: -0.4, headingMagDeg: 359.8 };
    expect(readInstrument("attitude", turn)).toBe("4.0° nose down, 20.0° right bank");
    expect(readInstrument("heading", turn)).toBe("000° magnetic");
    expect(readInstrument("compass", turn)).toBe("267° magnetic");
    expect(readInstrument("turn", turn)).toBe("3.0°/s right, ball left");
    expect(readInstrument("flaps", turn)).toBe("20°");
  });

  it("loses electrically supplied readings while retaining mechanical indications and positions", () => {
    const off = panelSample("cold");
    expect(readInstrument("altitude", off)).toContain("100 ft MSL");
    expect(readInstrument("vertical", off)).toBe("0 ft/min");
    expect(readInstrument("compass", off)).toBe("087° magnetic");
    expect(readInstrument("rpm", off)).toBe("0 rpm");
    expect(readInstrument("oil", off)).toBe("0 psi");
    for (const id of ["attitude", "heading", "turn", "flaps", "fuel", "volts"] as const) {
      expect(readInstrument(id, off)).toBe("Indication unavailable");
    }
    expect(readInstrument("volts", { ...ready, volts: 24, alternatorWarning: true })).toBe("24 V · alternator warning");
    expect(readInstrument("transponder", off)).toBe("STBY · Dark");
    expect(readInstrument("cdi", { ...off, deviation: 0 })).toBe("Flagged · no guidance");
    for (const id of ["navigator", "com1", "com2"] as const) expect(readInstrument(id, off)).toBe("Dark");
  });

  it("distinguishes the MIC receiver from both MON latches and actual reception", () => {
    expect(readInstrument("audio", approach)).toBe("MIC 2 · 35% · monitoring COM 2 · MON off");
    const com = changeCom(approach.com, { kind: "monitor", com: 1, on: true });
    expect(readInstrument("audio", { ...approach, com })).toContain("monitoring COM 1 and 2 · MON 1");
    expect(readInstrument("audio", { ...approach, com: changeCom(com, { kind: "volume", volume: 0 }) }))
      .toBe("MIC 2 · 0% · no reception · MON 1");
    expect(readInstrument("com1", approach)).toContain("121.700 active, 121.400 standby MHz");
    expect(readInstrument("com2", approach)).toBe("119.850 active, 124.600 standby MHz");
  });

  it("reads the visible fix while excluding stale values on a dark or unsupported source", () => {
    const gps = {
      ...approach, source: "GPS" as const, leg: 0, loaded: ["DAM", "QUARRY"], draft: ["BRIDGE"],
      gpsDistanceNm: 2.54951, gpsBearingMagDeg: 75.69, deviation: .46424,
    };
    expect(readInstrument("navigator", gps)).toBe(
      "CDI · GPS · Valid · Active leg 1 · DAM → QUARRY · 2.55 NM to QUARRY · Bearing 076° magnetic · Draft BRIDGE · Loaded DAM → QUARRY");
    expect(readInstrument("cdi", gps)).toBe("GPS · 46% right");
    const ended = { ...gps, gpsPassed: true, deviation: null };
    expect(readInstrument("navigator", ended)).toContain("No guidance · Ended leg 1 · DAM → QUARRY");
    expect(readInstrument("navigator", { ...ended, source: "NAV", deviation: 0 }))
      .toContain("CDI · NAV · Valid · Ended leg 1 · DAM → QUARRY");
    for (const change of [
      { source: "NAV" as const }, { loaded: ["DAM", "BRIDGE"] }, { leg: null },
      { gpsPassed: true, deviation: null }, { deviation: null }, { gpsDistanceNm: 0 },
      { gpsDistanceNm: Infinity }, { gpsBearingMagDeg: NaN }, { com: panelSample("cold").com },
    ]) expect(readInstrument("navigator", { ...gps, ...change })).not.toMatch(/NM|Bearing/);
  });

  it("displays only supplied navigation, pending digits and committed code", () => {
    const route = { ...approach, draft: ["A", "C"], loaded: ["A", "B"], leg: 0, source: "GPS" as const };
    expect(readInstrument("navigator", route)).toBe(
      "CDI · GPS · Flagged · No guidance · Active leg 1 · A → B · Draft A → C · Loaded A → B");
    expect(readInstrument("cdi", route)).toBe("GPS · invalid");
    expect(readInstrument("cdi", { ...route, deviation: -0.25 })).toBe("GPS · 25% left");
    expect(readInstrument("cdi", { ...route, deviation: 0 })).toBe("GPS · centered");
    const entry = { ...route, xpdr: { ...route.xpdr, pending: "46" } };
    expect(readInstrument("transponder", entry)).toBe("ALT · 1200 · entry 46");
  });
});
