import type { HomeCommand } from "../homePhase";
import { shutdownChecks, shutdownSource } from "../parking/shutdown";
import type { Change, Stage, World } from "./types";

export type Interruption = Readonly<{
  enabled: boolean;
  event: null | Readonly<{
    tick: number; verified: string; resumed: number | null; next: string | null;
  }>;
}>;

export function alder(stage: Stage) {
  if (stage.kind === "circuit") return stage.world;
  return stage.kind === "route" && stage.world.active.stage === "alder" ? stage.world.active.landing : null;
}

// Mark the actual stop, before any shutdown input. A parking-brake
// position or loss of electrical power by itself cannot create a retry.
export function stand(stage: Stage) {
  const home = alder(stage)?.home;
  if (home && !home.end && home.phase === "shutdown" && home.sheet) {
    return { label: stage.kind === "circuit" ? "West after the circuit" : "West after arrival",
      aircraft: home.aircraft, sheet: home.sheet, touched: home.pending?.touched ?? [] };
  }
  if (stage.kind === "route" && stage.world.active.stage === "copper") {
    const { wheels, ended } = stage.world.active.landing;
    if (!ended && wheels?.phase === "shutdown" && wheels.sheet) {
      return { label: "the Lake apron", aircraft: wheels.aircraft, sheet: wheels.sheet, touched: wheels.touched };
    }
  }
  return null;
}

export function canConfigure(world: World) {
  const current = stand(world.active);
  return !!current && !current.sheet.interrupted && !world.checks.event && current.sheet.marks.every(m => !m);
}

type Shutdown = Extract<HomeCommand, { kind: "shutdown" }>;

// Record a candidate at input time. Other switches in this same interval
// can still invalidate a mark or change the first group to revisit.
export function afterCheck(before: World, result: Change, command: Shutdown, tick: number): Change {
  const { world } = result;
  const { enabled, event } = before.checks;
  if (!enabled || event?.resumed != null) return result;
  const prior = stand(before.active);
  const current = stand(world.active);
  if (!prior || !current || prior.sheet === current.sheet) return result;
  if (event) {
    if (command.action.kind !== "resume" || !prior.sheet.interrupted || current.sheet.interrupted) return result;
    return { ...result, world: { ...world, checks: { enabled, event: { ...event, resumed: tick } } } };
  }
  if (command.action.kind !== "check") return result;
  const { index } = command.action;
  const row = shutdownChecks(current)[index];
  if (row?.state !== "Verified" || prior.sheet.marks[index] === "verified") return result;
  const checks = { enabled, event: { tick, verified: row.title, resumed: null, next: null } };
  return { ...result, world: { ...world, checks } };
}

// Dispatch the interruption after all pilot inputs, before the one normal
// step. Use the same touched groups stepStand will use. Neither a stale
// mark nor a manual Set aside alone can trigger an instructor question.
export function prepareQuestion(w: World, interrupt: (w: World) => World): World {
  const current = stand(w.active);
  const item = current?.sheet.card.items.find(i => i.title === w.checks.event?.verified);
  if (current && item && "source" in item && !current.touched.some(id => shutdownSource(id) === item.source)) {
    const pending = interrupt(w);
    if (stand(pending.active)?.sheet.interrupted) return pending;
  }
  return { ...w, checks: { ...w.checks, event: null } };
}

export function finishChecks(result: Change, tick: number): Change {
  const { world } = result;
  const { enabled, event } = world.checks;
  if (event?.resumed === tick) {
    const current = stand(world.active);
    const next = current && shutdownChecks(current).find(row => row.state !== "Verified")?.title;
    return { ...result, world: { ...world, checks: { enabled, event: { ...event, next: next ?? null } } } };
  }
  if (event?.tick !== tick) return result;
  return {
    ...result,
    evidence: [...result.evidence ?? [], { source: "coach", kind: "question", entity: "end checks" }],
    invalidateReception: true,
  };
}
