// Alder Bend, fictional. See docs/product/chair-flight.md. This lesson never
// requests movement, audio, a provider, storage or the live receiver.
import {
  discardAirtime, scheduleAirtime, startAirtime, stepAirtime,
  type Airtime, type Caption, type Transmission,
} from "./airtime";
import { readClearance, type GroundPose } from "./clearances";
import { changeCom, routeCom, startCom, type ComControl, type ComState } from "./com";
import { field, services } from "./fixtures/localLesson";
import {
  changeGround, observeGround, startGround, type GroundCommand, type GroundSeat, type GroundTransmission, type GroundWorld,
} from "./ground";
import type { Assessment, Track } from "./ground-route";
import { atWest } from "./parking/stand";
import { createSession, parked, type Due, type Evidence, type Model } from "./session";

const groundKHz = services.ground.channelKHz;
const loopTicks = 240; // The station repeats the same report every 12 seconds.
export const briefLimit = 320;
export const noteVersions = 16;

type Traffic = Transmission & { source: "other" };
type Signal = GroundTransmission | Traffic;
export type ParkedEvent = "traffic" | "amend";
type Note = Readonly<{ tick: number; text: string }>;

export type StationCommand = GroundCommand
  | { kind: "note"; after: number; text: string }
  | { kind: "brief"; turn: GroundSeat["turn"]; text: string };

export type ParkedCommand = StationCommand | { kind: "com"; action: ComControl };

// The desk exercise owns its own radios. In a seated rehearsal the instrument
// stack owns them. Pass the current paths at each change, never mirror a COM.
type World = GroundStation & Readonly<{ com: ComState }>;
export type GroundStation = Readonly<{
  ground: GroundWorld;
  air: Airtime<Signal>;
  busy: readonly number[];
  // All audible captions for review, bounded by the station profile plus
  // the two competing signals. The radio separately bounds its replay list.
  captions: readonly Caption[];
  notes: readonly Note[];
  brief: Note | null;
}>;

function understood(ground: GroundWorld, revision: "G1" | "G2") {
  const row = readClearance(ground.ledger);
  return row.status === "received" && row.instruction.revision === revision && row.acknowledged;
}

export function observeStation(world: GroundStation, com: ComState) {
  const { ground, air, busy, captions, brief } = world;
  // A controller's pending reply on an unmonitored frequency is private.
  // A pilot can still choose to transmit on a busy channel.
  const { turn, position, journal, copies, notice, ended, reportId } = observeGround(ground);
  const seat = { turn, position, journal, copies, notice, ended, reportId, busy: !!ground.pending.pilot };
  return {
    // Keep the radio occupied until the slot finishes. Losing the selected
    // transmitter ends this call even if power returns before its last word.
    interrupted: air.pending.some(slot => slot.transmission === ground.pending.pilot && slot.unkeyed),
    ground: seat, com, busy, captions, notes: world.notes, playback: { history: air.history },
    canBrief: ground.profile === "parked" && understood(ground, "G2") && !seat.busy && !brief, brief,
  } as const;
}
export function observeParked(world: World) {
  return observeStation(world, world.com);
}
export type ParkedSeat = ReturnType<typeof observeParked>;

function pilot(world: GroundStation, command: StationCommand, tick: number, com: ComState): GroundStation {
  if (command?.kind === "note") {
    const { text, after } = command;
    if (after !== world.notes.length || after >= noteVersions || typeof text !== "string"
      || !text.trim() || text.length > briefLimit) return world;
    return { ...world, notes: [...world.notes, { tick, text }] };
  }

  if (command?.kind === "brief") {
    const { text, turn } = command;
    if (turn !== world.ground.turn || !observeStation(world, com).canBrief || typeof text !== "string"
      || !text.trim() || text.length > briefLimit) return world;
    return { ...world, brief: { tick, text } };
  }

  // Submit only actual pilot controls. Never forward an arbitrary model event,
  // a claimed channel, an asserted receipt or a position supplied by the UI.
  if (command?.kind !== "call" && command?.kind !== "copy") return world;
  const ground = changeGround(world.ground, command.kind === "copy" ? command : {
    kind: "call", turn: command.turn, text: command.text, channelKHz: routeCom(com).transmit?.channelKHz ?? null,
  }, tick);
  return ground === world.ground ? world : { ...world, ground };
}

// The exact objects are shared by the two models, including after a fork.
// Superseded Ground answers cannot survive in the radio. Other receivers,
// competing traffic and their evidence retain their own lifetimes.
function connect(air: Airtime<Signal>, ground: GroundWorld, com: ComState) {
  const ended = observeGround(ground).ended;
  for (const { transmission: tx } of air.pending) {
    if (ended || (tx.source !== "other" && ground.pending[tx.source] !== tx)) air = discardAirtime(air, tx);
  }
  for (const tx of Object.values(ground.pending)) {
    if (tx && tx.id > (air.lastId[tx.source] ?? -1)) air = scheduleAirtime(air, tx, com);
  }
  return air;
}

// G2 loses the action at [76, 100) to a competing call. The pilot must
// request a repeat to recover the words. Replays contain only heard text.
function interference(air: Airtime<Signal>, com: ComState, tick: number) {
  return scheduleAirtime<Signal>(air, {
    source: "other", id: (air.lastId.other ?? 0) + 1, tick, text: "N743KT.", channelKHz: groundKHz,
  }, com, { start: tick + 76, duration: 24 });
}

// The host applies this withdrawal before controls, reception or movement.
// Unlike the desk's timed change, the ramp uses measured trigger points.
export function amendStation(station: GroundStation, tick: number, com: ComState,
  revision: "G2" | "G3" | "charlieStop", pose: GroundPose): GroundStation {
  const { ground, air } = station;
  if (ground.profile !== "ramp" || tick !== air.tick + 1 || !pose) return station;
  if (revision === "G3" && (pose.speedMps !== 0 || ground.pending.pilot || ground.pending.ground)) return station;
  const next = changeGround(ground, { kind: "amend", revision, pose }, tick);
  if (next === ground) return station;
  return {
    ...station, ground: next,
    air: next.pending.ground?.revision === "G2" ? interference(air, com, tick) : air,
  };
}

// A route leg names the last fix passed. Only a measured stop can support
// a report of holding short. Do not keep announcing the ramp along Alpha.
function radioPosition({ leg, aircraft: p, passage }: Track): GroundWorld["position"] {
  if (leg === "park" && atWest(p)) return "park";
  if (leg === "west" && p.speedMps === 0 && !passage) return "west";
  if (leg === "clear" && passage?.cleared) return "clear";
  if (leg === "east" && p.eastM <= field.points.c[0] && p.northM === field.points.east[1]) return "east";
  if ((leg === "b" || leg === "c") && p.speedMps === 0) return leg;
  return "between";
}

/** Install one validated motion assessment. assessTaxi alone spends each
 * term. The fixed-point desk adapter's arrive event is disabled on the ramp. */
export function reconcileStation(station: GroundStation, result: Assessment): GroundStation {
  const { ground, air } = station;
  if (ground.profile !== "ramp" || result.track.tick !== air.tick || result.against !== ground.ledger) return station;
  const position = result.suspend ? "between" : radioPosition(result.track);
  if (position === ground.position && result.ledger === ground.ledger) return station;
  return {
    ...station,
    ground: { ...ground, position, ledger: result.ledger, lastPrompt: null },
  };
}

type Transition = Model<GroundStation, StationCommand, ParkedEvent>["change"];
type RadioAction = Parameters<Transition>[1];

function advance(world: GroundStation, action: RadioAction, tick: number, com: ComState): ReturnType<Transition> {
  if (world.brief || observeGround(world.ground).ended) return { world };
  if (action.source === "pilot") {
    const next = pilot(world, action.command, tick, com);
    if (next === world) return { world };
    const kind = action.command.kind;
    return {
      world: next,
      evidence: [{ source: "pilot", kind, entity: "own", data: { channelKHz: routeCom(com).transmit?.channelKHz ?? null } }],
    };
  }

  let { air, ground } = world;
  if (action.source === "model") {
    if (action.event === "traffic") {
      air = scheduleAirtime(air, {
        source: "other", id: (air.lastId.other ?? 0) + 1, tick,
        text: "Skyhawk 743KT, Alder Bend Ground, stand by.", channelKHz: groundKHz,
      }, com);
      return { world: { ...world, air } };
    }

    if (ground.profile !== "parked") return { world };
    ground = changeGround(ground, { kind: "amend", revision: "G2" }, tick);
    if (ground.pending.ground?.revision === "G2") air = interference(air, com, tick);
    return {
      world: { ...world, ground, air },
      evidence: [{ source: "controller", kind: "issue", entity: "own", data: { revision: "G2", replaces: "G1" } }],
    };
  }

  if (tick % loopTicks === 1) ground = changeGround(ground, { kind: "broadcast" }, tick);
  const output = stepAirtime(connect(air, ground, com), tick, com);
  const evidence: Evidence[] = [];
  const matched = understood(ground, "G1");
  for (const { transmission, receipt } of output.deliveries) {
    evidence.push({
      source: "radio", kind: receipt.status, entity: transmission.source,
      data: { id: transmission.id, channelKHz: transmission.channelKHz },
    });
    if (transmission.source === "other") continue;
    const before = ground.ledger;
    ground = changeGround(ground, { kind: "delivery", transmission, receipt }, tick);
    if (before.length < ground.ledger.length) {
      evidence.push({ source: "controller", kind: "issue", entity: "own", data: { revision: "G1" } });
    }
  }
  // Responses generated by the controller at the end of this step start on
  // the next one. Capture the receiver now so a later retune cannot rescue it.
  air = connect(output.air, ground, com);
  const captions = output.captions.length ? [...world.captions, ...output.captions] : world.captions;
  const schedule: Due<ParkedEvent>[] = [];
  if (!matched && understood(ground, "G1")) {
    schedule.push({ tick: tick + 20, id: "other", phase: "normal", event: "traffic" });
    if (ground.profile === "parked") {
      schedule.push({ tick: tick + 100, id: "revised-stop", phase: "withdraw", event: "amend" });
    }
  }
  return { world: { ...world, air, ground, busy: output.busy, captions }, evidence, schedule };
};

// Discard every outstanding slot at the terminal boundary, even when the
// last record was a pilot command just before the radio step.
export function changeStation(world: GroundStation, action: RadioAction, tick: number, com: ComState) {
  const result = advance(world, action, tick, com);
  const next = result.world;
  if (next === world || (!next.brief && !observeGround(next.ground).ended)) return result;
  return {
    ...result, suspend: !next.brief,
    world: { ...next, busy: [], air: { ...next.air, pending: [] } },
  };
}

export function startStation(profile: GroundWorld["profile"] = "parked", tick = 0): GroundStation {
  return { ground: startGround(profile), air: startAirtime<Signal>(tick), busy: [], captions: [], notes: [], brief: null };
}

function desk(world: World, action: RadioAction, tick: number) {
  const result = changeStation(world, action, tick, world.com);
  return { ...result, world: result.world === world ? world : { ...result.world, com: world.com } };
}

export function startParked(run: string) {
  return createSession<World, ParkedCommand, ParkedEvent>(run, {
    ...parked, content: "busy", world: { ...startStation(), com: startCom() },
    change(world, action, tick) {
      if (action.source !== "pilot") return desk(world, action, tick);
      const command = action.command;
      if (command?.kind !== "com") return desk(world, { source: "pilot", command }, tick);
      const a = command.action;
      if (world.brief || observeGround(world.ground).ended || !a
        || !["mic", "volume", "standby", "tune", "transfer", "monitor"].includes(a.kind)) return { world };
      const com = changeCom(world.com, a);
      if (com === world.com) return { world };
      return {
        world: { ...world, com },
        evidence: [{ source: "pilot", kind: "com", entity: "own", data: { channelKHz: routeCom(com).transmit?.channelKHz ?? null } }],
      };
    },
  });
}
