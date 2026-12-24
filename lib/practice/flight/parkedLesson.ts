// Alder Bend, fictional. See docs/product/chair-flight.md. This lesson never
// requests movement, audio, a provider, storage or the live receiver.
import {
  discardAirtime, scheduleAirtime, startAirtime, stepAirtime,
  type Airtime, type Caption, type Transmission,
} from "./airtime";
import { readClearance } from "./clearances";
import { changeCom, routeCom, startCom, type ComControl, type ComState } from "./com";
import { services } from "./fixtures/localLesson";
import {
  changeGround, observeGround, startGround, type GroundCommand, type GroundSeat, type GroundTransmission, type GroundWorld,
} from "./ground";
import { createSession, parked, type Evidence, type Model } from "./session";

const groundKHz = services.ground.channelKHz;
const loopTicks = 240; // The station repeats the same report every 12 seconds.
export const briefLimit = 320;
export const noteVersions = 16;

type Traffic = Transmission & { source: "other" };
type Signal = GroundTransmission | Traffic;
type Event = "traffic" | "amend";
type Note = Readonly<{ tick: number; text: string }>;

export type ParkedCommand = GroundCommand
  | { kind: "com"; action: ComControl }
  | { kind: "note"; after: number; text: string }
  | { kind: "brief"; turn: GroundSeat["turn"]; text: string };

type World = Readonly<{
  ground: GroundWorld;
  com: ComState;
  air: Airtime<Signal>;
  busy: readonly number[];
  // All audible captions for review, bounded by Ground's 96 records plus
  // the two competing signals. The radio separately bounds its replay list.
  captions: readonly Caption[];
  notes: readonly Note[];
  brief: Note | null;
}>;

function understood(ground: GroundWorld, revision: "G1" | "G2") {
  const row = readClearance(ground.ledger);
  return row.status === "received" && row.instruction.revision === revision && row.acknowledged;
}

export function observeParked(world: World) {
  const { ground, com, air, busy, captions, brief } = world;
  // A controller's pending reply on an unmonitored frequency is private.
  // A pilot can still choose to transmit on a busy channel.
  const { turn, position, journal, copies, notice, ended, reportId } = observeGround(ground);
  const seat = { turn, position, journal, copies, notice, ended, reportId, busy: !!ground.pending.pilot };
  return {
    ground: seat, com, busy, captions, notes: world.notes, playback: { history: air.history },
    canBrief: understood(ground, "G2") && !seat.busy && !brief, brief,
  } as const;
}
export type ParkedSeat = ReturnType<typeof observeParked>;

function pilot(world: World, command: ParkedCommand, tick: number): World {
  if (command?.kind === "com") {
    const action = command.action;
    if (!action || !["mic", "volume", "standby", "tune", "transfer", "monitor"].includes(action.kind)) return world;
    const com = changeCom(world.com, action);
    return com === world.com ? world : { ...world, com };
  }

  if (command?.kind === "note") {
    const { text, after } = command;
    if (after !== world.notes.length || after >= noteVersions || typeof text !== "string"
      || !text.trim() || text.length > briefLimit) return world;
    return { ...world, notes: [...world.notes, { tick, text }] };
  }

  if (command?.kind === "brief") {
    const { text, turn } = command;
    if (turn !== world.ground.turn || !observeParked(world).canBrief || typeof text !== "string"
      || !text.trim() || text.length > briefLimit) return world;
    return { ...world, brief: { tick, text } };
  }

  // Submit only actual pilot controls. Never forward an arbitrary model event,
  // a claimed channel, an asserted receipt or a position supplied by the UI.
  if (command?.kind !== "call" && command?.kind !== "copy") return world;
  const ground = changeGround(world.ground, command.kind === "copy" ? command : {
    kind: "call", turn: command.turn, text: command.text, channelKHz: routeCom(world.com).transmit?.channelKHz ?? null,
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

const advance: Model<World, ParkedCommand, Event>["change"] = (world, action, tick) => {
  if (world.brief || observeGround(world.ground).ended) return { world };
  if (action.source === "pilot") {
    const next = pilot(world, action.command, tick);
    if (next === world) return { world };
    const kind = action.command.kind;
    return {
      world: next,
      evidence: [{ source: "pilot", kind, entity: "own", data: { channelKHz: routeCom(next.com).transmit?.channelKHz ?? null } }],
    };
  }

  const { com } = world;
  let { air, ground } = world;
  if (action.source === "model") {
    if (action.event === "traffic") {
      air = scheduleAirtime(air, {
        source: "other", id: 1, tick, text: "Skyhawk 743KT, Alder Bend Ground, stand by.", channelKHz: groundKHz,
      }, com);
      return { world: { ...world, air } };
    }

    // The route is retired here, before pilot input on this tick. For G2
    // at the scripted rate the action occupies [76, 100). Lose exactly
    // those words under a competing call, never on the requested repeat.
    ground = changeGround(ground, { kind: "amend", revision: "G2" }, tick);
    if (ground.pending.ground?.revision === "G2") {
      air = scheduleAirtime(air, {
        source: "other", id: 2, tick, text: "N743KT.", channelKHz: groundKHz,
      }, com, { start: tick + 76, duration: 24 });
    }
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
  return {
    world: { ...world, air, ground, busy: output.busy, captions }, evidence,
    schedule: !matched && understood(ground, "G1") ? [
      { tick: tick + 20, id: "other", phase: "normal", event: "traffic" },
      { tick: tick + 100, id: "revised-stop", phase: "withdraw", event: "amend" },
    ] : undefined,
  };
};

// Discard every outstanding slot at the terminal boundary, even when the
// last record was a pilot command just before the radio step.
const change: typeof advance = (world, action, tick, draw) => {
  const result = advance(world, action, tick, draw);
  const next = result.world;
  if (next === world || (!next.brief && !observeGround(next.ground).ended)) return result;
  return {
    ...result, suspend: !next.brief,
    world: { ...next, busy: [], air: { ...next.air, pending: [] } },
  };
};

export function startParked(run: string) {
  return createSession<World, ParkedCommand, Event>(run, {
    ...parked, content: "busy", world: {
      com: startCom(), ground: startGround(), air: startAirtime<Signal>(), busy: [], captions: [], notes: [], brief: null,
    }, change,
  });
}
