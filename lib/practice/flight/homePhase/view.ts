import { parkingNotice } from "../cockpit";
import { receiver } from "../inboundPhase/radio";
import { scene } from "../inboundPhase/view";
import type { Landing } from ".";
import { instruments } from "../outboundPhase/aircraft";
import { at, stands } from "../parking/motion";
import { endChecks, switchPosition, switches, type Switch } from "../parking/shutdown";
import { calls } from "./radio";
import type { Home } from "./state";
import type { ExitChoice, FinishReview, HomeSeat } from "./types";

function progress(w: Home, checks: FinishReview["checks"]) {
  const { beganAt, phase, contact, exit, passedDelta, cleared27, aircraft } = w;
  const { systems, surface, trim } = aircraft;
  const positions = {} as Record<Switch, string>;
  for (const key of Object.keys(switches) as Switch[]) {
    positions[key] = switchPosition(systems.controls, surface.parkingBrake, trim, key);
  }
  return {
    beganAt, phase, contact, exit, passedDelta, cleared27, positions, flapsDeg: systems.flapsDeg,
    checks,
  };
}

export function view(w: Home, prior: Landing): HomeSeat {
  const { aircraft, traffic, radio, sheet, end, rudder, brake, look } = w;
  const { plane, notebook } = prior;
  const { trim, surface } = aircraft;
  const { settings, reading, picture } = instruments({
    ...plane, look, vehicle: { mode: "taxi", sample: aircraft },
    manual: { trim, rudder, brake, parkingBrake: surface.parkingBrake, pitch: 0, roll: 0, ptt: false },
  });
  const checks = endChecks(aircraft, sheet, at(surface, stands.park, 90));
  return {
    ...receiver(radio), notebook, beganAt: traffic.beganAt, settings, reading, com: reading.readings.com,
    surface, motion: "taxi", targets: traffic.targets, picture: picture && picture.tick === traffic.targets.tick ? { ...picture, weather: scene } : null,
    releaseAt: plane.releaseAt, rollAt: plane.rollAt, inFlight: false, leveling: false, turning: false, canTurn: false,
    notice: parkingNotice(w.parkingDecline, aircraft.tick) ?? w.notice, limitation: w.limitation,
    endChecks: checks,
    // Review-only position history and actual actuator travel stay off the live seat.
    home: { beganAt: w.beganAt, phase: w.phase, passedDelta: w.passedDelta, end, brief: w.briefs.at(-1) ?? null },
  };
}

// Only the extended lesson can supply the committed start of a new
// taxi. Stopping review on an identical stand sample is not a continuation.
export function compare(w: Home, choices: readonly ExitChoice[], omittedChoices: number,
  next?: { taxiAt: number }): FinishReview {
  const { beganAt, planned, entered18, cleared18, distanceM, briefs, events, radio, aircraft } = w;
  const { tick, surface, systems } = aircraft;
  const { issued, heard, readback, held, ledger } = radio.route;
  const authorized = ledger.filter(row => row.instruction.scope === "movement")
    .map(({ delivery, acknowledged, next, retiredBy }) => ({ delivery, acknowledged, next, retiredBy }));
  const pending = w.exit && !readback && (radio.tower.phase !== "rollout" || radio.route.issued !== null || radio.tower.pending.pilot);
  const continued = next?.taxiAt === tick + 1 && !pending && !w.limitation && w.phase === "shutdown"
    && w.exit && w.sheet && !surface.speedMps && at(surface, stands.park, 90) && readback && !held;
  const end = w.end ?? (continued ? "continued" : pending || w.sheet ? "unresolved" : "stopped-early");
  const unresolved = w.limitation ? [w.limitation] : [];
  if (end !== "secured" && end !== "continued") {
    if (!w.exit) unresolved.push("No confirmed stop clear of 27.");
    if (!readback) unresolved.push("No confirmed taxi route and readback.");
    if (!w.sheet) unresolved.push("No verified stop at the assigned stand.");
    unresolved.push("Shutdown unresolved.");
  }
  return {
    ...progress(w, endChecks(aircraft, w.sheet, at(surface, stands.park, 90))?.rows ?? []),
    end, tick, assisted: true, planned, choices, omittedChoices, briefs, calls: calls(radio, beganAt), events,
    route: { issued, heard, readback, held },
    entered18, cleared18, distanceM, surface, engine: systems.engine.kind, fuelL: systems.fuelL, authorized, unresolved,
  };
}
