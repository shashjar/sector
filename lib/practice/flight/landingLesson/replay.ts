/** Verifier only. Issue real pilot commands to the one session, with
 * no imports from the UI and no phase snapshots supplied by a test. */
import type { CrossCommand } from "../crossCountry";
import { CruisePilot } from "../crossCountry/replay";
import type { HomeCommand } from "../homePhase";
import { checkpoint, fork, frame, pause, resume, stepMs, submit } from "../session";
import { defaultObjective } from "./focus";
import { taxiToBravo } from "./ground.witness";
import { startLesson } from ".";
import type { Command, Decision, Operation, Plan, Stage } from "./types";

type Flight = ReturnType<typeof startLesson>;

function air(s: Stage) {
  switch (s.kind) {
    case "taxi": return s.world.ramp.station.air;
    case "depart": return s.world.sortie.radio.air;
    case "circuit": return (s.world.home ?? s.world.previous.inbound).radio.air;
    case "route": {
      const a = s.world.active;
      return a.stage === "transit" ? a.flight.radio.air : a.stage === "copper" ? a.landing.radio.air
        : (a.landing.home ?? a.landing.previous.inbound).radio.air;
    }
  }
}

export function measured(s: Stage) {
  if (s.kind === "taxi") {
    const { track, airplane, instruments } = s.world.ramp;
    return { tick: track.tick, indications: instruments, systems: airplane.systems };
  }
  if (s.kind === "depart") return s.world.sortie.plane.vehicle.sample;
  if (s.kind === "circuit") return s.world.home?.aircraft ?? s.world.previous.inbound.plane.vehicle.sample;
  const a = s.world.active;
  if (a.stage === "alder") return a.landing.home?.aircraft ?? a.landing.previous.inbound.plane.vehicle.sample;
  return (a.stage === "transit" ? a.flight : a.landing).plane.vehicle.sample;
}

export function start(interrupt = true) {
  return startLesson("same-trainer", { objective: defaultObjective, interrupt, brief: "Compare the blocks." });
}

export class LessonPilot extends CruisePilot {
  session: Flight;
  constructor(session = start()) {
    super();
    this.session = resume(session, 0);
  }

  get current() { return this.session.world!; }
  get active() { return this.current.active; }
  get tick() { return this.session.tick; }
  get status() { return this.session.status; }
  get world() {
    if (this.active.kind !== "route") throw new Error("Expected route at " + this.tick);
    return this.active.world;
  }

  run(ticks: number, ...commands: CrossCommand[]) {
    this.act(ticks, ...commands.map(command => ({ station: "route" as const, command })));
  }

  queue(c: Command) {
    const result = submit(this.session, this.session.ticket, c);
    if (!result.session) throw new Error("Rejected pilot input at " + this.tick);
    this.session = result.session;
  }

  act(ticks: number, ...ops: Operation[]) {
    for (const op of ops) this.queue({ ...op, entered: this.current.entered });
    for (let n = 0; n < ticks; n++) {
      const t = this.tick + 1;
      const before = measured(this.active);
      this.session = frame(this.session, this.session.anchor / 1000 + stepMs);
      const aircraft = measured(this.active);
      const receiver = air(this.active);
      const fuel = before.systems.fuelL - aircraft.systems.fuelL;
      if ([this.tick, receiver.tick, aircraft.tick, aircraft.indications.tick].some(actual => actual !== t)
        || !(fuel >= 0 && fuel < .001) || this.session.truncated) {
        throw new Error("Lost aircraft, receiver, fuel or history at " + t + " during " + this.active.kind);
      }
    }
  }

  decide(command: Decision) {
    this.act(1, { station: "lesson", command });
  }

  choose(route: Plan["route"]) {
    this.decide({ kind: "continueFromWest", plan: {
      route, reason: "Fuel checked at West.", next: route === "pattern" ? "Left traffic, Echo." : "Mill, then Lima.",
    } });
  }

  // Narrow witness views don't own or advance another simulator.
  flight() {
    return {
      depart: () => {
        if (this.active.kind !== "depart") throw new Error(this.current.notice ?? "No departure");
        return this.active.world;
      },
      turn: () => {
        if (this.active.kind !== "circuit") throw new Error(this.current.notice ?? "No circuit");
        return this.active.world;
      },
      route: () => this.world,
      run: (n: number, ...ops: Operation[]) => this.act(n, ...ops),
    };
  }

  taxi() {
    taxiToBravo({
      current: () => {
        if (this.active.kind !== "taxi") throw new Error("Expected a fresh taxi at " + this.tick);
        return this.active.world;
      },
      run: (ticks, ...commands) => this.act(ticks, ...commands.map(command => ({ station: "taxi" as const, command }))),
    });
  }

  checks(...actions: Extract<HomeCommand, { kind: "shutdown" }>["action"][]) {
    const station = this.active.kind;
    if (station !== "route" && station !== "circuit") throw new Error("Missing stand");
    this.act(1, ...actions.map((action): Operation => ({ station, command: { kind: "shutdown", action } })));
  }

  point() {
    const session = pause(this.session);
    const saved = checkpoint(session);
    if (!saved) throw new Error("Cannot checkpoint the measured stand");
    return () => {
      const branch = fork(session, saved);
      if (!branch) throw new Error("Cannot restore the same aircraft");
      return new LessonPilot(branch);
    };
  }
}

export function flyWest() {
  const p = new LessonPilot();
  p.viaduct();
  p.continue();
  p.quarry();
  p.echo();
  p.west();
  return p;
}
