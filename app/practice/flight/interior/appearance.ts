// The picture can stay in place between committed ticks. A seat is immutable.
// Compare against the last frame drawn, never the preceding physics step.
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import type { StackPaint } from "@/lib/practice/flight/stack";
import type { DeckFrame } from "./assembly";

type Controls = DeckFrame["controls"];
export function sameControls(a: Controls, b: Controls) {
  if (a === b) return true;
  const keys = Object.keys(a) as (keyof Controls)[];
  return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
}

function samePanel(a: PanelReading, b: PanelReading) {
  if (a === b) return true;
  const keys = Object.keys(a) as (keyof PanelReading)[];
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    if (a[key] === b[key]) continue;
    // Settled engine needles drift a fraction of a pixel as fuel burns or
    // pressure settles. At a 250 px dial radius and 300° sweep these limits
    // move the tip by less than 0.09 px. Keep every zero and readout change.
    if (key !== "fuelL" && key !== "oilPsi" && key !== "rpm") return false;
    const x = a[key], y = b[key];
    if (!x || !y || Math.round(x) !== Math.round(y)
      || Math.abs(x - y) > (key === "rpm" ? 0.1 : 0.005)) return false;
  }
  return true;
}

function sameStackHardware(a?: StackPaint, b?: StackPaint) {
  if (a === b) return true;
  if (!a || !b || a.pressed !== b.pressed) return false;
  const dials = Object.keys(a.positions) as (keyof StackPaint["positions"])[];
  return dials.length === Object.keys(b.positions).length && dials.every(id => a.positions[id] === b.positions[id]);
}

export function sameHardware(a: DeckFrame, b: DeckFrame) {
  return sameControls(a.controls, b.controls) && sameStackHardware(a.stack, b.stack);
}

export function samePicture(a: DeckFrame, b: DeckFrame) {
  if (a.look !== b.look || a.focalPx !== b.focalPx || a.magnification !== b.magnification
    || a.weather !== b.weather || a.review !== b.review) return false;
  const p = a.pose, q = b.pose;
  const left = a.stack?.selector, right = b.stack?.selector;
  if (left?.before !== right?.before || left?.fix !== right?.fix || left?.leg !== right?.leg
    || a.stack?.avionics !== b.stack?.avionics) return false;
  return (p === q || (p.headingTrueDeg === q.headingTrueDeg && p.pitchDeg === q.pitchDeg && p.bankDeg === q.bankDeg
    && p.positionM.every((value, index) => value === q.positionM[index])))
    && sameHardware(a, b) && samePanel(a.indications, b.indications);
}
