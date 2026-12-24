import { beforeAll, expect, it } from "vitest";
import { changeAlder } from "../crossCountry/arrival";
import { centerWords } from "../crossCountry/center";
import { homeWords } from "../crossCountry/homeRadio";
import { Pilot } from "../crossCountry/replay";
import { services as copper } from "../crossCountry/copper/field";
import { copperWords } from "../crossCountry/copper/words";
import { changeCrossCountry, reviewCrossCountry, type CrossCommand } from "../crossCountry";
import { departed, departureAuthority } from "../departureRadio";
import { field } from "../fixtures/localLesson";
import { position } from "../inboundPhase/geometry";
import { compare, view } from "../inboundPhase/view";
import { words } from "../inboundPhase/replay";
import type { HomeCommand, HomeEvent } from "../homePhase";
import type { Model } from "../session";
import {
  beginAgain, beginHomeward, changeAgain, joinPattern, observeAgain, releaseAgain, returnService, reviewAgain,
  type DepartureRun,
} from "./air";
import type { Bravo, Repetition } from "./ground";
import { bravoWitness } from "./ground.witness";
import {
  control, departPilot, flyCircuit, flyDeparture, flyHome, go, homePilot, power, requests, trim,
} from "./air.witness";

function checked<T>(result: T | string): T {
  if (typeof result === "string") throw new Error(result);
  return result;
}

function refusal(result: unknown) {
  if (typeof result !== "string") throw new Error("Expected unresolved handoff");
  return result;
}

// Synthetic verifier only. Feed each command to the real reducer, then
// commit exactly one physical step. No simulated reply is injected.
function pilot<W, C, E>(world: W, tick: number, change: Model<W, C, E>["change"]) {
  let stopped = false;
  function run(count: number, ...commands: C[]) {
    const draw = () => { throw new Error("Unexpected draw"); };
    for (const command of commands) {
      if (stopped) throw new Error("Suspended at " + tick);
      world = change(world, { source: "pilot", command }, tick + 1, draw).world;
    }
    for (let i = 0; i < count && !stopped; i++) {
      const result = change(world, { source: "step" }, ++tick, draw);
      world = result.world;
      stopped = !!result.suspend;
    }
  }
  function until(ready: (w: W) => boolean, bound = 12000) {
    for (let n = 0; n < bound && !ready(world) && !stopped; n++) run(1);
    if (!ready(world)) throw new Error("Missing observation at " + tick);
  }
  return { get w() { return world; }, get tick() { return tick; }, run, until };
}

function depart(s: DepartureRun) {
  const p = pilot(s, s.sortie.plane.vehicle.sample.tick, changeAgain);
  return Object.assign(p, departPilot({
    depart: () => p.w, run: (n, ...ops) => p.run(n, ...ops.map(c => c.command)),
  }));
}

// The first landing, West stop and Bravo taxi run once. Exercise the
// same immutable hold as two pilot decisions, with the ATIS still in air.
let bravo: Bravo;
function atHold(route: Repetition) {
  const start = checked(beginAgain({ ...bravo, route }, bravo.ramp.track.tick + 1));
  const p = depart(start);
  p.run(1);
  p.radio();
  return p;
}

let upwind: DepartureRun, bridge: DepartureRun;
beforeAll(() => {
  bravo = bravoWitness("pattern");
  const p = atHold("pattern");
  p.lift();
  upwind = p.w;
  const q = atHold("home");
  q.lift();
  q.run(4059);
  q.run(200, power(.5), trim(0));
  bridge = q.w;
}, 120_000);

it("preserves the held aircraft and real traffic, rejecting old inputs and off-clock handoffs", () => {
  const { ramp, traffic } = bravo;
  const tick = ramp.track.tick + 1;
  expect(typeof beginAgain(bravo, tick + 1)).toBe("string");
  const run = checked(beginAgain(bravo, tick));
  const { sortie } = run;
  expect(sortie.radio.air).toBe(ramp.station.air);
  expect(sortie.radio.tower.turn).not.toBe(ramp.station.ground.turn);
  expect(sortie.plane.vehicle.sample.indications).toBe(ramp.instruments);
  expect(sortie.plane.vehicle.sample.systems).toBe(ramp.airplane.systems);
  expect(observeAgain(run).seat.targets).toBe(traffic.targets);
  const p = depart(run);
  const old = { kind: "call", text: requests.pattern, turn: ramp.station.ground.turn } as const;
  p.run(1, old, power(1));
  p.run(1, old);
  expect(p.w.sortie.radio.tower.journal).toEqual([]);
  expect(p.w.sortie.plane.vehicle.sample.systems.controls.throttle).toBe(0);
  expect(p.w.traffic.leader.positionM).toEqual(traffic.leader.positionM);
  expect(p.w.traffic.targets.shapes[1].positionM[0]).toBe(field.landmarks.dam[0] + (p.tick - 1030) * 2.25);
  expect(reviewAgain(upwind).tower.map(line => line.speaker)).toEqual(["You", "Tower", "You"]);
  expect(reviewAgain(upwind).tower[0].text).toBe(requests.pattern);
  expect(JSON.stringify(reviewAgain(upwind))).not.toContain("347KT");
});

it("ends the outgoing glance without transferring a held transmitter or pedal", () => {
  const { ramp } = bravo;
  const next = checked(beginAgain({ ...bravo, ramp: { ...ramp, airplane: { ...ramp.airplane, look: 1 } } }, ramp.track.tick + 1));
  expect(next.sortie.plane.look).toBe(0);
  expect(next.sortie.plane.manual).toEqual(ramp.airplane.manual);

  for (const run of [upwind, bridge]) {
    const go = run.route === "pattern" ? joinPattern : beginHomeward;
    const p = depart(run);
    p.run(1, control({ kind: "hold", control: "transmit", value: 1 }));
    expect(refusal(go(p.w, p.tick + 1))).toMatch(/Transmit.*pause/);
    p.run(1, control({ kind: "release", control: "transmit" }));
    p.run(1, control({ kind: "hold", control: "look", value: -1 }));
    const { sortie } = p.w;
    const { plane } = sortie;
    expect(plane.look).toBe(-1);
    // A stray pedal still held from the roll is unavailable in flight.
    for (const held of [{ brake: 1 }, { rudder: -.1 }]) {
      const stuck = { ...plane, manual: { ...plane.manual, ...held } };
      const press = { ...p.w, sortie: { ...sortie, plane: stuck } };
      expect(refusal(go(press, p.tick + 1))).toMatch(/pause/);
      expect(typeof go(releaseAgain(press), p.tick + 1)).toBe("object");
    }
    const joined = checked(go(p.w, p.tick + 1));
    const after = "previous" in joined ? joined.previous.inbound.plane
      : joined.active.stage === "transit" ? joined.active.flight.plane : null;
    expect(after?.look).toBe(0);
    expect(after?.manual).toEqual(plane.manual);
    expect(after?.vehicle).toBe(plane.vehicle);
  }
});

it("withholds unrequested movement and rejects an unauthorized or disputed takeoff readback", () => {
  const p = atHold("pattern");
  for (const text of [requests.home, requests.pattern.replace("27", "18"), requests.pattern.replace("734", "743")]) {
    p.call(text);
    expect(departureAuthority(p.w.sortie.radio.tower).entry).toBeNull();
  }
  p.call(requests.pattern);
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBeNull();
  p.call(go.replace("27", "18"));
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBeNull();
  p.call(go);
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBe("takeoff");
  p.call("Runway 18, cleared for takeoff, N734KT.");
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBeNull();
});

it("does not reuse permission after a rejected roll", () => {
  const p = atHold("home");
  p.roll();
  p.run(100, power(1));
  p.run(200, { kind: "reject" });
  expect(p.w.sortie.plane.reject).toBe(true);
  expect(typeof beginHomeward(p.w, p.tick + 1)).toBe("string");
  expect(departureAuthority(p.w.sortie.radio.tower).roll).toBe(false);
});

it("uses an actual positive climb and starts a new uncredited circuit, never a go-around", () => {
  const tick = upwind.sortie.plane.vehicle.sample.tick;
  const pattern = checked(joinPattern(upwind, tick + 1));
  const a = pattern.previous.inbound;
  expect(a.plane).toBe(upwind.sortie.plane);
  expect(a.traffic).toBe(upwind.traffic);
  expect(a.radio.air).toBe(upwind.sortie.radio.air);
  expect(a.radio.tower).toMatchObject({ heard: null, goAround: null, previous: [], phase: "entry" });
  expect(a.radio.tower.pending.tower?.text).toMatch(/make left traffic/);
  expect(a.radio.tower.ledger).toHaveLength(0);
  expect(a.quarry).toBeNull();
  expect(typeof joinPattern(bridge, bridge.sortie.plane.vehicle.sample.tick + 1)).toBe("string");
});

it("recognizes consumed grants in a detached retry without changing the parent", () => {
  const pattern = structuredClone(upwind);
  const home = structuredClone(bridge);
  expect(typeof joinPattern(pattern, pattern.sortie.plane.vehicle.sample.tick + 1)).toBe("object");
  expect(typeof beginHomeward(home, home.sortie.plane.vehicle.sample.tick + 1)).toBe("object");
  expect(pattern.sortie.radio.tower.ledger).not.toBe(upwind.sortie.radio.tower.ledger);
  expect(home.sortie.radio.tower.ledger).not.toBe(bridge.sortie.radio.tower.ledger);
});

it("withholds departure on a wrong caller, station, runway, receipt or route", () => {
  const { tower } = upwind.sortie.radio;
  const row = tower.ledger.find(r => r.instruction.scope === "movement" && !r.retiredBy)!;
  const [action] = row.instruction.actions;
  for (const conflict of [{ aircraft: "N743KT" }, { station: "Copper Lake Tower" }, { channelKHz: 121700 },
    { actions: [{ ...action, runway: "18" }] }, { actions: [{ ...action, kind: "land" as const }] }]) {
    const ledger = [{ ...row, instruction: { ...row.instruction, ...conflict } }];
    expect(departed({ ...tower, ledger }, "pattern")).toBe(false);
  }
  expect(departed({ ...tower, heard: 1 }, "pattern")).toBe(false);
  expect(departed(tower, "home")).toBe(false);
  expect(departed(tower, "pattern")).toBe(true);
});

it("keeps both aircraft and radio on the actual westbound sample at the bridge", () => {
  const { plane, radio } = bridge.sortie;
  const { tick, indications, systems } = plane.vehicle.sample;
  const w = checked(beginHomeward(bridge, tick + 1));
  expect(w.log.now).toMatchObject({ tick, point: indications.positionM.slice(0, 2), fuelL: systems.fuelL });
  expect(w.log.plan.destination).toBe("copper");
  expect(w.log.decision).toBeNull();
  if (w.active.stage !== "transit") throw new Error("Missing transit");
  const { flight } = w.active;
  expect(flight.plane).toBe(plane);
  expect(flight.radio.air).toBe(radio.air);
  expect(flight.traffic).toBe(bridge.traffic);
  expect(returnService(flight)).toBe("tower");
  expect(flight.radio.transfer).toBeNull();
  expect(flight.radio.turn).not.toBe(radio.tower.turn);
  expect(typeof beginHomeward(bridge, tick)).toBe("string");
  expect(typeof beginHomeward(upwind, upwind.sortie.plane.vehicle.sample.tick + 1)).toBe("string");
});

function circuit() {
  const tick = upwind.sortie.plane.vehicle.sample.tick;
  const w = checked(joinPattern(upwind, tick + 1));
  const p = pilot<typeof w, HomeCommand, HomeEvent>(w, tick, changeAlder);
  p.run(1);
  return Object.assign(p, { adapter: {
    turn: () => p.w,
    run: (n: number, ...ops: { command: HomeCommand }[]) => p.run(n, ...ops.map(c => c.command)),
  } });
}

function homeward(d = bridge) {
  const tick = d.sortie.plane.vehicle.sample.tick;
  const p = pilot(checked(beginHomeward(d, tick + 1)), tick, changeCrossCountry);
  p.run(1);
  const adapter = {
    route: () => p.w,
    run: (n: number, ...ops: { command: CrossCommand }[]) => p.run(n, ...ops.map(c => c.command)),
  };
  return Object.assign(p, { adapter, pilot: homePilot(adapter) });
}

const volume = (volume: number) => ({ kind: "com", action: { kind: "volume", volume } } as const);

it("withholds a missed takeoff instruction and supports a fresh repeat", () => {
  const p = atHold("home");
  p.run(1, volume(0));
  p.call(requests.home);
  const missed = reviewAgain(p.w).tower.at(-1);
  expect(missed).toMatchObject({ status: "missed", revision: null, addressedTo: null, text: null });
  expect(p.w.sortie.radio.tower.heard).toBeNull();
  p.run(1, volume(50));
  p.call(go);
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBeNull();
  p.call(words.repeat);
  p.call(go);
  expect(departureAuthority(p.w.sortie.radio.tower).entry).toBe("takeoff");
});

it("rejects an active control, unfinished call or late level-off while the airplane keeps flying", () => {
  const p = depart(bridge);
  p.run(1, control({ kind: "hold", control: "pitch", value: .01 }));
  expect(refusal(beginHomeward(p.w, p.tick + 1))).toMatch(/Release/);
  expect(releaseAgain(p.w).sortie.plane.manual.pitch).toBe(0);
  const q = depart(bridge);
  q.run(1, { kind: "call", turn: q.w.sortie.radio.tower.turn, text: homeWords.change });
  expect(refusal(beginHomeward(q.w, q.tick + 1))).toMatch(/transmission/);
  q.run(1200);
  expect(typeof beginHomeward(q.w, q.tick + 1)).toBe("object");
  q.run(600);
  expect(refusal(beginHomeward(q.w, q.tick + 1))).toMatch(/Bridge/);
  expect(q.w.sortie.plane.vehicle.sample.systems.fuelL).toBeLessThan(bridge.sortie.plane.vehicle.sample.systems.fuelL);
  expect(q.w.sortie.limitation).toBeNull();
});

function patternRadio(p: Pick<ReturnType<typeof circuit>, "w" | "run" | "until">) {
  const a = () => p.w.previous.inbound;
  const say = (text: string): HomeCommand => ({ kind: "call", turn: a().radio.turn, text });
  function quiet() { p.until(() => !a().radio.tower.pending.pilot && !a().radio.tower.pending.tower, 800); }
  function call(text: string) { p.run(1, say(text)); quiet(); }
  return { a, say, call, quiet };
}

it("asks again for an incomplete midfield report and requires a new, measured full report", () => {
  const p = circuit();
  const { a, call, quiet } = patternRadio(p);
  quiet();
  call(words.rejoin);
  p.run(1, { kind: "guide", leg: "crosswind" });
  p.until(() => a().pattern.flight.air.positionM[1] < -800);
  p.run(1, { kind: "guide", leg: "downwind" });
  p.until(() => position(a().pattern).point === "midpoint");
  const start = p.w, tick = p.tick;
  const prompt = "Skyhawk 734KT, verify position, runway and intentions.";
  const missing = "Midfield left downwind Runway 27, N734KT.";
  call(missing);
  expect(compare(a()).calls.at(-1)?.text).toBe(prompt);
  expect(a().radio.tower.phase).toBe("report");
  expect(position(a().pattern).point).toBe("midpoint");
  call(words.midpoint);
  expect(a().radio.tower.phase).toBe("continue");
  expect(a().radio.tower.ledger).toEqual([]);

  for (const text of [missing, words.midpoint.replace("27", "18"), "Full stop, N734KT.",
    "Midfield left downwind 27 and 18, full stop, N734KT.", words.midpoint.replace("734", "743")]) {
    const q = pilot<typeof start, HomeCommand, HomeEvent>(start, tick, changeAlder);
    const radio = patternRadio(q);
    q.run(1, volume(0));
    radio.call(text);
    expect(radio.a().radio.tower.phase).toBe("report");
    expect(JSON.stringify(view(radio.a()))).not.toContain(prompt);
    q.until(() => position(radio.a().pattern).point !== "midpoint");
    q.run(1, volume(50));
    radio.call(words.midpoint);
    expect(radio.a().radio.tower.phase).not.toBe("continue");
    expect(radio.a().radio.tower.ledger).toEqual([]);
  }
});

it("does not reveal or credit a clipped left traffic instruction, and reopens a disputed readback", () => {
  const p = circuit();
  const { a, call, quiet } = patternRadio(p);
  p.run(29);
  p.run(1, volume(0));
  quiet();
  const clipped = compare(a()).calls[0];
  expect(clipped).toMatchObject({ revision: null, status: "partial", addressedTo: null });
  expect(clipped.text).not.toContain("left traffic");
  expect(JSON.stringify(view(a()))).not.toContain("make left traffic");
  expect(view(a()).arrival.availableGuide).not.toContain("quarry");
  p.run(1, volume(50));
  call(words.rejoin);
  expect(a().radio.tower.phase).toBe("entry");
  call(words.repeat);
  call(words.rejoin);
  expect(a().radio.tower.phase).toBe("report");
  call("Right traffic 18, report midfield downwind, N734KT and N743KT.");
  expect(a().radio.tower.phase).toBe("entry");
  call(words.rejoin);
  call(words.revised);
  expect(a().radio.tower.phase).toBe("entry");
  call(words.rejoin);
  expect(a().radio.tower.phase).toBe("report");
});

it("cannot clear crosswind with a readback ending in the turn interval", () => {
  const p = circuit();
  const turn = { kind: "guide", leg: "crosswind" } as const;
  p.run(1, turn);
  p.until(w => !!w.previous.inbound.limitation);
  expect(p.w.previous.inbound.limitation).toMatch(/Crosswind/);
  const q = circuit();
  const { a, say } = patternRadio(q);
  const speech = 8 * words.rejoin.split(" ").length + 4 * 5; // Five digits, simulated 150 wpm.
  q.run(p.tick - q.tick - speech, turn);
  q.run(speech, say(words.rejoin));
  expect(q.tick).toBe(p.tick);
  expect(a().radio.tower.journal.at(-1)).toMatchObject({ finished: p.tick, receipt: { status: "received" } });
  expect(a().limitation).toMatch(/Crosswind/);
});

it("requires a heard frequency change, readback and Center reply on the actual radios", () => {
  const c = homeward().pilot;
  const service = () => returnService(c.transit);
  const { beganAt, ground, captions } = c.seat;
  expect(beganAt).toBe(c.tick);
  expect(c.world.beganAt).toBeLessThan(beganAt);
  expect(ground.journal.some(row => row.source === "pilot")).toBe(true);
  expect(ground.journal.some(row => row.source === "pilot" && row.tick >= beganAt)).toBe(false);
  expect(captions.some(row => row.tick >= beganAt && row.channelKHz === 119850)).toBe(false);
  c.tune("122.450");
  c.call(homeWords.contact);
  expect(service()).toBe("tower");
  c.tune("119.850");
  c.run(1, volume(0));
  c.call(homeWords.change);
  expect(c.transit.radio.calls.at(-1)).toMatchObject({ status: "missed", text: null });
  expect(service()).toBe("tower");
  c.run(1, volume(50));
  c.call(homeWords.readback);
  expect(c.transit.radio.home?.acknowledged).toBeNull();
  c.call(words.repeat);
  expect(service()).toBe("center");
  c.call(homeWords.readback.replace("122.450", "122.550"));
  expect(c.transit.radio.home?.acknowledged).toBeNull();
  c.call(homeWords.readback);
  expect(c.transit.radio.home?.acknowledged).toBe(c.tick);
  c.tune("122.450");
  c.call(homeWords.contact.replace("734", "743"));
  expect(c.transit.radio.home?.service).toBeNull();
  c.run(1, volume(0));
  c.call(homeWords.contact);
  expect(service()).toBe("center");
  c.run(1, volume(50));
  c.call(centerWords.repeat);
  expect(service()).toBe("enroute");
  expect(c.transit.radio.home?.service).toBe(c.tick);
  expect(c.transit.radio.transfer).toBeNull();
});

it("flies an actual new circuit with a midfield report, landing, Echo and return to West", () => {
  const p = circuit();
  flyCircuit(p.adapter);
  const a = p.w.previous.inbound;
  expect(compare(a).calls.filter(c => c.speaker === "You").map(c => c.text)).toEqual([
    words.rejoin, words.midpoint, words.land,
  ]);
  expect(compare(a).unresolved).toEqual([]);
  expect(a.permissions.map(row => row.state)).toEqual(["open", "issued", "heard", "acknowledged", "used"]);
  expect(p.w.home?.sheet).toBeTruthy();
  expect(p.w.home?.contact.tick).toBe(a.permissions.at(-1)?.tick);
  expect(p.w.home?.contact.fraction).toBeCloseTo(.2264319, 6);
  expect(p.w.home?.traffic.exit).toBe("D");
  expect(p.w.home?.exit).toBe("E");
  expect(p.w.home?.aircraft.tick).toBe(p.tick);
  expect(p.w.home?.aircraft.surface.eastM).toBeCloseTo(-600, 6);
}, 60_000);

it("permits the climb on radio loss but does not let a late rejoin approve an earlier turn", () => {
  const p = circuit();
  flyCircuit(p.adapter, { onFinal() {
    // Replay an alternative from this immutable measured sample.
    const q = pilot<typeof p.w, HomeCommand, HomeEvent>(p.w, p.tick, changeAlder);
    q.run(240, volume(0), { kind: "goAround" });
    const a = q.w.previous.inbound;
    expect(a.permissions.at(-1)?.state).toBe("withdrawn");
    expect(a.pattern.flight.air.groundMps[2]).toBeGreaterThan(0);
    expect(view(a).arrival.availableGuide).toContain("crosswind");
    q.run(3600, { kind: "guide", leg: "crosswind" });
    expect(q.w.previous.inbound.limitation).toMatch(/Crosswind/);
    expect(q.w.previous.inbound.radio.tower.previous).toHaveLength(0);
  } });
}, 60_000);

it("keeps an earlier Copper reception in history but out of the new trip and its copies", () => {
  // Fly into Copper coverage briefly on the original leg. Do not ask
  // for a diversion. Both fields broadcast Alfa on distinct channels.
  const first = new Pilot();
  first.tune("125.325", 2);
  first.run(1, { kind: "course", magnetic: 177 });
  first.until(() => !!first.transit.radio.desk.copperAt);
  const old = first.transit.radio.desk.copperAt!;
  first.run(1, { kind: "course", magnetic: 357 });
  first.until(() => first.transit.radio.heard?.destination === "alder");
  first.call(centerWords.alder);
  first.until(() => first.world.log.now.point[1] >= -3 * 1852);
  first.run(1, { kind: "course", magnetic: null });
  first.continue();
  // First heard and copied on the Alder approach, outside both cruises.
  first.tune("124.600", 2);
  first.until(() => first.seat.ground.reportId !== null);
  const arrivalAt = first.tick;
  first.copy("Alfa");
  first.quarry();
  first.echo();
  first.west();
  const next = bravoWitness("home", first.alder.home!);
  const d = depart(checked(beginAgain(next, next.ramp.track.tick + 1)));
  d.run(1);
  flyDeparture({ depart: () => d.w, run: (n, ...ops) => d.run(n, ...ops.map(c => c.command)) });
  const p = homeward(d.w).pilot;
  const prior = (row: { tick: number; channelKHz: number }) =>
    row.tick === old && row.channelKHz === copper.atis.channelKHz;
  const original = reviewCrossCountry(first.world);
  expect(original.decision).toBeNull();
  expect(original.center.information).toEqual([
    { destination: "alder", issuedAt: 0, firstHeard: null, firstCopy: null },
    { destination: "copper", issuedAt: 0, firstHeard: old, firstCopy: null },
  ]);
  expect(original.center.tick).toBeLessThan(arrivalAt);
  expect(p.transit.radio.desk.alder.journal).toContainEqual(expect.objectContaining({ source: "atis", tick: arrivalAt }));
  expect(p.transit.radio.desk.alder.copies[0].tick).toBe(arrivalAt + 1);
  const start = reviewCrossCountry(p.world).center;
  expect(start.information).toEqual([
    { destination: "alder", issuedAt: 0, firstHeard: null, firstCopy: null },
    { destination: "copper", issuedAt: 0, firstHeard: null, firstCopy: null },
  ]);
  expect(start.copies).toEqual([]);
  expect(observeAgain(d.w).seat.captions.some(prior)).toBe(true);
  expect(p.seat.captions.some(prior)).toBe(false);
  expect(p.transit.radio.desk.copperAt).toBeNull();
  expect(p.seat.ground.reportId).toBeNull();
  p.run(1, { kind: "copy", turn: p.seat.ground.turn, reportId: old,
    notes: { code: "Alfa", time: "", runway: "27", notice: "", wind: "", altimeter: "" } });
  expect(p.seat.ground.copies).toEqual([]);
  p.copy("Alfa");
  expect(p.seat.ground.copies[0].reportId).toBeNull();
  expect(p.transit.radio.transfer).toBeNull();
  // COM 2 is still monitoring Alder. Its next full broadcast counts on
  // this leg, but cannot turn an unlinked Copper page into an Alder copy.
  p.until(() => p.seat.captions.some(c => c.channelKHz === 124600 && c.tick > start.tick && c.notice === null), 240);
  const latest = reviewCrossCountry(p.world).center;
  expect(latest.information[0]).toEqual({ destination: "alder", issuedAt: 0, firstHeard: p.tick, firstCopy: null });
  expect(latest.copies).toMatchObject([{ destination: "copper", reportId: null }]);

  // A genuine frequency handoff still works. Without a current Copper
  // report, claiming Alfa over Mill must not open the entry gate.
  p.call(homeWords.change);
  p.call(homeWords.readback);
  p.tune("122.450");
  p.call(homeWords.contact);
  p.run(1, { kind: "course", magnetic: 186 });
  p.until(() => p.transit.radio.heard?.destination === "copper");
  p.call(centerWords.copper);
  p.until(() => p.world.log.now.point[1] <= -14 * 1852);
  p.mill();
  p.call(copperWords.inbound);
  expect(p.copper.radio.heardAt).toBeNull();
  expect(p.copper.radio.grant).toBeNull();
  expect(p.copper.radio.entryAt).toBeNull();
}, 60_000);

it("measures South Fork from the actual Bridge handoff, with a separate Copper ATIS and Center record", () => {
  const p = homeward();
  const start = p.w.log.now;
  expect(start.point[0] / 1852).toBeCloseTo(-5, 1);
  // The 16 mm line-up offset persists on this calm, straight climb.
  expect(start.point[1]).toBeCloseTo(-.0159265, 6);
  flyHome(p.adapter, () => {
    expect(returnService(p.pilot.transit)).toBe("transferred");
    expect(p.pilot.transit.traffic.targets.tick).toBe(p.tick);
  });
  const { center, copper, navigation } = reviewCrossCountry(p.w);
  expect(center.calls.filter(c => c.speaker === "You").map(c => c.text)).toEqual([
    homeWords.change, homeWords.readback, homeWords.contact, centerWords.copper,
  ]);
  expect(copper!.copies).toHaveLength(1);
  const page = center.copies.find(c => c.destination === "copper")!;
  expect(center.copies).toEqual([page]);
  expect(center.information[1]).toEqual({ destination: "copper", issuedAt: 0, firstHeard: page.reportId, firstCopy: page.tick });
  expect(copper!.copies[0].reportId).toBe(page.reportId);
  expect(page.reportId).toBeGreaterThan(start.tick);
  expect(page.tick).toBeGreaterThan(page.reportId!);
  const [south, mill] = navigation.legs;
  expect(south).toMatchObject({ fix: "southFork", status: "within" });
  expect(south.missNm).toBeLessThan(.05);
  expect(south.forecast?.distanceNm).toBeCloseTo(Math.hypot(3, 14), 1);
  expect(south.observed!.minutes).toBeCloseTo((south.closest.tick - south.from.tick) / 1200, 7);
  expect(mill).toMatchObject({ fix: "mill", status: "within" });
  expect(navigation.marks[0].seen).toBe(false);
  expect(copper?.parkedAt).toBe(p.tick);
  expect(p.pilot.copper.wheels?.phase).toBe("shutdown");
}, 60_000);

it("withdraws a received grant, rejoins and continues through the second West visit to shutdown", () => {
  const p = circuit();
  const finals: number[] = [];
  flyCircuit(p.adapter, { goAround: true, onFinal() { finals.push(p.tick); } });
  const a = p.w.previous.inbound;
  expect(finals).toHaveLength(2);
  expect(a.permissions.filter(r => r.state === "withdrawn")).toEqual([
    { state: "withdrawn", tick: finals[0] + 1, circuit: 1 },
  ]);
  expect(a.permissions.filter(r => r.state === "used")).toEqual([
    { state: "used", tick: p.w.home?.contact.tick, circuit: 2 },
  ]);
  expect(a.permissions.filter(r => r.state === "acknowledged").map(r => r.tick)).toEqual(finals);
  expect(a.radio.tower.previous[0].some(row => row.retiredBy)).toBe(true);
  const next = bravoWitness("home", structuredClone(p.w.home!));
  const d = depart(checked(beginAgain(next, next.ramp.track.tick + 1)));
  d.run(1);
  flyDeparture({ depart: () => d.w, run: (n, ...ops) => d.run(n, ...ops.map(c => c.command)) });
  expect(d.w.sortie.radio.air.lastId.tower!).toBeGreaterThan(p.w.home!.radio.air.lastId.tower!);
  expect(d.w.sortie.plane.vehicle.sample.systems.fuelL).toBeLessThan(p.w.home!.aircraft.systems.fuelL);
  const q = homeward(d.w);
  flyHome(q.adapter);
  expect(q.w.log.now.fuelL).toBeCloseTo(49.4155893, 5);
  q.pilot.shutdown();
  expect(q.pilot.copper.end).toBe("secured");
  expect(q.w.log.now.tick).toBe(q.tick);
  expect(q.pilot.copper.radio.air.tick).toBe(q.tick);
  expect(q.pilot.copper.plane.vehicle.sample.indications.tick).toBe(q.tick);
}, 90_000);
