import { describe, expect, it } from "vitest";
import { mhz } from "../../avionics";
import { receiveCom, routeCom, startCom } from "../com";
import { calm } from "../dynamics/bench";
import { field, type Point } from "../fixtures/localLesson";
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
