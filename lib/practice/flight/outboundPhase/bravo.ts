// Explicitly supplied example for the quicker entry. All elapsed time,
// transmissions, control inputs, foot pressure releases and observations go
// through the original ramp session. No synthetic clearance or pose patch.
import type { ControlAction } from "../input";
import { practiceHold, reference, startRamp, type RampCommand } from "../rampPhase";
import { stops } from "../runup";
import { frame, pause, resume, stepMs, submit } from "../session";

function control(action: ControlAction): RampCommand {
  return { kind: "control", frame: { source: "keyboard", actions: [action] } };
}
const throttle = (value: number) => control({ kind: "set", control: "throttle", value });
const parking = (value: boolean) => control({ kind: "set", control: "parkingBrake", value });
const brake = control({ kind: "hold", control: "brake", value: 1 });

export function* recordedRamp(run: string) {
  let session = startRamp(run, { kind: "ready", trial: "normal" });
  const ground = () => session.world!.station.ground;
  let nextYield = 150;
  function* play(count: number, ...commands: RampCommand[]) {
    let next = resume(session, 0);
    for (const command of commands) next = submit(next, next.ticket, command).session!;
    for (let tick = 1; tick <= count; ++tick) {
      next = frame(next, tick * stepMs);
      if (next.tick >= nextYield) {
        nextYield += 150;
        yield;
      }
    }
    if (next.tick !== session.tick + count || next.status !== "running") throw new Error("Interrupted example");
    session = pause(next);
    const m = session.world!.airplane.manual;
    if (m.brake || m.pitch || m.roll || m.rudder || m.ptt) throw new Error("Unreleased input");
  }
  function* call(text: string) {
    yield* play(1, { kind: "call", text, turn: ground().turn });
    for (let n = 0; n < 800; ++n) {
      const { pilot, ground: reply } = ground().pending;
      if (!pilot && !reply) return;
      yield* play(1);
    }
    throw new Error("Missing Ground exchange");
  }
  yield* play(184, { kind: "com", action: { kind: "transfer", com: 2 } },
    { kind: "com", action: { kind: "monitor", com: 2, on: true } });
  yield* play(1, { kind: "copy", turn: ground().turn, reportId: ground().heard?.id,
    notes: { code: "Alfa", time: "1800Z", wind: "Calm", altimeter: "29.92", runway: "27", notice: "Birds by river" } });
  yield* call("Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.");
  yield* call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, hold short of runway 27, N734KT.");
  yield* play(1, { kind: "note", after: 0, text: "A ×18 B · hold short 27" },
    { kind: "sketch", turn: ground().turn, attempt: reference("G1") });
  yield* play(200, parking(false), throttle(.3));
  yield* play(7200, throttle(.1));
  yield* play(158, { kind: "turn", active: true });
  yield* play(424);
  yield* play(50, throttle(0), brake);
  yield* play(1, parking(true));
  yield* play(1, { kind: "beginRunup" });
  for (const check of ["brake", "configuration", "area", "brief"] as const) {
    yield* play(1, { kind: "runup", action: { kind: "record", check, tick: session.tick } });
  }
  for (const stop of stops) yield* play(1, { kind: "runup", action: { kind: "move", stop } });
  yield* play(1, { kind: "runup", action: { kind: "record", check: "controls", tick: session.tick } });
  yield* play(1, throttle(.5));
  yield* play(99, { kind: "runup", action: { kind: "defer" } });
  yield* play(1, { kind: "runup", action: { kind: "record", check: "power", tick: session.tick } });
  yield* play(100, throttle(0));
  yield* play(1, { kind: "runup", action: { kind: "record", check: "idle", tick: session.tick } });
  yield* play(1, { kind: "decision", decision: "continue" });
  yield* play(200, parking(false), throttle(.3));
  yield* play(276, throttle(.1));
  yield* play(50, throttle(0), brake);
  if (practiceHold(session.world!) !== "b" || session.truncated || session.pending.length) {
    throw new Error("Missing measured Bravo stop");
  }
  return session;
}
