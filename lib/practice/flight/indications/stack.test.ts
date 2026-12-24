import { describe, expect, it } from "vitest";
import { mhz } from "../../avionics";
import { receiveCom, routeCom, startCom } from "../com";
import { calm } from "../dynamics/bench";
import { field, type Point } from "../fixtures/localLesson";
import { gpsFix, readInstrument } from "../interior/panel";
import { runningSystems, stepSystems } from "../systems";
import {
  changeInstruments, instrumentSeat, parseNav, stackControls, startIndications, stepIndications,
  type DialId, type Indications, type InstrumentCommand, type KeyId, type NavSignal,
} from ".";

const { dam, quarry } = field.landmarks;
const mid: Point = [-10186, -9260];
const signal: NavSignal = { course: "dam-quarry", channelKHz: 111500, usable: true };
const systems = runningSystems();
const at = ([eastM, northM]: Point = mid, navSignal: NavSignal | null = signal) => ({
  tick: 0, systems, weather: calm, navSignal, motion: {
    kind: "surface" as const, eastM, northM, headingTrueDeg: 0, pitchDeg: 0, speedMps: 0, curvatureRadPerM: 0,
  },
});
const turn = (id: DialId, direction: -1 | 1 = 1) => ({ kind: "turn", id, direction } as const);
const press = (id: KeyId) => ({ kind: "press", id } as const);
const apply = (s: Indications, ...actions: InstrumentCommand[]) => actions.reduce(changeInstruments, s);
const read = (s: Indications) => instrumentSeat(s).readings;
const start = startIndications(at(), startCom("cruise"));
const swap = press("nav-transfer"), toggle = press("navigator-src");
const add = press("navigator-add"), load = press("navigator-load"), activate = press("navigator-act");
const next = turn("navigator-inner"), cursor = turn("navigator-outer");

describe("the active simulated GPS leg", () => {
  const active = apply(start, add, next, add, load, activate, toggle);
  const move = (from: Indications, point: Point, power = systems) =>
    stepIndications(from, { ...at(point), systems: power, tick: from.tick + 1 });
  const blank = { gpsDistanceNm: null, gpsBearingMagDeg: null };

  it("separates magnetic bearing to the fix from the signed course error", () => {
    // QUARRY is 5 NM east and 2 NM north of DAM. Compare to independently
    // computed right triangles, shifting each axis at the midpoint.
    const [x, y] = mid;
    for (const [point, range, bearing, needle] of [
      [dam, 5.38516481, 65.19859051, 0],
      [mid, 2.69258240, 65.19859051, 0],
      [[x, y + 926], 2.54950976, 75.69006753, .46423835],
      [[x, y - 926], 2.91547595, 56.03624347, -.46423835],
      [[x + 926, y], 2.23606798, 60.43494882, -.18569534],
      [[x - 926, y], 3.16227766, 68.56505118, .18569534],
      [[quarry[0] + 370.4, quarry[1] - 2778], 1.51327460, 349.40535663, -1],
    ] as const) {
      const p = read(move(active, point));
      expect(p.gpsDistanceNm).toBeCloseTo(range, 6);
      expect(p.gpsBearingMagDeg).toBeCloseTo(bearing, 6);
      expect(p.deviation).toBeCloseTo(needle, 6);
    }
    expect(gpsFix(read(move(active, [quarry[0] - 92.6, quarry[1] - 1852])))).toEqual({
      to: "QUARRY", bearing: "000°", distance: "1.00 NM",
    });
    expect(gpsFix(read(move(active, [quarry[0] - 5, quarry[1] - 2])))).toEqual({
      to: "QUARRY", bearing: "065°", distance: "<0.01 NM",
    });
  });

  it("never borrows guidance from an uncommitted draft, signal, or previous leg", () => {
    const loaded = apply(start, toggle, add, next, add, load);
    expect(read(loaded)).toMatchObject({ ...blank, leg: null, deviation: null });
    const editing = apply(active, cursor, next, add);
    expect(gpsFix(read(editing))).toEqual(gpsFix(read(active)));
    const changed = apply(editing, load);
    expect(read(changed)).toMatchObject({ ...blank, leg: null, deviation: null });
    expect(read(apply(changed, activate))).toMatchObject({ ...blank, leg: null });
    expect(read(apply(changed, cursor, activate))).toMatchObject({ leg: 1, deviation: 0 });
    const tuned = apply(active, swap, toggle);
    expect(read(tuned)).toMatchObject({ ...blank, source: "NAV", leg: 0, deviation: 0 });
    expect(read(apply(tuned, swap))).toMatchObject({ ...blank, deviation: null });
    expect(read(move(active, [dam[0] - 1, dam[1]]))).toMatchObject({ ...blank, deviation: null, gpsPassed: false });
    const reentered = move(move(active, [dam[0] - 1, dam[1]]), dam);
    expect(gpsFix(read(reentered))?.distance).toBe("5.39 NM");
    // Loading a different route has already removed the old activation.
    // A selector pointing at this leg is not itself authority to fly it.
    const inactive = move(apply(changed, cursor), quarry);
    const entering = move(apply(inactive, activate), mid);
    expect(read(entering)).toMatchObject({ gpsPassed: false, leg: 1, deviation: 0 });
  });

  it("latches only actual passage and requires a new in-range activation, even across source changes", () => {
    const end = move(active, quarry);
    expect(read(end)).toMatchObject({ ...blank, deviation: null, gpsPassed: true, leg: 0 });
    // Neither an out-of-range key press nor reloading identical data
    // revives an ended leg on the return. A valid NAV signal stays separate.
    const returning = move(apply(end, activate, load, swap, toggle), mid);
    expect(read(returning)).toMatchObject({ ...blank, source: "NAV", deviation: 0, gpsPassed: true });
    const back = apply(returning, toggle);
    expect(read(back)).toMatchObject({ ...blank, deviation: null, gpsPassed: true });
    expect(read(apply(back, activate))).toMatchObject({ deviation: 0, gpsPassed: false });
    const away = move(apply(active, toggle), [quarry[0] + 1, quarry[1]]);
    expect(read(apply(move(away, mid), toggle))).toMatchObject({ ...blank, gpsPassed: true });
    const earlier = move(move(start, quarry), mid);
    expect(read(apply(earlier, add, next, add, load, activate, toggle))).toMatchObject({ gpsPassed: false, deviation: 0 });
    const parked = apply(startIndications(at([0, 0])), add, next, add, load, activate, toggle);
    expect(read(move(parked, mid))).toMatchObject({ gpsPassed: false, deviation: 0 });
  });

  it("cannot rearm the same physical course by activating a repeated leg beyond QUARRY", () => {
    const repeat = apply(start, add, next, add, next, next, add, next, add, load, activate, toggle);
    expect(read(repeat)).toMatchObject({ loaded: ["DAM", "QUARRY", "DAM", "QUARRY"], leg: 0, deviation: 0 });
    const ended = move(repeat, [quarry[0] + 1, quarry[1]]);
    const third = apply(ended, cursor, cursor, activate);
    expect(read(third)).toMatchObject({ leg: 2, ...blank, gpsPassed: true, deviation: null });
    const returned = move(third, mid);
    expect(read(returned)).toMatchObject({ leg: 2, ...blank, gpsPassed: true, deviation: null });
    // The unsupported return leg cannot reactivate the third leg by proxy.
    const previous = turn("navigator-outer", -1);
    const rejected = apply(returned, previous, activate);
    expect(read(rejected)).toMatchObject({ leg: 2, ...blank, gpsPassed: true, deviation: null });
    const first = apply(rejected, previous, activate);
    expect(read(first)).toMatchObject({ leg: 0, gpsPassed: false, deviation: 0 });
    expect(gpsFix(read(first))?.distance).toBe("2.69 NM");
  });

  it("retains passage across a different load, loss of power, NAV selection and an early ACT", () => {
    const ended = move(active, quarry);
    const reload = apply(ended, cursor, next, add, load);
    expect(read(reload)).toMatchObject({ loaded: ["BRIDGE", "DAM", "QUARRY"], leg: null, ...blank });
    const off = stepSystems(systems, { avionics: false }).state;
    let paused = move(apply(reload, swap, toggle), mid, off);
    expect(read(paused)).toMatchObject({ leg: null, ...blank, gpsPassed: false });
    for (let i = 0; i < 20; i++) paused = move(apply(paused, activate), [dam[0] - 1, dam[1]]);
    const early = apply(paused, turn("navigator-outer", -1), activate);
    const returning = move(early, dam);
    expect(read(returning)).toMatchObject({ leg: 1, ...blank, source: "NAV", deviation: 0 });
    const gps = apply(returning, toggle);
    expect(read(gps)).toMatchObject({ ...blank, gpsPassed: true, deviation: null });
    expect(gpsFix(read(apply(gps, activate)))?.distance).toBe("5.39 NM");
  });

  it("cannot queue an activation through a power interruption", () => {
    const off = stepSystems(systems, { avionics: false }).state;
    let s = move(move(active, quarry), mid, off);
    for (let i = 0; i < 20; i++) {
      expect(changeInstruments(s, activate)).toBe(s);
      s = move(s, mid);
    }
    expect(read(s)).toMatchObject({ leg: 0, ...blank, gpsPassed: true, deviation: null });
    // Power reset the cursor to the draft. ACT there cannot rearm either.
    expect(changeInstruments(s, activate)).toBe(s);
    const confirmed = apply(s, turn("navigator-outer", -1), activate);
    expect(gpsFix(read(confirmed))?.distance).toBe("2.69 NM");
  });

  it("suppresses dark and starting data and cannot restore stale values on recovery", () => {
    const off = stepSystems(systems, { avionics: false }).state;
    for (const point of [dam, quarry]) {
      let s = move(active, point, off);
      for (let i = 0; i < 20; i++) {
        const seat = instrumentSeat(s);
        expect(seat.avionics).toBe(i === 0 ? "off" : "starting");
        expect(seat.readings).toMatchObject({ ...blank, gpsPassed: false, leg: null, deviation: null });
        expect(readInstrument("navigator", { ...read(active), com: seat.readings.com, altitudeFtMsl: 0 })).toBe("Dark");
        s = move(s, mid);
      }
      if (point === quarry) expect(read(s)).toMatchObject({ ...blank, gpsPassed: true });
      else expect(gpsFix(read(s))?.distance).toBe("2.69 NM");
    }
  });
});

describe("independent controls and display power", () => {
  it("retains the same dark display references across otherwise unchanged ticks", () => {
    const isolated = { ...at(), systems: stepSystems(systems, { avionics: false }).state };
    const s = stepIndications(apply(start, add, next, add, load), { ...isolated, tick: 1 });
    const first = read(s), later = read(stepIndications(s, { ...isolated, tick: 2 }));
    expect(Object.isFrozen(first.draft)).toBe(true);
    expect(first.loaded).toBe(first.draft);
    for (const key of ["draft", "loaded", "com", "nav", "xpdr"] as const) expect(later[key]).toBe(first[key]);
  });

  it("gives every separately pickable part a physical response, including dark encoders", () => {
    const off = stepIndications(start, { ...at(), tick: 1, systems: stepSystems(systems, { avionics: false }).state });
    const { positions } = instrumentSeat(off);
    expect(Object.keys(stackControls)).toHaveLength(32);
    expect(positions).toMatchObject({ mode: -45, mic: -22.5, volume: -40.5 });
    for (const [control, part] of Object.entries(stackControls)) {
      if (part.kind === "key") {
        expect(part.travelM).toBe(0.002);
        expect(apply(off, press(control as KeyId))).toBe(off);
      } else {
        const id = control as DialId;
        const changed = apply(off, turn(id));
        expect(instrumentSeat(changed).positions[id] - positions[id]).toBeCloseTo(part.stepDeg);
        if (part.kind === "dial") expect(read(changed)).toEqual(read(off));
      }
    }
    expect(instrumentSeat(off).selector).toBeNull();
    expect(read(off).deviation).toBeNull();
  });

  it("stages COM 2 using either hardware path without stealing COM 1 or reviving interrupted reception", () => {
    const tuned = apply(start, turn("com2-inner"));
    expect(tuned).toEqual(apply(start, { kind: "com", action: { kind: "tune", com: 2, dial: "kHz", direction: 1 } }));
    expect(read(tuned).com.radio[2]).toEqual({ active: 119850, standby: "124.600" });
    const listening = apply(tuned, press("com2-transfer"), press("monitor2"));
    const sent = routeCom(listening.stack.com);
    expect(sent.transmit).toEqual({ com: 1, channelKHz: 122450 });
    expect(sent.receive.map(r => r.channelKHz)).toEqual([122450, 124600]);
    expect(read(listening).com).toBe(listening.stack.com);
    const returned = apply(listening, press("com2-transfer"), press("com2-transfer"));
    expect(receiveCom(returned.stack.com, sent, 124600)).toEqual([]);
    expect(receiveCom(returned.stack.com, sent, 122450)).toHaveLength(1);
  });

  it("restores committed choices only and cancels reception through a brownout", () => {
    const active = apply(start, add, next, add, load, activate, toggle, cursor, next, add,
      press("digit-4"), press("digit-6"), press("digit-3"), press("digit-2"), press("digit-7"), turn("mode"));
    expect(read(active)).toMatchObject({
      leg: 0, source: "GPS", draft: ["BRIDGE", "DAM", "QUARRY"], xpdr: { code: "4632", mode: "ON", pending: "7" },
    });
    const sent = routeCom(active.stack.com);
    let s = stepIndications(active, { ...at(), tick: 1, systems: stepSystems(systems, { avionics: false }).state });
    expect(read(s)).toMatchObject({ leg: null, draft: [], loaded: [], deviation: null });
    s = apply(s, turn("mode"), turn("mic"), turn("mic", -1), press("com1-transfer"));
    for (let tick = 2; tick <= 21; tick++) s = stepIndications(s, { ...at(), tick });
    expect(read(s)).toMatchObject({
      leg: 0, source: "GPS", draft: ["DAM", "QUARRY"], deviation: 0, xpdr: { code: "4632", mode: "ALT", pending: "" },
    });
    expect(receiveCom(s.stack.com, sent, 122450)).toEqual([]);
    expect(routeCom(s.stack.com).transmit).toEqual({ com: 1, channelKHz: 122450 });
    expect(apply(s, turn("mode"))).toBe(s);
    expect(read(apply(s, press("digit-1"), press("digit-2"), press("clear"))).xpdr.pending).toBe("1");
  });

  it("does not admit host-only actions, malformed detents, digits or unsupported controls", () => {
    for (const command of [
      { kind: "turn", id: "com1-transfer", direction: 1 }, { kind: "turn", id: "nav-outer", direction: 2 },
      { kind: "press", id: "nav-outer" }, { kind: "press", id: "digit-8" }, { kind: "press", id: "__proto__" },
      { kind: "com", action: { kind: "power", powered: false } },
      { kind: "com", action: { kind: "receiver", com: 1, available: false } },
      { kind: "com", action: { kind: "tune", com: "1", direction: 1, dial: "MHz" } },
      { kind: "com", action: { kind: "tune", com: 1, direction: 1, dial: "GHz" } },
      { kind: "freeze", instrument: "rpm" },
    ]) expect(changeInstruments(start, command as InstrumentCommand)).toBe(start);
  });
});

describe("DAM to QUARRY · local signals and explicit leg choices", () => {
  it("wraps each synthetic NAV dial independently on all 200 channels and never rounds", () => {
    for (let n = 108000; n <= 117950; n += 50) {
      const set = apply(start, { kind: "nav-standby", value: mhz(n) });
      expect(parseNav(String(n))).toBe(n);
      expect(read(set).nav.standby).toBe(mhz(n));
      for (const id of ["nav-outer", "nav-inner"] as const) {
        const step = apply(set, turn(id));
        const expected = id === "nav-outer" ? n + (n >= 117000 ? -9000 : 1000) : n + (n % 1000 === 950 ? -950 : 50);
        expect(read(step).nav).toEqual({ active: 113200, standby: mhz(expected) });
        expect(read(apply(step, turn(id, -1))).nav).toEqual(read(set).nav);
      }
    }
    for (const value of ["", "111.", "111.525", "107.950", "118", "117.9500", "111500 MHz", "111e3"]) {
      expect(parseNav(value)).toBeNull();
      expect(apply(start, { kind: "nav-standby", value })).toBe(start);
    }
  });

  it("never treats tuning as a signal or selection as activation", () => {
    for (const nav of [null, { ...signal, channelKHz: 113200 }, { ...signal, usable: false }]) {
      const tuned = apply(startIndications(at(mid, nav)), swap);
      expect(read(tuned).deviation).toBeNull();
    }
    expect(read(start).deviation).toBeNull();
    expect(read(apply(start, swap)).deviation).toBe(0);
    const draft = apply(start, toggle, add, next, add);
    expect(read(draft)).toMatchObject({ draft: ["DAM", "QUARRY"], loaded: [], leg: null });
    const loaded = apply(draft, load);
    expect(read(loaded)).toMatchObject({ source: "GPS", loaded: ["DAM", "QUARRY"], deviation: null });
    const active = apply(loaded, activate);
    expect(read(active).deviation).toBe(0);
    expect(read(apply(active, toggle))).toMatchObject({ leg: 0, source: "NAV", deviation: null });
    const edits = apply(active, cursor, next, add);
    expect(read(edits)).toMatchObject({ loaded: ["DAM", "QUARRY"], deviation: 0 });
    expect(read(apply(edits, press("navigator-cxl"))).draft).toEqual(["DAM", "QUARRY"]);
    const changed = apply(edits, load, activate);
    expect(read(changed)).toMatchObject({ loaded: ["BRIDGE", "DAM", "QUARRY"], leg: null, deviation: null });
    expect(read(apply(changed, cursor, activate))).toMatchObject({ leg: 1, deviation: 0 });
    const duplicate = apply(start, add, add, load);
    expect(instrumentSeat(duplicate).selector?.loadIssue).toContain("duplicates");
    expect(read(duplicate).loaded).toEqual([]);
    expect(read(apply(duplicate, turn("navigator-outer", -1), press("navigator-del"))).draft).toEqual(["DAM"]);
  });

  it("puts the course to the right for positions north and west, changes sign and stops at the end", () => {
    const value = (point: Point) => read(apply(startIndications(at(point)), swap)).deviation;
    const [x, y] = mid;
    expect(value(dam)).toBe(0);
    expect(value([dam[0] - 1, dam[1]])).toBeNull();
    expect(value(quarry)).toBeNull();
    expect(value([quarry[0] + 1, quarry[1]])).toBeNull();
    expect(value([x, y + 926])).toBeCloseTo(0.4642383454, 9);
    expect(value([x, y - 926])).toBeCloseTo(-0.4642383454, 9);
    expect(value([x + 926, y])).toBeCloseTo(-0.1856953382, 9);
    expect(value([x - 926, y])).toBeCloseTo(0.1856953382, 9);
    expect(value([x, y + 3000])).toBe(1);
    expect(value([x, y - 3000])).toBe(-1);
  });
});
