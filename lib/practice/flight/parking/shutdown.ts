// Original Trainer A end-state study, configuration A, docs/product/flight/trainer.md.
// No start, switch order, aircraft-specific procedure or sign-off.
import { beginChecklist, changeChecklist, observeChecklist, status, type Attempt, type Card } from "../checklists";
import { stepIndications } from "../indications";
import { stepMs } from "../session";
import { stepSurface } from "../surface";
import { stepSystems, type SystemsControls } from "../systems";
import type { Aircraft } from "./transfer";

const card: Card = {
  title: "Shutdown", aircraft: "Trainer A", revision: "1", source: "Trainer A end states", section: "West ramp",
  items: [
    { title: "Brake", kind: "setting", source: "parkingBrake", target: true },
    { title: "Engine", kind: "indication", source: "rpm", target: 0 },
    { title: "Electrical", kind: "setting", source: "avionics", target: false },
  ],
};
export const switches = {
  parkingBrake: "Parking brake", mixture: "Mixture", fuelValve: "Fuel valve", ignition: "Ignition",
  battery: "Battery", alternator: "Alternator", avionics: "Avionics", flapsDeg: "Flaps", trim: "Trim",
} as const;
export type Switch = keyof typeof switches;
export function switchPosition(c: SystemsControls, brake: boolean, trim: number, id: Switch) {
  if (id === "parkingBrake") return brake ? "Set" : "Released";
  if (id === "trim") return trim === 0 ? "Centered" : "Center";
  if (id === "fuelValve") return c.fuelValve ? "Open" : "Closed";
  if (id === "flapsDeg") return c.flapsDeg + "°";
  if (id === "ignition" || id === "mixture") return c[id];
  return c[id] ? "On" : "Off";
}

export type ShutdownAction =
  | { kind: "switch"; control: Switch }
  | { kind: "check"; index: number; revision: number }
  | { kind: "aside" | "resume" | "settle" };
type Snapshot = Readonly<{ aircraft: Aircraft; sheet: Attempt }>;

function observed({ indications, systems, surface }: Aircraft) {
  const gauge = indications.gauges.rpm;
  return {
    parkingBrake: surface.parkingBrake, avionics: systems.controls.avionics,
    rpm: gauge.tick === indications.tick && !gauge.frozen && gauge.value !== null ? Math.round(gauge.value) : null,
  };
}

export function beginShutdown(aircraft: Aircraft): Attempt {
  // Observation-only use of the shared sheet. No memory comparison or
  // inferred learner decisions. Marks begin open even on cold hardware.
  return { ...beginChecklist(card, observed(aircraft)), stage: "check" };
}

export function shutdownChecks({ aircraft, sheet }: Snapshot) {
  const { systems: s, surface: p } = aircraft;
  const c = s.controls;
  const ready = [
    p.parkingBrake && p.speedMps === 0,
    s.engine.kind === "stopped" && !c.fuelValve && c.ignition === "off" && c.mixture === "cutoff"
      && c.throttle === 0 && s.engineRpm === 0 && s.flowLph === 0 && c.flapsDeg === 0 && s.flapsDeg === 0 && aircraft.trim === 0,
    !c.avionics && !c.battery && !c.alternator && !s.mainPowered && !s.avionicsPowered && s.busV === 0,
  ];
  return sheet.card.items.map((item, index) => ({
    title: item.title, state: ready[index] ? status(sheet, index) : "Mismatch",
  }));
}

function moveSwitch(c: SystemsControls, control?: Switch): Partial<SystemsControls> {
  switch (control) {
    case "fuelValve": case "avionics": case "battery": case "alternator":
      return { [control]: !c[control] };
    case "mixture": return { mixture: c.mixture === "run" ? "cutoff" : "run" };
    case "ignition": return { ignition: c.ignition === "run" ? "off" : "run" };
    case "flapsDeg": return { flapsDeg: 0 };
    default: return {};
  }
}

function hardware({ aircraft, sheet }: Snapshot, control?: Switch): Snapshot {
  const { surface, weather } = aircraft;
  const energy = stepSystems(aircraft.systems, moveSwitch(aircraft.systems.controls, control));
  const moved = stepSurface(surface, {
    drive: energy.drive, rudder: 0, brake: 0,
    setParkingBrake: control === "parkingBrake" ? !surface.parkingBrake : undefined,
  });
  // The supplied stand is level and the throttle remains idle. No start
  // key or throttle action exists in this exercise.
  if (!moved.ok || moved.parkingRejected || moved.sweep.distanceM !== 0) throw new Error("Invalid parking state");
  const next = {
    tick: aircraft.tick + 1, systems: energy.state, weather, surface: moved.state,
    trim: control === "trim" ? 0 : aircraft.trim,
  };
  const indications = stepIndications(aircraft.indications, {
    ...next, motion: { ...moved.state, kind: "surface", curvatureRadPerM: 0 },
  });
  const current = { ...next, indications };
  // A group includes its physical controls as well as one observed item.
  // Moving another switch in that group invalidates a previous verification.
  const changed = !control || control === "parkingBrake" ? [] as const
    : control === "battery" || control === "alternator" ? ["avionics"] as const
    : control === "avionics" ? [] as const : ["rpm"] as const;
  return { aircraft: current, sheet: observeChecklist(sheet, observed(current), changed) };
}

export function changeShutdown(state: Snapshot, command: ShutdownAction): Snapshot {
  const { sheet } = state;
  switch (command.kind) {
    case "aside": case "resume":
      return { ...state, sheet: changeChecklist(sheet, { kind: command.kind === "aside" ? "pause" : "resume" }) };
    case "check": {
      if (sheet.interrupted || !Number.isInteger(command.index) || command.revision !== sheet.revision) return state;
      const check = shutdownChecks(state)[command.index];
      if (!check || (check.state !== "Open" && check.state !== "Recheck")) return state;
      const selected = changeChecklist(sheet, { kind: "go", index: command.index });
      return { ...state, sheet: changeChecklist(selected, { ...command, revision: selected.revision }) };
    }
    case "switch":
      if ((command.control === "trim" && state.aircraft.trim === 0)
        || (command.control === "flapsDeg" && state.aircraft.systems.controls.flapsDeg === 0)) return state;
      return Object.hasOwn(switches, command.control) ? hardware(state, command.control) : state;
    case "settle":
      for (let i = 0; i < 4000 / stepMs; i++) state = hardware(state);
      return state;
    default: return state;
  }
}
