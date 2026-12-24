import { Group } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { changeCom } from "@/lib/practice/flight/com";
import { inspection, parts } from "@/lib/practice/flight/interior/inspection";
import { scan, viewport } from "@/lib/practice/flight/projection";
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import { sample } from "@/tests/flight-fixture/interior/bench";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat } from "./renderer";

// Keep the real seat scheduler and cabin comparisons. No DOM or GPU is
// required to delay a completed draw until the next display opportunity.
vi.mock("three", async importOriginal => ({
  ...await importOriginal<typeof import("three")>(),
  WebGLRenderer: class {
    debug = {};
    capabilities = { maxSamples: 4 };
    domElement = { width: 360, height: 240 };
    getPixelRatio() { return 1; }
    setRenderTarget() {}
    setSize() {}
    setViewport() {}
    getContext() { return { isContextLost: () => false }; }
    setPixelRatio() {}
    setClearColor() {}
    clear() {}
    clearDepth() {}
    render() {}
    dispose() {}
  },
}));
function part() { return { group: new Group(), panel: new Group(), update() {}, dispose() {} }; }
vi.mock("../interior/enclosure", () => ({ createEnclosure: part }));
vi.mock("../interior/hardware", () => ({ createHardware: part }));
vi.mock("../interior/instruments", () => ({ createInstruments: part }));
vi.mock("./world", () => ({ createOutside: () => ({ ...part(), decorate() {} }) }));
const begin = vi.hoisted(() => vi.fn());
const present = vi.hoisted(() => vi.fn());
vi.mock("./presentation", async importOriginal => {
  const { presentation } = await importOriginal<typeof import("./presentation")>();
  return {
    presentation(...args: Parameters<typeof presentation>) {
      const display = presentation(...args);
      return { ...display, begin: begin.mockImplementation(display.begin), present: present.mockImplementation(display.present) };
    },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  begin.mockReset();
  present.mockReset();
});

function seat(withGL = true) {
  const queue: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => queue.push(fn));
  vi.stubGlobal("cancelAnimationFrame", () => queue.shift());
  vi.stubGlobal("window", { devicePixelRatio: 1 });
  const timeline = { currentTime: 0 };
  vi.stubGlobal("document", Object.assign(new EventTarget(), { timeline }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const context = {
    FRAMEBUFFER_COMPLETE: 1, ALREADY_SIGNALED: 2, checkFramebufferStatus: () => 1,
    fenceSync: () => ({}), deleteSync() {}, flush() {}, clientWaitSync: () => 2,
  };
  const canvas = Object.assign(new EventTarget(), {
    isConnected: true, clientWidth: 360, clientHeight: 240, getContext: () => withGL ? context : null,
  }) as unknown as HTMLCanvasElement;
  const shown: DeckFrame[] = [];
  const renderer = mountSeat<DeckFrame>(canvas, (reading, frame) => {
    expect(reading.visible, reading.issue).toBe(true);
    shown.push(frame);
  }, installCabin);
  const step = (ms = 16) => {
    expect(queue).toHaveLength(1);
    queue.shift()!(timeline.currentTime += ms);
  };
  return { canvas, renderer, queue, shown, step };
}

const cruise = sample("Cruise");
const valid: PanelReading = {
  ...cruise.indications, source: "GPS", loaded: ["DAM", "QUARRY"], leg: 0, deviation: 0,
};
const frame = (tick: number, patch: Partial<PanelReading> = {}): DeckFrame => ({
  ...cruise, tick, look: scan, indications: { ...valid, ...patch },
});

it("discards pending guidance that expired before the first image and recovers at idle", () => {
  const { renderer, queue, shown, step } = seat();
  try {
    const pending = frame(1), flagged = frame(2, { deviation: null });
    renderer.show(pending);
    step();
    renderer.show(flagged);
    step();
    expect(present).not.toHaveBeenCalled();
    expect(shown).toEqual([]);
    expect(renderer.displaying(pending)).toBe(false);
    step();
    step();
    expect(shown).toEqual([flagged]);
    expect(renderer.displaying(flagged)).toBe(true);
    renderer.show({ ...flagged, tick: 3 });
    expect(queue).toHaveLength(0);
  } finally {
    renderer.dispose();
  }
});

it("skips a submitted picture when power, a flag, radio routing, source or active leg changes", () => {
  const { renderer, shown, step } = seat();
  try {
    let tick = 0;
    renderer.show(frame(tick++));
    step();
    step();
    const changes: Partial<PanelReading>[] = [
      { com: changeCom(valid.com, { kind: "power", powered: false }) },
      { com: changeCom(valid.com, { kind: "transfer", com: 1 }) },
      { com: changeCom(valid.com, { kind: "mic", com: 2 }) },
      { com: changeCom(valid.com, { kind: "monitor", com: 2, on: true }) },
      { com: changeCom(valid.com, { kind: "receiver", com: 1, available: false }) },
      { com: changeCom(valid.com, { kind: "volume", volume: 0 }) },
      { nav: { active: 111500, standby: "113.200" } },
      { volts: null }, { alternatorWarning: true },
      { headingMagDeg: null }, { airspeedKt: null }, { verticalFpm: -2001 },
      { source: "NAV" }, { gpsPassed: true }, { leg: null }, { loaded: ["BRIDGE", "QUARRY"] },
      { loaded: ["DAM", "QUARRY", "DAM", "QUARRY"], leg: 2 },
    ];
    for (const change of changes) {
      const pending = frame(tick++, { headingMagDeg: 90 });
      renderer.show(pending);
      step();
      const latest = frame(tick++, change);
      renderer.show(latest);
      step();
      expect(renderer.displaying(pending), JSON.stringify(change)).toBe(false);
      step();
      step();
      expect(shown.at(-1)).toBe(latest);
    }
    expect(present).toHaveBeenCalledTimes(1 + changes.length);
  } finally {
    renderer.dispose();
  }
});

it("still presents moving needles, volume and standby tuning with a newer flight sample queued", () => {
  const { renderer, queue, step } = seat();
  try {
    let pending = frame(0);
    renderer.show(pending);
    for (let tick = 1; tick <= 10; tick++) {
      step();
      const tuning = changeCom(pending.indications.com, { kind: "tune", com: 1, dial: "kHz", direction: 1 });
      const newer = frame(tick, {
        headingMagDeg: tick, verticalFpm: -200 * tick, deviation: tick / 10,
        gpsDistanceNm: 6 - tick * 0.01, gpsBearingMagDeg: 65 + tick,
        loaded: [...valid.loaded], rpm: 1700 + tick,
        com: changeCom(tuning, { kind: "volume", volume: 50 + tick }),
      });
      renderer.show(newer);
      step();
      expect(renderer.displaying(pending)).toBe(true);
      pending = newer;
    }
    step();
    step();
    expect(renderer.displaying(pending)).toBe(true);
    expect(queue).toHaveLength(0);
  } finally {
    renderer.dispose();
  }
});

it.each(["after", "before"])("refreshes a still radio once when paused %s the live draw completes", when => {
  const { renderer, queue, step } = seat();
  const lens = inspection(parts.find(part => part.id === "com1")!, scan.eyeM, viewport(360, 240));
  const live = { ...sample("Ready"), ...lens, pausedInspection: false };
  const paused = { ...live, pausedInspection: true };
  try {
    renderer.show(frame(0));
    step();
    step(125);
    begin.mockClear();
    renderer.show(live);
    step();
    expect(begin.mock.results[0].value).toBe("economy");
    if (when === "after") step();
    renderer.show(paused);
    renderer.show({ ...paused });
    if (when === "before") step();
    expect(present).toHaveBeenLastCalledWith(360, 240, false);
    step();
    expect(begin).toHaveBeenLastCalledWith(360, 240, expect.objectContaining({ focal: lens.focalPx }), true);
    step();
    expect(begin).toHaveBeenCalledTimes(2);
    expect(begin.mock.results[1].value).toBe("full");
    renderer.show({ ...paused });
    renderer.show(live);
    expect(queue).toHaveLength(0);
  } finally {
    renderer.dispose();
  }
});

const switched = changeCom(valid.com, { kind: "transfer", com: 1 });
const moving = (n: number) => ({
  ...frame(n, { com: n % 2 ? switched : valid.com }),
  pose: { ...cruise.pose, positionM: [0, n * 12, 884] as const },
});

it.each([true, false])("stops after five slow reduced draws expire, prior image %s", prior => {
  const { renderer, step, shown } = seat();
  const pause = vi.fn();
  try {
    renderer.onFailure(pause);
    if (prior) {
      renderer.show(moving(0));
      step();
      step();
    }
    renderer.show(moving(1));
    for (let n = 2; n <= 7; n++) {
      step();
      renderer.show(moving(n));
      step(275);
      expect(shown).toHaveLength(Number(prior));
      expect(pause).toHaveBeenCalledTimes(Number(n === 7));
    }
    expect(present).toHaveBeenCalledTimes(Number(prior));
  } finally {
    renderer.dispose();
  }
});

it.each(["quick", "resize", "paused"])("recovers from %s COM changes without showing an invalid frame", mode => {
  const { renderer, canvas, step, shown, queue } = seat();
  const pause = vi.fn();
  try {
    renderer.onFailure(pause);
    renderer.show(moving(0));
    for (let n = 1; n <= 7; n++) {
      step();
      if (mode === "resize") Object.assign(canvas, { clientWidth: 360 + n });
      renderer.show({ ...moving(n), pausedInspection: mode === "paused" });
      step(mode === "quick" ? 20 : 275);
    }
    expect(pause).not.toHaveBeenCalled();
    expect(shown).toEqual([]);
    step();
    step();
    expect(shown.map(frame => frame.tick)).toEqual([7]);
    expect(queue).toHaveLength(0);
  } finally {
    renderer.dispose();
  }
});

it("reports a failure that predates host attachment once, even if the callback disposes the seat", () => {
  const { renderer, queue } = seat(false);
  const pause = vi.fn(() => renderer.dispose());
  renderer.onFailure(pause);
  expect(pause).toHaveBeenCalledOnce();
  renderer.onFailure(pause);
  expect(pause).toHaveBeenCalledOnce();
  expect(queue).toHaveLength(0);
});

it("interrupts synchronously on a hidden surface and never reports late losses after exit", () => {
  const { canvas, renderer, queue, step } = seat();
  const lose = () => canvas.dispatchEvent(new Event("webglcontextlost"));
  const pause = vi.fn();
  Object.assign(canvas, { clientWidth: 0, clientHeight: 0 });
  renderer.onFailure(pause);
  renderer.show(frame(1));
  lose();
  expect(pause).toHaveBeenCalledOnce();
  step();
  renderer.onFailure(pause);
  lose();
  expect(queue).toHaveLength(0);
  renderer.dispose();
  lose();
  expect(pause).toHaveBeenCalledOnce();

  const fresh = seat();
  fresh.renderer.onFailure(pause);
  fresh.renderer.dispose();
  fresh.canvas.dispatchEvent(new Event("webglcontextlost"));
  expect(pause).toHaveBeenCalledOnce();
});
