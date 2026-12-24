// Simulation only. Alder Bend v1, docs/product/flight/{contracts,field,evidence}.md
// A1/U1 and docs/product/radio.md. The taxi notes cite FAA AIM Change 3,
// July 9, 2026 §4-3-18. Ask an instructor to confirm the current edition,
// station responsibilities, amendment wording and what must be read back.
// These gates are exercise rules. Actual position, motion and separation live elsewhere.
import { field, instructions, trainer } from "./fixtures/localLesson";
import { parked, stepMs } from "./session";

export type ClearanceAction = Readonly<{
  kind: "taxi" | "cross" | "holdShort" | "lineUpAndWait" | "takeoff" | "land";
  runway: string; // Full designator and side. For taxi, a geographic reference only.
  at: string;
  from: string;
  limit: string;
}>;

export type ClearanceRef = Readonly<{
  aircraft: string;
  station: string;
  channelKHz: number;
  revision: string;
}>;

type Scope = "movement" | "restriction";
export type Instruction = ClearanceRef & Readonly<{
  source: "controller";
  scope: Scope;
  replaces: string | null;
  actions: readonly ClearanceAction[]; // Empty only for an explicit cancellation.
}>;

type Delivery = "received" | "blocked" | "partial" | "missed";
type RecordEntry = Readonly<{
  instruction: Instruction;
  retiredBy: string | null;
  delivery: "pending" | Delivery;
  transmission: number;
  acknowledged: boolean;
  next: number; // Progress along the issued path, including any completed common prefix.
}>;

// Controller/review data only. Pass readClearance() and separately recorded
// heard fragments to the seat. The session journals turns, ticks and branches.
export type ClearanceLedger = readonly RecordEntry[];

const ground = { station: parked.world.station, channelKHz: parked.world.channelKHz };
const tower = { station: "Alder Bend Tower", channelKHz: 119850 };
function script(
  issuer: Pick<ClearanceRef, "station" | "channelKHz">, revision: string, replaces: string | null,
  actions: readonly ClearanceAction[], scope: Scope = "movement",
): Instruction {
  return Object.freeze({
    source: "controller", aircraft: parked.world.callsign, ...issuer, revision, replaces, scope,
    actions: Object.freeze(actions.map(action => Object.freeze({ ...action }))),
  });
}

const alpha = { kind: "taxi", runway: "27", at: "A", from: "park", limit: "west" } as const;
const hold18 = { kind: "holdShort", runway: "18", at: "A", from: "west", limit: "a18w" } as const;
const hold27 = { kind: "holdShort", runway: "27", at: "B", from: "b", limit: "b27" } as const;
const lineUp = { kind: "lineUpAndWait", runway: "27", at: "B", from: "b", limit: "line27" } as const;
const takeoff = { kind: "takeoff", runway: "27", at: "B", from: "b", limit: "departure" } as const;
const onward: readonly ClearanceAction[] = [
  { kind: "cross", runway: "18", at: "A", from: "west", limit: "clear" },
  { kind: "taxi", runway: "27", at: "A", from: "clear", limit: "corner" },
  { kind: "taxi", runway: "27", at: "B", from: "corner", limit: "b" },
  hold27,
];

// G1 names departure runway 27. G2 mentions 18 only as the hold on Alpha.
// Its taxi term adds no departure assignment or separate readback detail.
export const G1 = script(ground, "G1", null, [alpha, ...onward]);
export const G2 = script(ground, "G2", "G1", [{ ...alpha, runway: "18" }, hold18]);

// Private parking exercise. Foxtrot's briefing stop is on the straight,
// 20 m beyond the Echo merge. A route from Delta includes the link from
// Delta to that merge. Neither route grants another runway crossing.
export const foxtrotStop = Object.freeze([field.points.eJoin[0] - 20, field.points.eJoin[1]] as const);
function inbound(exit: "D" | "E") {
  const delta = exit === "D";
  const turn = delta ? "dTurn" : "eTurn";
  return script(ground, delta ? "inDelta" : "inEcho", null, [
    { kind: "taxi", runway: "27", at: exit, from: delta ? "dClear" : "eClear", limit: turn },
    { kind: "taxi", runway: "27", at: "F", from: turn, limit: "fStop" },
    { kind: "taxi", runway: "27", at: "F", from: "fStop", limit: "park" },
  ]);
}
function alternate(replaces: "inDelta" | "inEcho") {
  return script(ground, replaces === "inDelta" ? "altDelta" : "altEcho", replaces, [
    { kind: "taxi", runway: "27", at: "F", from: "fStop", limit: "alternate" },
  ]);
}

// Only the scenario can author instructions. The separate restriction and
// isolated Tower fixtures test scope and substitution without changing the route.
export const clearances = Object.freeze({
  G1, G2,
  inDelta: inbound("D"), inEcho: inbound("E"),
  altDelta: alternate("inDelta"), altEcho: alternate("inEcho"),
  G3: script(ground, "G3", "G2", onward),
  charlieStop: script(ground, "charlieStop", "G1", [
    { kind: "taxi", runway: "27", at: "A", from: "clear", limit: "east" },
    { kind: "taxi", runway: "27", at: "C", from: "east", limit: "c" },
    { kind: "holdShort", runway: "27", at: "C", from: "c", limit: "c27" },
  ]),
  cancelG1: script(ground, "cancelG1", "G1", []),
  holdCharlie: script(ground, "holdCharlie", null, [
    { kind: "holdShort", runway: "27", at: "C", from: "c", limit: "c27" },
  ], "restriction"),
  holdAlpha: script(ground, "holdAlpha", null, [hold18], "restriction"),
  releaseAlpha: script(ground, "releaseAlpha", "holdAlpha", [], "restriction"),
  lineUp: script(tower, "lineUp", null, [lineUp]),
  takeoff: script(tower, "takeoff", null, [takeoff]),
  // A separate Tower sequence after a hold. Entering under lineup spends
  // only that term. A subsequent takeoff starts from the verified line.
  towerHold: script(tower, "towerHold", null, [hold27]),
  towerLineUp: script(tower, "towerLineUp", "towerHold", [lineUp]),
  towerTakeoff: script(tower, "towerTakeoff", "towerLineUp", [{ ...takeoff, from: "line27" }]),
  cancelLineUp: script(tower, "cancelLineUp", "towerLineUp", []),
  cancelTakeoff: script(tower, "cancelTakeoff", "takeoff", []),
  cancelTowerTakeoff: script(tower, "cancelTowerTakeoff", "towerTakeoff", []),
  land: script(tower, "land", null, [
    { kind: "land", runway: "27", at: "threshold27", from: "final", limit: "rollout" },
  ]),
});
const scripts = Object.values(clearances);

function sameRef(a: ClearanceRef, b: ClearanceRef) {
  return a.revision === b.revision && a.aircraft === b.aircraft
    && a.station === b.station && a.channelKHz === b.channelKHz;
}

function sameAction(a: ClearanceAction, b: ClearanceAction) {
  return a.kind === b.kind && a.runway === b.runway && a.at === b.at
    && a.from === b.from && a.limit === b.limit;
}

function current(ledger: ClearanceLedger, ref: ClearanceRef) {
  return ledger.find(row => !row.retiredBy && sameRef(row.instruction, ref));
}

function update(ledger: ClearanceLedger, row: RecordEntry, patch: Partial<RecordEntry>): ClearanceLedger {
  return ledger.map(entry => entry === row ? { ...entry, ...patch } : entry);
}

// A terminal rehearsal boundary is neither an ATC cancellation nor another
// instruction. Keep every historical detail, including independent holds.
const ended = "attempt-ended";
export function closeMovement(ledger: ClearanceLedger): ClearanceLedger {
  const active = ledger.find(row => !row.retiredBy && row.instruction.scope === "movement");
  return active ? update(ledger, active, { retiredBy: ended }) : ledger;
}

export type GroundPose = Readonly<{
  eastM: number;
  northM: number;
  headingTrueDeg: number;
  speedMps: number;
}>;

// These are measured stops, separate from the runway boundary. Allow
// 10 cm of stopping error and 0.05° of heading error at these anchors.
function stoppedAt(pose: GroundPose | undefined, [x, y]: readonly number[], heading: number) {
  return !!pose && pose.speedMps === 0 && Math.hypot(pose.eastM - x, pose.northM - y) <= 0.1
    && Math.abs(pose.headingTrueDeg - heading) <= 0.05;
}

const charlie = instructions.find(script => script.revision === "charlieStop")!.trigger!;

// The crossing cursor alone cannot tell us whether the turn is still ahead.
// This fixture models only straight, eastbound travel on Alpha. Allow the
// 5 s notice, one sampling tick and braking budget in flight/field.md.
export function beforeCharlie(pose?: GroundPose) {
  if (!pose || pose.northM !== field.points.clear[1] || pose.headingTrueDeg !== 90) return false;
  const { eastM, speedMps: speed } = pose;
  if (!Number.isFinite(eastM) || !Number.isFinite(speed) || speed < 0 || speed > trainer.surface.taxiMps) return false;
  const braking = trainer.surface.coastMps2 + trainer.surface.brakeMps2;
  const budget = speed * (5 + stepMs / 1000) + speed ** 2 / (2 * braking);
  return eastM >= charlie.xM && eastM - trainer.tailM > field.holds.a18e.line[0]
    && eastM + trainer.noseM + budget < field.points.east[0];
}

/** Controller model only. A repeat is another transmission of the same issue.
 * Rejection leaves the snapshot identical, including its consumption cursor. */
export function issue(ledger: ClearanceLedger, candidate: Instruction, pose?: GroundPose): ClearanceLedger {
  const instruction = scripts.find(script => sameRef(script, candidate));
  if (!instruction || candidate.source !== "controller" || instruction.scope !== candidate.scope
    || (instruction.scope === "movement" && ledger.some(row => row.retiredBy === ended))
    || instruction.replaces !== candidate.replaces || !Array.isArray(candidate.actions)
    || instruction.actions.length !== candidate.actions.length
    || instruction.actions.some((action, i) => !candidate.actions[i] || !sameAction(action, candidate.actions[i]))
    || ledger.some(row => row.instruction.revision === instruction.revision)) return ledger;

  const prior = ledger.find(row => !row.retiredBy && row.instruction.scope === instruction.scope);
  if ((prior?.instruction.revision ?? null) !== instruction.replaces) return ledger;
  // The scenario schedules G2 before entry. Reject it if the crossing is
  // already spent. G3 begins at the new stop with a fresh crossing.
  const next = instruction === G2 && prior ? prior.next : 0;
  if (next > 1) return ledger;
  if (instruction === clearances.inDelta && !stoppedAt(pose, field.points.dClear, 180)) return ledger;
  if (instruction === clearances.inEcho && !stoppedAt(pose, field.points.eClear, 180)) return ledger;
  if (instruction === clearances.altDelta || instruction === clearances.altEcho) {
    if (!prior?.acknowledged || prior.next !== 2 || !stoppedAt(pose, foxtrotStop, 270)) return ledger;
  }
  if (instruction === clearances.G3 && (prior?.next !== 1 || !prior.acknowledged)) return ledger;
  if (instruction === clearances.charlieStop && (prior?.next !== 2 || !prior.acknowledged || !beforeCharlie(pose))) return ledger;
  if (instruction === clearances.towerLineUp || instruction === clearances.towerTakeoff) {
    const expected = instruction === clearances.towerLineUp ? 0 : 1;
    if (!prior?.acknowledged || prior.delivery !== "received" || prior.next !== expected) return ledger;
  }
  if (instruction.station === tower.station && !instruction.actions.length && prior?.next !== 0) return ledger;
  const history = prior ? update(ledger, prior, { retiredBy: instruction.revision }) : ledger;
  return [...history, {
    instruction, retiredBy: null, delivery: "pending", transmission: 0, acknowledged: false, next,
  }];
}

/** The radio supplies the addressed transmission number, starting at one.
 * Only a fresh repeat can resolve a gap. Replaying a recording never calls this. */
export function deliver(
  ledger: ClearanceLedger, ref: ClearanceRef, delivery: Delivery, transmission = 1,
): ClearanceLedger {
  const row = current(ledger, ref);
  if (!row || row.delivery === "received" || transmission !== row.transmission + 1) return ledger;
  return update(ledger, row, { delivery, transmission });
}

/** Called by the model only after complete comparison against this received
 * revision. Raw pilot words and guessed station identities have no role here. */
export function acknowledge(ledger: ClearanceLedger, ref: ClearanceRef): ClearanceLedger {
  const row = current(ledger, ref);
  return row?.delivery === "received" && !row.acknowledged
    ? update(ledger, row, { acknowledged: true }) : ledger;
}

export function readClearance(ledger: ClearanceLedger, scope: Scope = "movement") {
  const row = ledger.find(entry => !entry.retiredBy && entry.instruction.scope === scope);
  if (!row) return { status: "none" } as const;
  if (row.delivery === "pending") return { status: "pending" } as const;
  if (row.delivery !== "received") {
    return { status: "clarify", prompt: "Ask the controller to say again." } as const;
  }
  if (!row.instruction.actions.length) return { status: "cancelled" } as const;
  return { status: "received", instruction: row.instruction, acknowledged: row.acknowledged } as const;
}

/** Can this scenario progress? The record above separately shows what was
 * issued. An unanswered or blocked change must never signal an allowed move. */
export function checkAction(ledger: ClearanceLedger, ref: ClearanceRef, action: ClearanceAction) {
  if (ledger.some(entry => !entry.retiredBy && entry.delivery !== "received")) return "clarify";
  const row = current(ledger, ref);
  if (!row) return "not-issued";
  const index = row.instruction.actions.findIndex(term => sameAction(term, action));
  if (index < 0) return "not-issued";
  if (action.kind === "holdShort") return "restricted";
  if (index < row.next) return "used";
  if (index > row.next) return "out-of-order";
  // A conflicting hold in effect at any point since this issuance disputes
  // the crossing. Withdrawing the hold cannot serve as a fresh grant.
  if (action.kind !== "taxi" && ledger.some(entry => {
    if (entry.instruction.scope !== "restriction") return false;
    const released = ledger.findIndex(item => item.instruction.revision === entry.retiredBy);
    if (released >= 0 && released < ledger.indexOf(row)) return false;
    return entry.instruction.actions.some(term =>
      term.kind === "holdShort" && term.runway === action.runway && term.at === action.at,
    );
  })) return "clarify";
  return row.acknowledged ? "available" : "readback";
}

/** Record verified use once. Never called for a readback or a proposed route. */
export function consume(ledger: ClearanceLedger, ref: ClearanceRef, action: ClearanceAction): ClearanceLedger {
  if (checkAction(ledger, ref, action) !== "available") return ledger;
  const row = current(ledger, ref)!;
  return update(ledger, row, { next: row.next + 1 });
}
