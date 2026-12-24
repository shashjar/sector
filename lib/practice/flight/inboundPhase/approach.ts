import { changeArrival } from "../arrivalRadio";
import { declinedParkingSet, type ParkingDecline } from "../cockpit";
import { services } from "../fixtures/localLesson";
import type { Checkpoint, Notebook } from "../outboundPhase";
import { adjust, pilotControl, release, type Plane } from "../outboundPhase/aircraft";
import { stamp, type Sortie } from "../outboundPhase/sortie";
import { briefLimit, noteVersions } from "../parkedLesson";
import { identify, startPattern, type Pattern } from "../pattern";
import type { Aircraft } from "../parking/transfer";
import { available } from "./geometry";
import { climbAim, type Climb, type Mode } from "./guide";
import { request, returnRadio, type Radio } from "./radio";
import { encounter, visible, type Traffic } from "./traffic";
import type { ArrivalReview, ArrivalTrial, InboundCommand, Runway } from "./types";

export type Approach = Readonly<{
  beganAt: number;
  trial: ArrivalTrial;
  plane: Plane;
  pattern: Pattern;
  wheels: Aircraft | null;
  traffic: Traffic;
  radio: Radio;
  notebook: Notebook;
  plans: ArrivalReview["plans"];
  identifications: ArrivalReview["identifications"];
  help: boolean;
  assisted: boolean;
  events: readonly Checkpoint[];
  permissions: ArrivalReview["permissions"];
  guide: Mode;
  climb: Climb | null;
  measured: boolean | null;
  quarry: number | null;
  go: boolean;
  notice: string | null;
  limitation: string | null;
  parkingDecline?: ParkingDecline;
}>;

export function begin(w: Sortie, trial: ArrivalTrial, tick: number): Approach | null {
  const { plane, radio } = w;
  const { vehicle: v } = plane;
  if (!w.nav.book.plan || v.mode !== "air" || w.limitation || radio.tower.pending.pilot || radio.tower.pending.tower
    || v.sample.tick !== tick - 1 || radio.air.tick !== v.sample.tick || w.traffic.targets.tick !== v.sample.tick
    || !["normal", "amended", "occupied"].includes(trial)) return null;
  return beginArrival(plane, returnRadio(radio), encounter(w.traffic, w.beganAt, v.sample.air, trial), w.nav.book, trial, tick);
}

// Enter from an actual committed aircraft and receiver, including a
// supplied en-route start without a fabricated prior ramp or departure.
export function beginArrival(plane: Plane, radio: Radio, traffic: Traffic, notebook: Notebook, trial: ArrivalTrial, tick: number): Approach | null {
  const { vehicle: v } = plane;
  if (v.mode !== "air" || v.sample.tick !== tick - 1 || v.sample.indications.tick !== tick - 1
    || radio.air.tick !== tick - 1 || traffic.targets.tick !== tick - 1 || radio.tower.tick !== tick - 1
    || radio.tower.phase !== "inbound" || radio.tower.ended || radio.tower.goAround
    || radio.tower.pending.pilot || radio.tower.pending.tower || radio.queued
    || radio.tower.ledger.some(r => !r.retiredBy && r.instruction.scope === "movement")) return null;
  const result = startPattern(v.sample, { authority: null, traffic: "unknown", withdrawn: false });
  if (!result.ok) return null;
  return {
    beganAt: tick, trial, plane, radio, notebook, traffic, pattern: result.state, wheels: null,
    plans: [], identifications: [], help: false, assisted: plane.leveling,
    events: [stamp(plane, "Return handoff")], guide: "off", measured: null,
    permissions: [{ tick, circuit: 1, state: "open" }],
    quarry: null, go: false, climb: null, notice: null, limitation: null,
  };
}

export function neutral(w: Approach) {
  return { ...w, plane: release(w.plane), measured: null };
}

export function command(w: Approach, c: InboundCommand, tick: number): Approach {
  const { plane, pattern, radio, guide } = w;
  const record = (detail: string) => [...w.events, stamp(plane, detail)];
  switch (c.kind) {
    case "observe": {
      const measured = w.measured === null && visible(w.traffic.targets, c.scan);
      return { ...w, measured };
    }
    case "control": {
      const next = pilotControl(plane, c, { inboundFlaps: true });
      if (!next) {
        const parkingDecline = declinedParkingSet(c, null, tick);
        return parkingDecline ? { ...w, parkingDecline }
          : { ...w, limitation: "Unsupported control. Review the last measured sample." };
      }
      if (next === plane) return { ...w, notice: "This control is unavailable in the approach." };
      const manual = c.frame.actions.some(a => a.kind === "trim"
        || (a.kind === "hold" && (a.control === "pitch" || a.control === "roll"))
        || (a.kind === "set" && ["throttle", "flapsDeg", "trim"].includes(a.control)));
      if (manual && guide !== "off") return {
        ...w, plane: next, guide: "off", notice: "Manual flight. Assistance off.", events: record("Assist off · Manual input"),
      };
      return { ...w, plane: next, notice: null };
    }
    case "wingsLevel":
      if (plane.leveling || plane.manual.roll) return w;
      return { ...w, plane: { ...plane, leveling: true }, guide: "off", assisted: true, events: record("Level wings") };
    case "instrument": case "com": {
      const next = adjust(plane, c.kind === "com" ? c : c.action);
      if (next === plane || next.vehicle.mode !== "air") return w;
      return { ...w, plane: next, pattern: { ...pattern, flight: next.vehicle.sample } };
    }
    case "copy": case "call": case "note": {
      const next = request(radio, c, tick, pattern.flight.indications.stack.com);
      return next === radio ? w : { ...w, radio: next };
    }
    case "address": {
      const { notebook } = w;
      if (!["own", "other", "unsure"].includes(c.answer) || notebook.addresses.some(a => a.tick === c.tick)
        || !radio.captions.some(line => line.tick === c.tick && line.text.trim() && line.channelKHz === services.tower.channelKHz)) return w;
      const addresses = [...notebook.addresses, { tick: c.tick, answer: c.answer }];
      return { ...w, notebook: { ...notebook, addresses } };
    }
    case "descent":
      if (typeof c.text !== "string" || !c.text.trim() || c.text.length > briefLimit || w.plans.length >= noteVersions) return w;
      return { ...w, plans: [...w.plans, { tick, text: c.text }] };
    case "positionHelp":
      if (typeof c.enabled !== "boolean" || c.enabled === w.help) return w;
      return { ...w, help: c.enabled, events: record("Position help · " + (c.enabled ? "On" : "Off")) };
    case "identify":
      if (pattern.going || (c.runway !== null && !(["27", "09", "18", "36"] as Runway[]).includes(c.runway))) return w;
      return {
        ...w, pattern: identify(pattern, c.runway), identifications: [...w.identifications, { tick, circuit: radio.tower.previous.length + 1, runway: c.runway }],
        events: record("Runway · " + (c.runway ?? "Unsure")),
      };
    case "guide":
      if (!available(pattern, guide, !!w.quarry, radio.tower.departure).includes(c.leg) || w.go) return w;
      if (plane.manual.pitch || plane.manual.roll) return { ...w, notice: "Release both yoke axes before selecting assistance." };
      return {
        ...w, plane: { ...plane, leveling: false }, notice: null,
        guide: c.leg, assisted: w.assisted || c.leg !== "off", events: record("Assist · " + c.leg),
      };
    case "goAround": {
      if (w.go || pattern.going) return w;
      const tower = changeArrival(radio.tower, { kind: "pilotGoAround" }, tick);
      // The decision never depends on a free channel or a radio reply.
      return {
        ...w, radio: { ...radio, tower }, plane: release(plane), guide: "climb", go: true,
        climb: climbAim(pattern.flight.air), assisted: true,
        events: record("Pilot chose go-around · Climb assistance"), notice: null,
      };
    }
    default: return w;
  }
}
