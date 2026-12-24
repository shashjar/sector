import { armed } from "../../inboundPhase/guide";
import { scene } from "../../inboundPhase/view";
import { instruments } from "../../outboundPhase/aircraft";
import { openBook } from "../../outboundPhase/navigation";
import { stamp } from "../../outboundPhase/sortie";
import { choices } from "./commands";
import { currentReportId } from "./radio";
import type { Copper } from "./state";
import { checks } from "./surface";
import type { CopperReview, CopperView } from "./types";

export { startCopper, advanceCopper, type Copper } from "./state";
export { commandCopper, releaseCopper } from "./commands";
export type * from "./types";

export function observeCopper(w: Copper): CopperView {
  const { plane, radio, pattern, guide, wheels, identified, end } = w;
  const { busy, notes, turn, submitted, air, captions, copies } = radio;
  const panel = instruments(plane);
  const { pitch, roll } = pattern.flight.controls;
  const controls = guide === "off" ? panel.settings.controls : { ...panel.settings.controls, pitch, roll };
  const { picture } = panel;
  return {
    stage: "copper",
    seat: {
      ...panel, settings: { ...panel.settings, controls },
      picture: picture && picture.tick === w.traffic.targets.tick ? { ...picture, controls, weather: scene } : null,
      motion: plane.vehicle.mode, com: panel.reading.readings.com, targets: w.traffic.targets, canTurn: false, turning: false,
      inFlight: !wheels, leveling: plane.leveling, beganAt: w.beganAt, rollAt: plane.rollAt, releaseAt: plane.releaseAt,
      ground: {
        position: "between", busy: !!radio.pilot, reportId: currentReportId(radio), journal: submitted, copies, turn,
        notice: radio.notice, ended: w.ended,
      },
      captions, notes, busy, playback: { history: air.history },
      interrupted: air.pending.some(slot => slot.transmission.source === "pilot" && slot.unkeyed),
      notebook: openBook().book, notice: w.notice, limitation: w.limitation, endChecks: checks(wheels),
      copper: {
        phase: wheels?.phase ?? "arrival", end, guide, goingAround: !!w.climb, identified, exitSelected: !!wheels?.exitSelected,
        armed: !wheels && !end && armed(pattern, guide), availableGuide: choices(w),
      },
    },
  };
}

export function reviewCopper(w: Copper): CopperReview {
  const { radio, wheels, beganAt, end, assisted, millAt, touchdown } = w;
  const { calls, copies, heardAt, entryAt, landingAt, taxiAt } = radio;
  const unresolved = w.limitation ? [w.limitation] : [];
  if (heardAt === null) unresolved.push("Copper Lake information not received in full.");
  if (millAt === null) unresolved.push("Mill checkpoint missed.");
  if (entryAt === null) unresolved.push("No confirmed downwind entry.");
  if (!wheels) unresolved.push("No supported landing.");
  else if (!wheels.stoppedAt) unresolved.push("No verified stop clear of 27.");
  if (!wheels?.parkedAt) unresolved.push("No measured stop at Lake apron.");
  if (end !== "secured") unresolved.push("Shutdown unresolved.");
  return {
    beganAt, end, assisted, millAt, events: [...w.events, stamp(w.plane, "Last measured sample")], calls, copies,
    receivedAt: heardAt, entryAt, landingAt, touchdown, clearedAt: wheels?.clearedAt ?? null,
    stoppedAt: wheels?.stoppedAt ?? null, taxiAt, parkedAt: wheels?.parkedAt ?? null, endChecks: checks(wheels), unresolved,
  };
}
