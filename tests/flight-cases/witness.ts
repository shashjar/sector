// Independent observer. Only types come from the simulator. Survey
// values and control integrals are from the field and Trainer A documents.
import assert from "node:assert/strict";
import type { ClearanceLedger } from "@/lib/practice/flight/clearances";
import type { HomeReview, World } from "@/lib/practice/flight/homePhase";

type Stamp = {
  id: string; aircraft: string; issuer: string; terms: string;
  issued: number; partial?: number; heard?: number; acknowledged?: number; retired?: string;
};

function near(actual: number, expected: number, error: number, name: string) {
  assert(Math.abs(actual - expected) <= error, name + ": " + actual + " vs " + expected);
}

// Track physical modes independently of the labels in the review.
function movement({ home, previous: { inbound, previous: { ramp, outbound } } }: World) {
  if (home) return { phase: home.phase, body: home.aircraft.surface };
  if (inbound) return { phase: inbound.pattern.going ? "go-around" : "arrival", body: inbound.pattern.flight.air };
  if (!outbound) return { phase: "ramp", body: ramp.track.aircraft };
  const vehicle = outbound.plane.vehicle;
  if (vehicle.mode === "taxi") return { phase: "line-up", body: vehicle.sample.surface };
  if (vehicle.mode === "air") return { phase: "outbound", body: vehicle.sample.air };
  const { motion } = vehicle.sample;
  if (motion.kind === "air") return { phase: "lift-off", body: motion.air };
  return { phase: motion.surface.speedMps ? "rolling" : "aligned", body: motion.surface };
}

export function witness() {
  let lastTick = 0, east = -600, north = -260, height = 0, fuel = 79.89833;
  const stamps = new Map<string, Stamp>();
  const phases: string[] = [];
  const limits: number[] = [];
  let previous: ClearanceLedger | undefined;
  function changes(rows: ClearanceLedger, tick: number) {
    if (previous === rows) return;
    previous = rows;
    assert.equal(new Set(rows.map(r => r.instruction.revision)).size, rows.length, "Duplicated issue");
    for (const row of rows) {
      const { revision: id, aircraft, station, channelKHz, actions } = row.instruction;
      assert(row.instruction.source === "controller" && row.instruction.scope === "movement", "Wrong source");
      const issuer = station + " " + channelKHz;
      const terms = actions.map(a => a.kind + a.runway + "@" + a.at).join(" ");
      const stamp: Stamp = stamps.get(id) ?? { id, aircraft, issuer, terms, issued: tick };
      assert(stamp.aircraft === aircraft && stamp.issuer === issuer && stamp.terms === terms,
        "Changed existing clearance " + id + " at " + tick);
      if (row.delivery === "partial") stamp.partial ??= tick;
      if (row.delivery === "received") stamp.heard ??= tick;
      if (row.acknowledged) stamp.acknowledged ??= tick;
      if (row.retiredBy) stamp.retired = row.retiredBy;
      stamps.set(id, stamp);
    }
  }
  function sample(w: World, tick: number) {
    const { home, previous: { inbound, previous: { ramp, outbound } } } = w;
    const active = home ?? inbound ?? outbound;
    const radio = active?.radio ?? ramp.station;
    const aircraft = home?.aircraft ?? (inbound ?? outbound)?.plane.vehicle.sample;
    const panel = aircraft?.indications ?? ramp.instruments;
    const systems = aircraft?.systems ?? ramp.airplane.systems;
    if (tick !== ++lastTick || radio.air.tick !== tick || panel.tick !== tick ||
      (aircraft?.tick ?? ramp.track.tick) !== tick || (active && active.traffic.targets.tick !== tick)) {
      throw Error("Clock gap at " + tick);
    }
    const { body, phase } = movement(w);
    const [x, y, z] = "positionM" in body ? body.positionM : [body.eastM, body.northM, 0];
    if (!(Math.hypot(x - east, y - north, z - height) <= 2.9)) throw Error("Displacement above 58 m/s at " + tick);
    if (x !== panel.positionM[0] || y !== panel.positionM[1]) throw Error("Stale panel position at " + tick);
    east = x;
    north = y;
    height = z;
    const c = systems.controls;
    if (c.ignition !== "off" && c.fuelValve && c.mixture === "run") fuel -= (6 + 24 * c.throttle) / 72000;
    near(systems.fuelL, fuel, 1e-7, "Fuel at " + tick);
    changes(home?.radio.route.ledger ?? (inbound ?? outbound)?.radio.tower.ledger ?? ramp.station.ground.ledger, tick);
    if (inbound?.traffic.leader.occupies.includes("27") && !home) {
      assert.equal(inbound.radio.tower.ledger.length, 0, "Issued while occupied");
    }
    if (phase !== phases.at(-1)) phases.push(phase);
    if (!home) return;
    // Each limit is reached on a straight. Points are the seat datum.
    if (!limits.length && x - 2 <= 60) limits.push(tick);
    if (limits.length === 1 && x + 6.2 < -60) limits.push(tick);
    if (limits.length === 2 && y + 6.2 < -60) limits.push(tick);
    if (home.exit && limits.length < 3) throw Error("Clear with tail in 27");
  }
  return {
    sample,
    report: (review: HomeReview) => ({ phases, limits, stamps: [...stamps.values()], review, lastTick }),
  };
}

type Proof = ReturnType<ReturnType<typeof witness>["report"]>;
const terms = {
  G1: "taxi27@A cross18@A taxi27@A taxi27@B holdShort27@B", G2: "taxi18@A holdShort18@A",
  G3: "cross18@A taxi27@A taxi27@B holdShort27@B",
  towerHold: "holdShort27@B", towerLineUp: "lineUpAndWait27@B", towerTakeoff: "takeoff27@B", land: "land27@threshold27",
  inEcho: "taxi27@E taxi27@F taxi27@F", inDelta: "taxi27@D taxi27@F taxi27@F",
};

// Exact words for these two authored traces only. A paraphrase can be
// valid in a different test. Do not import the controller or pilot script
// here, or normalize a lost word, added suffix or second call sign.
const exchange: Record<string, readonly [string, string]> = {
  G1: [
    "Skyhawk 734KT, Runway 27, taxi via Alpha, Bravo. Cross Runway 18 at Alpha. Hold short of Runway 27.",
    "Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.",
  ],
  G2: [
    "Skyhawk 734KT, amended taxi instructions, taxi via Alpha, hold short of Runway 18.",
    "Alpha, hold short of runway 18, N734KT.",
  ],
  G3: [
    "Skyhawk 734KT, cross Runway 18 at Alpha, taxi via Alpha, Bravo. Hold short of Runway 27 at Bravo.",
    "Cross Runway 18 at Alpha, taxi via Alpha, Bravo, hold short of 27 at Bravo, N734KT.",
  ],
  towerHold: ["Skyhawk 734KT, hold short of Runway 27.", "Hold short of Runway 27, N734KT."],
  towerLineUp: ["Skyhawk 734KT, Runway 27, line up and wait.", "Runway 27, line up and wait, N734KT."],
  towerTakeoff: ["Skyhawk 734KT, Runway 27, cleared for takeoff.", "Runway 27, cleared for takeoff, N734KT."],
  land: ["Skyhawk 734KT, Runway 27, cleared to land.", "Runway 27, cleared to land, N734KT."],
  inDelta: ["Skyhawk 734KT, taxi to West ramp via Delta, Foxtrot.", "Taxi to West ramp via Delta Foxtrot, N734KT."],
  inEcho: ["Skyhawk 734KT, taxi to West ramp via Echo, Foxtrot.", "Taxi to West ramp via Echo Foxtrot, N734KT."],
};

export function verify({ stamps, phases, limits, lastTick, review }: Proof, amended: boolean) {
  const { ground, tower, events, arrival, home } = review;
  assert(!review.supplied && arrival && home, "Incomplete handoff");
  const route = amended ? ["G1", "G2", "G3"] : ["G1"];
  const taxi = amended ? "inDelta" : "inEcho";
  const towerIds = ["towerHold", "towerLineUp", "towerTakeoff", "land"];
  assert.deepEqual(stamps.map(r => r.id), [...route, ...towerIds, taxi], "Unexpected clearance");
  for (const s of stamps) {
    assert.equal(s.aircraft, "N734KT", "Wrong aircraft");
    assert.equal(s.issuer, towerIds.includes(s.id) ? "Alder Bend Tower 119850" : "Alder Bend Ground 121700", "Wrong service");
    assert.equal(s.terms, terms[s.id as keyof typeof terms], "Changed authority");
    assert(s.heard && s.acknowledged && s.issued < s.heard && s.heard < s.acknowledged, "Unproven readback " + s.id);
  }
  const stamp = (id: string) => stamps.find(s => s.id === id)!;
  // Require independent cockpit evidence for every claimed receipt. A
  // ledger marked "received" without actual words in review is a defect.
  for (const id of route) {
    const { heard, acknowledged } = stamp(id);
    const row = ground.ground.journal.find(l => l.tick === heard && l.source === "ground");
    assert(row?.channelKHz === 121700 && !row.partial, "Missing Ground receipt");
    assert.equal(row.text, exchange[id][0], "Changed Ground receipt");
    const readback = ground.ground.journal.filter(l => l.source === "pilot" && l.tick > heard! && l.tick <= acknowledged!);
    assert.deepEqual(readback.map(l => [l.channelKHz, l.text]), [[121700, exchange[id][1]]], "Changed Ground readback");
  }
  for (const id of [...towerIds, taxi]) {
    const s = stamp(id);
    const calls: NonNullable<HomeReview["home"]>["calls"] =
      id === taxi ? home.calls : id === "land" ? arrival.calls : tower;
    const heard = calls.find(c => c.finished === s.heard);
    const ack = calls.find(c => c.finished === s.acknowledged);
    assert(heard?.status === "received" && heard.speaker === (id === taxi ? "Ground" : "Tower")
      && heard.channelKHz === (id === taxi ? 121700 : 119850), "Missing receipt");
    assert.equal(heard.text, exchange[id][0], "Changed receipt " + id);
    assert(ack?.status === "received" && ack.speaker === "You" && ack.channelKHz === heard.channelKHz, "Missing pilot transmission");
    assert.equal(ack.text, exchange[id][1], "Changed readback " + id);
  }
  assert.deepEqual([stamp("G1").issued, stamp("G1").heard, stamp("G1").acknowledged], [293, 473, 629]);
  if (amended) {
    assert.equal(stamp("G1").retired, "G2");
    assert.equal(stamp("G2").retired, "G3");
    assert(stamp("G2").partial! < stamp("G2").heard! && stamp("G2").acknowledged! < stamp("G3").issued);
  }
  const crossing = ground.events.filter(e => e.kind === "crossing" || e.kind === "tail-clear");
  assert.deepEqual(crossing.map(e => e.place), ["a18w", "a18e"]);
  assert(stamp(route.at(-1)!).acknowledged! < crossing[0].tick);
  near(crossing[0].eastM, -62, .2, "Nose at 18");
  assert(crossing[1].eastM - 6.2 > 60, "Tail still on 18");
  if (!amended) assert.deepEqual(crossing.map(e => e.tick), [3420, 4062]);
  assert.equal(ground.surface.speedMps, 0);
  assert.equal(ground.events.at(-1)?.place, "b27");
  assert.equal(ground.events.at(-1)?.kind, "hold");
  near(ground.surface.northM, -69.816, .001, "Bravo");
  const entry = events.find(e => e.detail.startsWith("27 boundary"))!;
  const roll = events.find(e => e.detail.startsWith("First roll"))!;
  const release = events.find(e => e.detail === "Mains released")!;
  assert(stamp("towerLineUp").acknowledged! < entry.tick && entry.tick < stamp("towerTakeoff").issued);
  assert(stamp("towerTakeoff").acknowledged! < roll.tick);
  assert(tower.some(t => t.text === "Skyhawk 347KT, Runway 27, cleared for takeoff."
    && t.speaker === "Tower" && t.addressedTo === "other" && t.status === "received"));
  assert.equal(release.tick - roll.tick + 1, 378);
  // Independent Bravo fuel calculation in throttle-ticks.
  const elapsed = ground.events.at(-1)!.tick + 1;
  const taxiPower = .3 * (amended ? 600 : 400) + .1 * ((amended ? 2525 + 4550 : 7200) + 158 + 424 + 276);
  near(events[0].fuelL, 79.89833 - (6 * elapsed + 24 * (taxiPower + .5 * 101)) / 72000, 1e-8, "Bravo fuel");
  near(release.eastM, 854.816 - .9 * 18.9 ** 2, .001, "Rotation");
  near(roll.fuelL - release.fuelL, 377 * 30 / 72000, 1e-8, "Roll burn");
  assert.deepEqual(review.unresolved, ["Bridge · Visual identification unconfirmed.", "Dam · Visual identification unconfirmed."]);
  assert(review.landmarks.length === 2 && review.landmarks.every(l => l.withinTick && l.distanceM <= 463));
  near(events.at(-1)!.altitudeFtMsl, 3300, 50, "Return altitude");
  assert.deepEqual(arrival.permissions.map(a => a.state), [
    "open", ...(amended ? ["withdrawn", "open"] : []), "issued", "heard", "acknowledged", "used",
  ], "Unjustified arrival authority");
  const land = stamp("land");
  assert.deepEqual(arrival.permissions.slice(-4).map(a => a.tick),
    [land.issued, land.heard, land.acknowledged, home.contact.tick]);
  assert.equal(arrival.circuits, amended ? 2 : 1);
  assert.deepEqual(arrival.trafficReports.map(t => t.claim), ["unseen"]);
  assert(arrival.assisted && home.assisted);
  assert.equal(arrival.touchdown?.reason, null);
  const { fraction, eastM, speedMps } = home.contact;
  assert(fraction > 0 && fraction < 1 && speedMps > 27 && speedMps < 31);
  const first = home.events[0].surface;
  near(first.eastM, eastM - speedMps * .05 * (1 - fraction), 1e-7, "Fractional contact");
  assert.deepEqual(phases, [
    "ramp", "line-up", "aligned", "rolling", "lift-off", "outbound", "arrival",
    ...(amended ? ["go-around", "arrival"] : []),
    "rollout", "exit", "stopped", "taxi", "foxtrot", "parking", "shutdown",
  ], "Motion history");
  assert.deepEqual(limits, [home.entered18, home.cleared18, home.cleared27], "Physical occupancy");
  assert(limits[2] < stamp(taxi).issued && stamp(taxi).acknowledged! < home.events.find(e => e.detail.startsWith("Assisted taxi"))!.tick);
  assert.deepEqual([home.route.issued, home.route.heard, home.route.readback],
    [stamp(taxi).issued, stamp(taxi).heard, stamp(taxi).acknowledged]);
  near(home.distanceM, eastM + first.northM + 980 + 40 * Math.PI, .05, "Stand distance");
  near(home.surface.eastM, -600, .001, "Stand east");
  near(home.surface.northM, -260, .001, "Stand north");
  assert.equal(home.tick, lastTick);
  assert(home.end === "secured" && home.surface.speedMps === 0 && home.surface.parkingBrake && home.engine === "stopped"
    && !home.unresolved.length && home.checks.length === 3 && home.checks.every(c => c.state === "Verified"), "False completion");
}
