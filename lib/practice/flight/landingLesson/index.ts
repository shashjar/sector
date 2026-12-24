import type { HomeCommand, HomeEvent } from "../homePhase";
import { changeCrossCountry, initialCrossCountry, practiceCrossCountry, releaseCrossCountry } from "../crossCountry";
import { changeAlder, releaseAlder } from "../crossCountry/arrival";
import { createSession } from "../session";
import { changeAgain, releaseAgain } from "./air";
import { afterCheck, finishChecks, prepareQuestion, stand } from "./checks";
import { decide } from "./decisions";
import { beginFocus, noteFocus, validObjective, type FocusStage } from "./focus";
import { changeTurnaround, releaseTurnaround } from "./ground";
import type { Change, Command, Exercise, Setup, Stage, World } from "./types";

export type { Command, Setup, Stage, World } from "./types";

function releaseStage(s: Stage): Stage {
  switch (s.kind) {
    case "route": return { ...s, world: releaseCrossCountry(s.world) };
    case "circuit": return { ...s, world: releaseAlder(s.world) };
    case "taxi": return { ...s, world: releaseTurnaround(s.world) };
    case "depart": return { ...s, world: releaseAgain(s.world) };
  }
}

function sample(s: Stage, tick: number): FocusStage | null {
  if (s.kind === "route") {
    const { active, log } = s.world;
    if (active.stage === "transit") return { kind: "transit", destination: log.plan.destination, radio: active.flight.radio };
    if (active.stage === "copper") {
      const { touchdown } = active.landing;
      return touchdown && touchdown.tick < tick ? null : { kind: "copper", flight: active.landing };
    }
    const flight = active.landing.previous.inbound;
    return flight.plane.vehicle.sample.tick === tick ? { kind: "alder", flight } : null;
  }
  if (s.kind === "circuit") {
    const flight = s.world.previous.inbound;
    return flight.plane.vehicle.sample.tick === tick ? { kind: "alder", flight } : null;
  }
  return null;
}

type Action = Parameters<Exercise["change"]>[1];
type Other = Exclude<Action, { source: "pilot" }>;
function pilot<C>(command: C) {
  return { source: "pilot", command } as const;
}

// Advance only the active reducer. Its successive departures share the
// original receiver, event queue, random stream and 50 ms integrator.
function dispatch(w: World, a: Action, tick: number, draw: () => number): Change {
  const s = w.active;
  const other: Other | null = a.source === "pilot" ? null : a;
  const c = a.source === "pilot" ? a.command : null;
  switch (s.kind) {
    case "route": {
      const input = c?.station === s.kind ? pilot(c.command) : other;
      if (!input) return { world: w };
      const result = changeCrossCountry(s.world, input, tick, draw);
      return { ...result, world: { ...w, active: { ...s, world: result.world } } };
    }
    case "circuit": {
      const input = c?.station === s.kind ? pilot(c.command) : other;
      if (!input) return { world: w };
      const result = changeAlder(s.world, input, tick, draw);
      return { ...result, world: { ...w, active: { ...s, world: result.world } } };
    }
    case "taxi": {
      const input = c?.station === s.kind ? pilot(c.command) : other;
      if (!input) return { world: w };
      const result = changeTurnaround(s.world, input, tick, draw);
      return { ...result, world: { ...w, active: { ...s, world: result.world } } };
    }
    case "depart": {
      const input = c?.station === s.kind ? pilot(c.command) : other;
      if (!input) return { world: w };
      const result = changeAgain(s.world, input, tick, draw);
      return { ...result, world: { ...w, active: { ...s, world: result.world } } };
    }
  }
}

const change: Exercise["change"] = (w, action, tick, draw) => {
  if (action.source === "pilot") {
    const { command: op } = action;
    if (op.entered !== w.entered || w.entered === tick) return { world: w };
    if (op.station === "lesson") return decide(w, op.command, tick);
    if (op.station !== w.active.kind) return { world: w };
    const c = op.command;
    if (c.kind === "shutdown" && tick === w.checks.event?.tick
      && (c.action.kind === "resume" || c.action.kind === "check")) return { world: w };
    const next = c.kind === "observe" ? w : { ...w, notice: null, inputAt: tick };
    const result = dispatch(next, action, tick, draw);
    return c.kind === "shutdown" ? afterCheck(w, result, c, tick) : result;
  }
  if (action.source !== "step") return dispatch(w, action, tick, draw);
  const ready = w.checks.event?.tick !== tick ? w : prepareQuestion(w, pending => {
    const command: HomeCommand = { kind: "shutdown", action: { kind: "aside" } };
    const { kind } = pending.active;
    if (kind !== "route" && kind !== "circuit") return pending;
    return dispatch(pending, pilot({ station: kind, command, entered: w.entered }), tick, draw).world;
  });
  const result = finishChecks(dispatch(ready, action, tick, draw), tick);
  const current = sample(result.world.active, tick);
  if (!current) return result;
  const focus = noteFocus(w.focus, tick, current);
  return focus === w.focus ? result : { ...result, world: { ...result.world, focus } };
};

export function startLesson(id: string, setup: Setup) {
  if (!setup || !validObjective(setup.objective) || typeof setup.interrupt !== "boolean") {
    throw new RangeError("Invalid landing practice setup");
  }
  const route = initialCrossCountry("normal", setup.brief);
  const tick = route.beganAt;
  const objective = { ...setup.objective };
  return createSession<World, Command, HomeEvent>(id, {
    scenario: "landing-practice", revision: 1, content: "dam-west-lake", contentRevision: 1, tick, seed: 1,
    world: {
      entered: tick, inputAt: null, active: { kind: "route", world: route, homeward: false },
      history: [], objective, focus: beginFocus(objective, tick), notice: null,
      checks: { enabled: setup.interrupt, event: null },
    },
    change, release: w => ({ ...w, active: releaseStage(w.active) }),
  });
}

export function practiceLesson(w: World) {
  const { active } = w;
  const at = stand(active);
  if (at) return at.label;
  if (active.kind === "route" && !active.homeward) return practiceCrossCountry(active.world);
  return null;
}
