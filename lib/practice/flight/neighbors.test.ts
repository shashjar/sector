import { expect, it } from "vitest";
import { scheduleAirtime, startAirtime, stepAirtime, type Airtime } from "./airtime";
import { arrivalAuthority, changeArrival, startArrival, type Arrival, type ArrivalEvent, type ArrivalTransmission } from "./arrivalRadio";
import { changeCom, startCom } from "./com";
import { field, start, traffic } from "./fixtures/localLesson";
import {
  arrivalTraffic, hearNeighbor, startNeighbors, stepNeighbors, type Neighbor, type NeighborCall, type Neighbors,
} from "./neighbors";
import { checkpoint, createSession, fork, frame, parked, pause, resume, type Evidence, type Model, type Session } from "./session";
import { stepSurface, surfaceAt } from "./surface";

function through(tick: number, s = startNeighbors()) {
  while (s.tick < tick) s = stepNeighbors(s, s.tick + 1).neighbors;
  return s;
}

// Independent rigid corner samples from the surface model. On these tracks
// only one edge can cut a rectangle at a time on each protected strip.
function strips(n: Neighbor) {
  const [eastM, northM, z] = n.positionM;
  if (z > 0) return "";
  const start = {
    eastM, northM, pitchDeg: 0, headingTrueDeg: n.headingTrueDeg, speedMps: n.speedMps, parkingBrake: false,
  };
  const step = stepSurface(start, { drive: 0, brake: 0, rudder: 0 });
  if (!step.ok) throw new Error(step.reason);
  const { corners } = surfaceAt(step.sweep, 0);
  return (["27", "18"] as const).filter(r => {
    const [w, s, e, n] = field.strips[r === "27" ? "p27" : "p18"].protected;
    return corners.some(([x, y]) => x >= w && x <= e && y >= s && y <= n);
  }).join(",");
}

it.each(["D", "E"] as const)("keeps both aircraft continuous through exit %s and measures both protected strips", exit => {
  let s = startNeighbors(0, exit);
  expect(s.tracks[0].callsign).toBe(traffic[0].callsign);
  expect(s.tracks.map(n => n.callsign)).not.toContain(start.callsign);
  expect(s.tracks[1].occupies).toEqual(["27"]);
  const changes = [];
  for (let tick = 1; tick <= 10500; tick++) {
    const next = stepNeighbors(s, tick);
    changes.push(...next.changes);
    for (const [i, n] of next.neighbors.tracks.entries()) {
      const prev = s.tracks[i];
      const [x, y, z] = n.positionM;
      const [x0, y0, z0] = prev.positionM;
      const headingDelta = Math.abs((n.headingTrueDeg - prev.headingTrueDeg + 540) % 360 - 180);
      const distance = Math.hypot(x - x0, y - y0);
      const expected = 0.05 * (n.speedMps + prev.speedMps) / 2;
      if (n.callsign !== prev.callsign || n.aircraft !== prev.aircraft
        || Math.abs(distance - expected) > 0.0004 || headingDelta > 0.58 || z < 0 || Math.abs(z - z0) > 0.10001
        || strips(n) !== n.occupies.join(",")) throw new Error(n.callsign + " discontinuity at " + tick);
    }
    s = next.neighbors;
  }
  expect(changes.map(c => [c.tick, c.callsign, c.runway, c.occupied])).toEqual([
    [600, "N347KT", "27", false], [5009, "N743KT", "27", true],
    [5434, "N743KT", "18", true], [5577, "N743KT", "18", false],
    [exit === "D" ? 6300 : 8050, "N743KT", "27", false],
  ]);
  expect(s.tracks.map(n => [n.positionM, n.speedMps, n.channelKHz])).toEqual([
    [[exit === "D" ? -250 : -600, -110, 0], 0, 121700], [[880, 100, 0], 0, 121700],
  ]);
});

it("does not infer occupancy from altitude projection, an early clear report, a nose or a rounded tail", () => {
  const short = through(599);
  expect(short.tracks[1].positionM[1]).toBeCloseTo(66.1, 8);
  expect(short.tracks[1].occupies).toEqual(["27"]);
  const vacated = through(600, short);
  expect(vacated.tracks[1].positionM[1]).toBeCloseTo(66.3, 8);
  expect(vacated.tracks[1].occupies).toEqual([]);
  expect(vacated.reports).toEqual([]);
  const flying = through(5008, vacated);
  expect(flying.tracks[0].positionM[2]).toBeCloseTo(0.05025, 8);
  expect(flying.tracks[0].occupies).toEqual([]);
  const landed = through(5009, flying);
  expect(landed.tracks[0]).toMatchObject({ positionM: [650, 0, 0], speedMps: 35, headingTrueDeg: 270, occupies: ["27"] });
  const grazing = through(5576, landed);
  expect(grazing.tracks[0].positionM[0].toFixed(2)).toBe("-66.20");
  expect(grazing.tracks[0].occupies).toEqual(["27", "18"]);
  const leaving = through(6299, grazing);
  expect(leaving.tracks[0].positionM[1]).toBeCloseTo(-66.07125, 4);
  expect(arrivalTraffic(leaving)).toBe("occupied");
  const falseCall = { ...leaving.tracks[0], text: "Skyhawk 743KT, clear of Runway 27 at Delta." };
  const reported = hearNeighbor(leaving, {
    transmission: { ...falseCall, source: "other", tick: 6299, id: 6299 }, start: 6299, end: 6300,
    receipt: { status: "received" },
  });
  expect(reported).toBe(leaving);
  expect(arrivalTraffic(through(6300, reported))).toBe("clear");
});

it("keeps exact air and ground geometry when shifting the arrival origin", () => {
  const offset = 1_000_007;
  const s = through(offset + 3099, startNeighbors(offset));
  const turn = stepNeighbors(s, offset + 3100);
  expect(turn.call).toMatchObject({ tick: offset + 3100, channelKHz: 119850, leg: "turningFinal" });
  const n = turn.neighbors.tracks[0];
  expect(n.positionM[0]).toBeCloseTo(3965.8151, 4);
  expect(n.positionM[1]).toBeCloseTo(-101.0981, 4);
  expect(Math.hypot(n.positionM[0] - 3700, n.positionM[1] + 400)).toBeCloseTo(400, 8);
  expect(n.headingTrueDeg).toBeCloseTo(311.6469, 4);
  const onFinal = through(offset + 3700, turn.neighbors);
  expect(onFinal.tracks).toEqual(through(3700).tracks);
  const final = onFinal.tracks[0];
  expect(final.positionM[0]).toBeCloseTo(2940.75, 8);
  expect(final.positionM[1]).toBe(0);
  expect(final.positionM[2]).toBeCloseTo(128.4, 8);
  expect(final.leg).toBe("final");
});

it("rejects skipped, repeated or impossible ticks and unsupported exits", () => {
  for (const tick of [-1, NaN, 8.5, Infinity, Number.MAX_SAFE_INTEGER]) {
    expect(() => startNeighbors(tick)).toThrow(RangeError);
    expect(() => stepNeighbors(startNeighbors(), tick)).toThrow(RangeError);
  }
  expect(() => startNeighbors(0, "B" as "E")).toThrow(RangeError);
  expect(() => stepNeighbors(startNeighbors(), 2)).toThrow(RangeError);
  expect(() => stepNeighbors(startNeighbors(20), 20)).toThrow(RangeError);
});

const com = changeCom(changeCom(startCom(), { kind: "mic", com: 2 }), { kind: "monitor", com: 1, on: true });
type Signal = ArrivalTransmission | NeighborCall;
type World = { scene: Neighbors; own: Arrival; air: Airtime<Signal> };

// Same ownship script as SEC-048 through "continue". The position fixes,
// sighting samples and explicit landing instruction are independently supplied.
const script = new Map([
  [1, "Alder Bend Tower, Skyhawk 734KT, over the quarry, inbound for a full stop."],
  [209, "Left downwind Runway 27, report midfield, N734KT."],
  [3700, "Midfield left downwind Runway 27, request full stop, N734KT."],
  [3908, "Traffic in sight, number two, will follow, N734KT."],
  [6376, "Runway 27, cleared to land, N734KT."],
]);

function scene(exit: "D" | "E", miss = false): Model<World> {
  return {
    ...parked, content: "arrival-" + exit,
    world: { scene: startNeighbors(0, exit), own: startArrival(), air: startAirtime<Signal>() },
    change(w, _, tick) {
      const { neighbors, changes, call } = stepNeighbors(w.scene, tick);
      let next = neighbors;
      const radio = miss && tick >= 3400 && tick < 3460
        ? changeCom(com, { kind: "receiver", com: 2, available: false }) : com;
      let own = w.own;
      function apply(event: ArrivalEvent) { own = changeArrival(own, event, tick); }
      apply({ kind: "traffic", traffic: arrivalTraffic(next) });
      if (tick === 1) apply({ kind: "position", fix: { point: "quarry" } });
      if (tick === 3700) apply({ kind: "position", fix: { point: "midpoint", runway: "27", side: "left" } });
      if (tick >= 3908 && tick < 6300) apply({ kind: "sighting", aircraft: "N743KT", acquired: true });
      if (tick === 6300) {
        apply({ kind: "position", fix: { point: "final", runway: "27" } });
        apply({ kind: "land", aircraft: "N734KT", runway: "27", current: own.instruction! });
      }
      if (tick === 6850 && exit === "E") apply({ kind: "climb" });
      const text = script.get(tick);
      if (text && (tick !== 6376 || own.phase === "land")) apply({ kind: "call", text, channelKHz: 119850, turn: own.turn });
      const evidence: Evidence[] = changes.map(c => ({
        source: "aircraft", kind: c.occupied ? "enter" : "exit", entity: c.callsign, data: { runway: c.runway },
      }));
      if (call) evidence.push({ source: "radio", kind: "key", entity: call.callsign });
      let air = w.air;
      for (const tx of [own.pending.pilot, own.pending.tower, call]) if (tx) air = scheduleAirtime(air, tx, radio);
      const result = stepAirtime(air, tick, radio);
      for (const delivery of result.deliveries) {
        const { transmission, receipt } = delivery;
        if (transmission.source !== "other") apply({ kind: "delivery", transmission, receipt });
        else {
          next = hearNeighbor(next, delivery);
          evidence.push({ source: "radio", kind: receipt.status, entity: transmission.callsign });
        }
      }
      return { world: { scene: next, own, air: result.air }, evidence };
    },
  };
}

function run(initial: Session<World>, fromMs: number, tick: number, frameMs = 250) {
  let s = resume(initial, fromMs);
  const duration = 50 * (tick - s.tick);
  for (let ms = frameMs; ms < duration; ms += frameMs) s = frame(s, fromMs + ms);
  return pause(frame(s, fromMs + duration));
}

// Synchronized checkpoint table. Script samples are meters east, north
// and up. The last two columns are the latest full N743KT report and the
// original audible words. Calls continue only after explicit resume.
it("holds an unfinished call through a wall-clock pause, then replays the same captions and geometry", () => {
  const initial = createSession("A", scene("D"));
  const sample = (s: Session<World>) => {
    const { scene, air } = s.world!;
    const last = scene.reports.findLast(report => report.callsign === "N743KT");
    return [s.tick / 20, ...scene.tracks[0].positionM.map(v => +v.toFixed(2)), last?.heardTick, air.history.at(-1)?.text];
  };
  const before = run(initial, 0, 3110, 17);
  const paused = frame(before, 255500);
  expect(paused).toBe(before);
  const saved = checkpoint(paused)!;
  const resumed = run(paused, 255500, 3167, 49);
  const silent = run(resumed, 258350, 3399);
  const heard = run(silent, 269950, 3459);
  expect([before, paused, resumed, silent, heard].map(sample)).toEqual([
    [155.50, 3952.49, -89.76, 187.4, 2467, "Skyhawk 743KT, left base Runway 27."],
    [155.50, 3952.49, -89.76, 187.4, 2467, "Skyhawk 743KT, left base Runway 27."],
    [158.35, 3868.11, -37.04, 181.7, 3167, "Skyhawk 743KT, turning final Runway 27."],
    [169.95, 3467.5, 0, 158.5, 3167, "Skyhawk 743KT, turning final Runway 27."],
    [172.95, 3362.5, 0, 152.5, 3459, "Skyhawk 743KT, final Runway 27."],
  ]);
  expect(silent.world!.scene.reports).toBe(resumed.world!.scene.reports);
  expect(silent.world!.scene.tracks[0].leg).toBe("final");
  const end = run(heard, 272950, 7000);
  const direct = run(initial, 0, 7000, 125);
  const replay = run(fork(end, saved)!, 0, 7000, 1000 / 60);
  expect(end.world).toEqual(direct.world);
  expect(end.history).toEqual(direct.history);
  expect(replay.world).toEqual(direct.world);
  expect(replay.history.map(e => ({ ...e, branch: 0 }))).toEqual(direct.history);
  expect(end.history.filter(e => e.tick === 600).map(e => e.kind)).toEqual(["exit", "key"]);
  expect(end.world!.scene.reports.map(r => [r.callsign, r.tick, r.heardTick, r.channelKHz])).toEqual([
    ["N347KT", 300, 375, 119850], ["N743KT", 600, 667, 119850], ["N347KT", 900, 983, 121700],
    ["N743KT", 2400, 2467, 119850], ["N743KT", 3100, 3167, 119850], ["N743KT", 3400, 3459, 119850],
    ["N743KT", 6600, 6683, 119850], ["N743KT", 6800, 6899, 121700],
  ]);
  expect(end.world!.own.journal.map(r => r.finished)).toEqual([116, 208, 284, 3791, 3907, 3983, 4019, 6375, 6443]);
  expect(arrivalAuthority(end.world!.own)).toBe(true);
});

it("never changes another track, sighting evidence or landing authority for a missed similar callsign", () => {
  const missed = createSession("B", scene("D", true));
  const sequence = run(missed, 0, 3907).world!;
  expect(sequence.scene.reports.filter(r => r.callsign === "N743KT").at(-1)?.leg).toBe("turningFinal");
  expect(sequence.scene.reports.findLast(r => r.callsign === "N347KT")?.leg).toBe("clear");
  expect(sequence.air.history.some(c => c.text === "Skyhawk 743KT, final Runway 27.")).toBe(false);
  expect(sequence.scene.tracks[0].leg).toBe("final");
  expect(sequence.own.sequence).toMatchObject({ aircraft: "N743KT", report: null, supported: false });
  expect(sequence.own.sighting).toBeNull();
  expect(sequence.own.ledger).toEqual([]);
  const received = run(createSession("B", scene("D")), 0, 7000).world!;
  const lost = run(missed, 0, 7000).world!;
  expect(lost.scene.reports).toEqual(received.scene.reports.filter(r => r.tick !== 3400));
  expect(lost.scene.tracks).toEqual(received.scene.tracks);
  expect(lost.own).toEqual(received.own);
  expect(arrivalAuthority(lost.own)).toBe(true);
  expect(lost.scene.reports.every(r => !("positionM" in r))).toBe(true);
});

it("holds 27 through the late exit, denies a premature grant and keeps a subsequent clear report separate", () => {
  const late = run(createSession("C", scene("E")), 0, 6300);
  expect(late.world!.scene.tracks[0].occupies).toEqual(["27"]);
  expect(late.world!.own.ledger).toEqual([]);
  expect(late.world!.own.pending.tower).toBeNull();
  const climb = run(late, 315000, 6850);
  expect(climb.world!.own.goAround).toBe("pilot");
  expect(climb.world!.scene.tracks[0].positionM[0]).toBeCloseTo(-417.68718, 4);
  expect(arrivalTraffic(climb.world!.scene)).toBe("occupied");
  const clear = run(climb, 342500, 8050);
  expect(arrivalTraffic(clear.world!.scene)).toBe("clear");
  expect(clear.world!.scene.reports.at(-1)?.leg).toBe("final");
  const heard = run(clear, 402500, 8433).world!;
  expect(heard.scene.reports.at(-1)).toMatchObject({
    leg: "clear", channelKHz: 119850, text: "Skyhawk 743KT, clear of Runway 27 at Echo.",
  });
  expect(arrivalAuthority(heard.own)).toBe(false);
});

it.each(["clip", "block"] as const)("keeps a %s on the shared channel out of the full report history", kind => {
  let s = through(3099);
  let air = startAirtime(3099);
  for (let tick = 3100; tick <= 3167; tick++) {
    const { neighbors, call } = stepNeighbors(s, tick);
    s = neighbors;
    if (call) {
      air = scheduleAirtime(air, call, com);
      air = scheduleAirtime(air, {
        tick, id: 10, source: "pilot", text: "Tower, say again, N734KT.", channelKHz: 119850,
      }, com, { duration: kind === "clip" ? 28 : 68 });
    }
    const next = stepAirtime(air, tick, com);
    air = next.air;
    for (const item of next.deliveries) s = hearNeighbor(s, item);
  }
  expect(s.pending).toBeNull();
  expect(s.reports).toEqual([]);
  expect(air.history).toHaveLength(1);
  expect(air.history[0]).toMatchObject(kind === "clip"
    ? { text: "… turning final Runway 27.", notice: "Transmission interrupted" }
    : { text: "", notice: "Transmission blocked" });
  expect(s.tracks).toEqual(through(3167).tracks);
});

it("refuses a stale branch delivery, wrong interval, third-party words or duplicate receipt", () => {
  const original = through(3100);
  const retry = structuredClone(original);
  const s = through(3167, original);
  const arrival = { start: 3100, end: 3168, transmission: s.pending!, receipt: { status: "received" } } as const;
  const alternate = through(3167, retry);
  expect(hearNeighbor(alternate, arrival)).toBe(alternate);
  expect(hearNeighbor(s, { ...arrival, start: 3110 })).toBe(s);
  expect(hearNeighbor(s, { ...arrival, end: 3169 })).toBe(s);
  expect(hearNeighbor(s, { ...arrival, transmission: { ...arrival.transmission, text: "N734KT" } })).toBe(s);
  const received = hearNeighbor(s, arrival);
  expect(received.reports).toHaveLength(1);
  expect(received.tracks).toBe(s.tracks);
  expect(hearNeighbor(received, arrival)).toBe(received);
  expect(hearNeighbor(alternate, { ...arrival, transmission: alternate.pending! })).toEqual(received);
});
