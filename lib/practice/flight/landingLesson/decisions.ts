import { beginAgain, beginHomeward, joinPattern } from "./air";
import { alder, canConfigure } from "./checks";
import { noteFocus } from "./focus";
import { beginTurnaround } from "./ground";
import type { Change, Decision, Plan, Stage, World } from "./types";

export function validPlan(plan: Plan) {
  const text = (v: string) => typeof v === "string" && !!v.trim() && v.length <= 400;
  return !!plan && (plan.route === "pattern" || plan.route === "home") && text(plan.reason) && text(plan.next);
}

function transition({ active }: World, d: Exclude<Decision, { kind: "interrupt" }>, tick: number): Stage | string | null {
  switch (d.kind) {
    case "continueFromWest": {
      const home = alder(active)?.home;
      if (!home) return null;
      if (!validPlan(d.plan)) return "Give your reason and a short arrival plan.";
      const { route, reason, next } = d.plan;
      if (active.kind === "circuit" && route !== "home") return "This lesson supports one extra circuit. Secure here or return home.";
      const world = beginTurnaround(home, route, tick);
      return typeof world === "string" ? world : { kind: "taxi", world, plan: { route, reason, next } };
    }
    case "callTower": {
      if (active.kind !== "taxi") return null;
      const world = beginAgain(active.world, tick);
      return typeof world === "string" ? world : { kind: "depart", world, plan: active.plan };
    }
    case "joinPattern": {
      if (active.kind !== "depart" || active.plan.route !== "pattern") return null;
      const world = joinPattern(active.world, tick);
      return typeof world === "string" ? world : { kind: "circuit", world };
    }
    case "beginHomeward": {
      if (active.kind !== "depart" || active.plan.route !== "home") return null;
      const world = beginHomeward(active.world, tick);
      return typeof world === "string" ? world : { kind: "route", world, homeward: true };
    }
  }
}

export function decide(w: World, d: Decision, tick: number): Change {
  if (d.kind === "interrupt") {
    if (!canConfigure(w) || typeof d.enabled !== "boolean" || d.enabled === w.checks.enabled) return { world: w };
    return {
      world: { ...w, checks: { enabled: d.enabled, event: null }, inputAt: tick },
      evidence: [{ source: "pilot", kind: "interruption setting", entity: "end checks", data: { enabled: d.enabled } }],
    };
  }
  if (w.inputAt === tick) return { world: { ...w, notice: "Let the current input finish before changing phases." } };
  const active = transition(w, d, tick);
  if (!active) return { world: w };
  if (typeof active === "string") return {
    world: { ...w, notice: active, inputAt: tick },
    evidence: [{ source: "pilot", kind: d.kind, entity: w.active.kind, data: { accepted: false } }],
  };
  const focus = active.kind === "taxi" ? noteFocus(w.focus, tick, { kind: "turn", reason: active.plan.reason }) : w.focus;
  return {
    world: { ...w, focus, active, history: [...w.history, { stage: w.active, through: tick - 1 }], entered: tick, inputAt: tick, notice: null },
    invalidateReception: true,
    evidence: [
      { source: "pilot", kind: d.kind, entity: w.active.kind, data: { accepted: true } },
      { source: "session", kind: "handoff", entity: active.kind },
    ],
  };
}
