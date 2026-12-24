import type { Pose } from "../projection";
import type { SystemsControls } from "../systems";
import type { Weather } from "../weather";
import type { PanelReading } from "./panel";

// One committed observation. Keep physical positions independent of the
// indications they drive: a dark radio can have a raised avionics rocker.
export type PhysicalControls = SystemsControls & Readonly<{
  parkingBrake: boolean;
  pitch: number; // −1 push ... +1 pull
  roll: number; // positive clockwise as seen from the seat
  rudder: number;
  brake: number; // 0…1 linked toes
  trim: number; // one turn either side of center
  ptt: boolean;
}>;

export type SeatSnapshot = Readonly<{
  tick: number;
  pose: Pose;
  weather: Weather;
  controls: PhysicalControls;
  indications: PanelReading;
}>;

function signed(value: number, positive: string, negative: string) {
  return value === 0 ? "centered" : Math.round(100 * Math.abs(value)) + "% " + (value > 0 ? positive : negative);
}

export function controlReadings(c: PhysicalControls) {
  const power = (on: boolean) => on ? "on" : "off";
  return [
    ["Yoke", signed(c.pitch, "pull", "push") + " · roll " + signed(c.roll, "right", "left")],
    ["Transmit button", c.ptt ? "pressed" : "released"],
    ["Rudder", signed(c.rudder, "right", "left")],
    ["Toe brakes", Math.round(100 * c.brake) + "%"],
    ["Trim", signed(c.trim, "nose up", "nose down")],
    ["Fuel valve", c.fuelValve ? "open" : "closed"],
    ["Switches", "Battery " + power(c.battery) + " · alternator " + power(c.alternator) + " · avionics " + power(c.avionics)],
    ["Ignition", c.ignition],
    ["Parking brake", c.parkingBrake ? "set" : "released"],
    ["Throttle", Math.round(100 * c.throttle) + "%"],
    ["Mixture", c.mixture],
    ["Flap selector", c.flapsDeg + "°"],
  ] as const;
}
