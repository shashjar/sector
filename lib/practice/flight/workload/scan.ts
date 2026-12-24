import type { Seat } from "../arrivalPrep";
import { working } from "../arrivalPrep/station";
import type { Scan } from "../learning";
import { cruise, scanPanel } from "../learning/panel";

export function steady({ settings, reading, leveling }: Pick<Seat, "settings" | "reading" | "leveling">) {
  const { pitch, roll, rudder, ptt } = settings.controls;
  const { bankDeg, verticalFpm, pitchDeg } = reading.readings;
  return !pitch && !roll && !rudder && !ptt && !leveling
    && bankDeg !== null && Math.abs(bankDeg) < 1
    && verticalFpm !== null && Math.abs(verticalFpm) < 200
    && pitchDeg !== null && Math.abs(pitchDeg - 3) < 1.5;
}

// Offer only during authored study windows with a steady instrument
// scan. Reopening the second window requires the actual resolution
// caption. Neither the traffic truth nor a missed call can unlock it.
export function scanPreparation(seat: Seat, after?: number): Scan {
  const { leveling, keyed, firstTower, stop, captions, targets: { tick } } = seat;
  const resumed = tick > 1340 && tick < 2100 && captions.some(c =>
    c.channelKHz === working && !c.notice && c.text.endsWith("traffic no longer a factor."));
  const quiet = !stop && !firstTower && steady(seat) && (tick < 960 || resumed);
  return {
    ...scanPanel(seat, !!keyed, after), phase: "Arrival prep", yoke: "pilot",
    task: quiet ? cruise : null, handling: !quiet,
    aids: leveling ? [{ type: "control", name: "Level wings" }] : [],
  };
}
