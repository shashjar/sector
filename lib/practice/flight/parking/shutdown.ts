// Original Trainer A end-state study, configuration A, docs/product/flight/trainer.md.
// No start, switch order, aircraft-specific procedure or sign-off.
import { beginChecklist, changeChecklist, observeChecklist, status, type Attempt, type Card, type Observations } from "../checklists";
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
  if (id === "trim") return trim === 0 ? "Centered" : "Off center";
  if (id === "fuelValve") return c.fuelValve ? "Open" : "Closed";
  if (id === "flapsDeg") return c.flapsDeg + "°";
  if (id === "ignition" || id === "mixture") return c[id];
  return c[id] ? "On" : "Off";
}

export type ShutdownAction =
  | { kind: "switch"; control: Switch }
  | { kind: "check"; index: number; revision: number }
  | { kind: "aside" | "resume" } | { kind: "settle" };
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

export function endChecks(aircraft: Aircraft, sheet: Attempt | null, atStand: boolean) {
  if (!sheet) return null;
  const { systems, indications } = aircraft;
  const rows = shutdownChecks({ sheet, aircraft });
  return {
    controls: systems.controls, trim: aircraft.trim, rpm: sheet.observed.rpm, volts: indications.volts,
    flapReading: indications.gauges.flapsDeg.value, rows, revision: sheet.revision, interrupted: sheet.interrupted,
    ready: atStand && !sheet.interrupted && rows.every(item => item.state === "Verified"),
  };
}

export function moveSwitch(c: SystemsControls, control?: Switch): Partial<SystemsControls> {
  switch (control) {
    case "fuelValve": case "avionics": case "battery": case "alternator":
      return { [control]: !c[control] };
    case "mixture": return { mixture: c.mixture === "run" ? "cutoff" : "run" };
    case "ignition": return { ignition: c.ignition === "run" ? "off" : "run" };
    case "flapsDeg": return { flapsDeg: 0 };
    default: return {};
  }
}

// A group includes its physical controls as well as one observed item.
// A change away and back invalidates the group's previous verification.
export function shutdownSource(control: Switch): keyof Observations {
  switch (control) {
    case "parkingBrake": return "parkingBrake";
    case "battery": case "alternator": case "avionics": return "avionics";
    default: return "rpm";
  }
}

// Combine simultaneous hardware inputs into one physical step. A switch
// moved away and back still invalidates a check in the affected group.
export function stepStand({ aircraft, sheet }: Snapshot, settings: Partial<SystemsControls> = {},
  trim = aircraft.trim, brake = aircraft.surface.parkingBrake, touched: readonly Switch[] = []): Snapshot {
  const { surface, weather } = aircraft;
  const energy = stepSystems(aircraft.systems, settings);
  const moved = stepSurface(surface, {
    drive: energy.drive, rudder: 0, brake: 0,
    setParkingBrake: brake,
  });
  // The supplied stand is level and the throttle remains idle. No start
  // key or throttle action exists in this exercise.
  if (!moved.ok || moved.parkingRejected || moved.sweep.distanceM !== 0) throw new Error("Invalid parking state");
  const next = {
    tick: aircraft.tick + 1, systems: energy.state, weather, surface: moved.state,
    trim,
  };
  const indications = stepIndications(aircraft.indications, {
    ...next, motion: { ...moved.state, kind: "surface", curvatureRadPerM: 0 },
  });
  const current = { ...next, indications };
  return { aircraft: current, sheet: observeChecklist(sheet, observed(current), touched.map(shutdownSource)) };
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
      if (!Object.hasOwn(switches, command.control)) return state;
      return stepStand(state, moveSwitch(state.aircraft.systems.controls, command.control),
        command.control === "trim" ? 0 : state.aircraft.trim,
        command.control === "parkingBrake" ? !state.aircraft.surface.parkingBrake : state.aircraft.surface.parkingBrake,
        [command.control]);
    case "settle":
      for (let i = 0; i < 4000 / stepMs; i++) state = stepStand(state);
      return state;
    default: return state;
  }
}
