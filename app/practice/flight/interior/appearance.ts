// The picture can stay in place between committed ticks. A seat is immutable.
// Compare against the last frame drawn, never the preceding physics step.
import { comIds } from "@/lib/practice/avionics";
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

// The active channels and TX, MON and RX lamps change discretely.
// Standby edits and ordinary volume movement still draw at normal cadence.
function sameRouting(a: PanelReading["com"], b: PanelReading["com"]) {
  if (a === b || (!a.powered && !b.powered)) return true;
  if (a.powered !== b.powered || a.audio.mic !== b.audio.mic
    || (a.audio.volume === 0) !== (b.audio.volume === 0)) return false;
  for (const id of comIds) {
    if (a.radio[id].active !== b.radio[id].active || a.available[id] !== b.available[id]
      || a.audio.monitor[id] !== b.audio.monitor[id]) return false;
  }
  return true;
}

const flagged = [
  "airspeedKt", "pitchDeg", "bankDeg", "headingMagDeg", "turnRateDegPerSec", "ball",
  "fuelL", "flapsDeg", "volts", "deviation",
] as const;

// A pending image can trail moving needles. Discard it when an
// instrument loses power or guidance. Compare the selected leg
// independently of draft edits and selector movement.
export function sameValidity(a: DeckFrame, b: DeckFrame) {
  if (a.stack?.avionics !== b.stack?.avionics) return false;
  const x = a.indications, y = b.indications;
  if (x === y) return true;
  for (const key of flagged) if ((x[key] === null) !== (y[key] === null)) return false;
  const leg = x.leg;
  return sameRouting(x.com, y.com) && x.nav.active === y.nav.active
    && x.alternatorWarning === y.alternatorWarning
    && (Math.abs(x.verticalFpm) > 2000) === (Math.abs(y.verticalFpm) > 2000)
    && x.source === y.source && x.gpsPassed === y.gpsPassed && leg === y.leg
    && (leg === null || (x.loaded[leg] === y.loaded[leg] && x.loaded[leg + 1] === y.loaded[leg + 1]));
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
