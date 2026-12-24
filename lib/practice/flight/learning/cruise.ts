// Supply only the normal west departure. This is a recording of pilot
// inputs, not a snapshot editor. All transmissions contend for airtime,
// movement goes through the aircraft and the return is the student's.
import { observeHome, prepareHomeBravo, type HomeCommand, type HomeSession } from "../homePhase";
import type { ControlAction } from "../input";
import { frame, pause, resume, stepMs, submit } from "../session";

const control = (...actions: ControlAction[]): HomeCommand =>
  ({ kind: "control", frame: { source: "keyboard", actions } });
const power = (value: number) => control({ kind: "set", control: "throttle", value });
const trim = (value: number) => control({ kind: "set", control: "trim", value });

export function* prepareCruise(run: string): Generator<void, HomeSession> {
  let flight = yield* prepareHomeBravo(run);
  const start = flight.tick;
  const view = () => observeHome(flight.world!);
  function* runFor(count: number, ...commands: HomeCommand[]) {
    if (flight.status === "paused") flight = resume(flight, 0);
    for (const command of commands) {
      const result = submit(flight, flight.ticket, command);
      if (!result.session) throw new Error("Departure input unavailable");
      flight = result.session;
    }
    for (let i = 0; i < count; i++) {
      flight = frame(flight, flight.anchor / 1000 + stepMs);
      if (flight.status !== "running") throw new Error("Departure interrupted");
      if ((flight.tick - start) % 150 === 0) yield;
    }
  }
  yield* runFor(1, { kind: "continue", trial: "normal" });
  flight = pause(flight);
  yield* runFor(2100);
  yield* runFor(1, { kind: "com", action: { kind: "transfer", com: 2 } });
  yield* runFor(1, { kind: "com", action: { kind: "mic", com: 2 } });
  yield* runFor(320, {
    kind: "call", turn: view().seat.ground.turn,
    text: "Alder Bend Tower, Skyhawk 734KT, holding short of Runway 27 at Bravo, ready for departure, request west departure.",
  });
  yield* runFor(200, { kind: "call", turn: view().seat.ground.turn, text: "Runway 27, cleared for takeoff, N734KT." });
  yield* runFor(160, power(0.3));
  yield* runFor(231, power(0.1));
  yield* runFor(200, { kind: "turn", active: true });
  yield* runFor(50, power(0), control({ kind: "hold", control: "brake", value: 1 }));
  yield* runFor(1, control({ kind: "release", control: "brake" }));
  yield* runFor(340, power(1));
  yield* runFor(338, control({ kind: "hold", control: "pitch", value: 1 }));
  yield* runFor(4060, control({ kind: "release", control: "pitch" }), trim(21 / 24));
  yield* runFor(200, power(0.5), trim(0));
  flight = pause(flight);
  const end = view();
  if (end.stage !== "cruise" || !end.seat.inFlight || !end.seat.releaseAt || end.seat.ground.busy
    || end.seat.limitation || end.seat.notebook.plan || end.seat.notebook.marks.length) {
    throw new Error("Cruise checkpoint unavailable");
  }
  return flight;
}
