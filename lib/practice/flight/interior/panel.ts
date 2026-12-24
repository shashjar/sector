// Physical dimensions in meters. See docs/product/flight/flight-deck.md.
// Centers are at the opening, before recess or projection toward the pilot.
import { comIds, freshPanel, mhz, type Radio, type Transponder } from "../../avionics";
import { changeCom, routeCom, startCom, type ComState } from "../com";
import { localLeg } from "../indications/stack";

export const panelY = (u: number) => (u - 1.10) * Math.sqrt(1.04);

function dial<const Id extends string>(id: Id, label: string, r: number, u: number, diameter = 0.082) {
  return { id, label, r, u, diameter };
}

export const instrumentLayout = [
  dial("airspeed", "Airspeed", -0.40, 1.37),
  dial("attitude", "Attitude", -0.28, 1.37),
  dial("altitude", "Altimeter", -0.16, 1.37),
  dial("turn", "Turn and slip", -0.40, 1.25),
  dial("heading", "Heading", -0.28, 1.25),
  dial("vertical", "Vertical speed", -0.16, 1.25),
  dial("compass", "Compass", -0.505, 1.37, 0.058),
  dial("cdi", "Course deviation", -0.16, 1.13),
  dial("rpm", "Tachometer", 0.185, 1.37),
  dial("oil", "Oil pressure", 0.305, 1.37),
  dial("fuel", "Fuel", 0.185, 1.25),
  dial("flaps", "Flap position", 0.305, 1.25),
  dial("volts", "Bus voltage", 0.185, 1.13),
] as const;
export type InstrumentId = typeof instrumentLayout[number]["id"];

function unit<const Id extends string>(id: Id, label: string, u: number, height: number) {
  return { id, label, r: 0.035, u, width: 0.160, height };
}

export const stackLayout = [
  unit("audio", "Audio panel", 1.420, 0.056),
  unit("com1", "COM 1 and NAV", 1.350, 0.076),
  unit("com2", "COM 2", 1.270, 0.070),
  unit("navigator", "Navigator", 1.170, 0.112),
  unit("transponder", "Transponder", 1.070, 0.070),
] as const;
export type StackId = typeof stackLayout[number]["id"];

// Visible readings only. A null means no usable indication. A stuck gauge
// still has a reading. Do not pass truth data, a fault reason or future state.
export type PanelReading = Readonly<{
  airspeedKt: number | null;
  altitudeFtMsl: number;
  verticalFpm: number;
  pitchDeg: number | null;
  bankDeg: number | null;
  headingMagDeg: number | null;
  compassMagDeg: number;
  turnRateDegPerSec: number | null;
  ball: number | null; // −1 left … +1 right
  rpm: number;
  oilPsi: number;
  fuelL: number | null;
  flapsDeg: number | null;
  volts: number | null;
  alternatorWarning: boolean;
  com: ComState;
  nav: Readonly<Radio>;
  xpdr: Readonly<Transponder>;
  source: "GPS" | "NAV";
  deviation: number | null; // −1 left … +1 right, null flags invalid guidance
  gpsDistanceNm: number | null;
  gpsBearingMagDeg: number | null;
  gpsPassed: boolean;
  draft: readonly string[];
  loaded: readonly string[];
  leg: number | null;
}>;

export function panelSample(preset: "cold" | "ready" | "cruise" | "approach"): PanelReading {
  // Paused installation jigs only. No motion, reception or route authority.
  const cold = preset === "cold", cruise = preset === "cruise", final = preset === "approach";
  const magnetic = cruise ? 357 : final ? 267 : 87;
  const working = startCom(cruise ? "cruise" : "ready");
  const parked = !cruise && !final;
  return {
    airspeedKt: parked ? null : (cruise ? 45 : 32) * 3600 / 1852,
    altitudeFtMsl: cruise ? 3000 : final ? 100 + 60 / 0.3048 : 100,
    verticalFpm: final ? -32 * Math.sin(Math.PI / 60) * 60 / 0.3048 : 0,
    pitchDeg: cold ? null : cruise ? 3 : final ? 4.798631 : 0,
    bankDeg: cold ? null : 0, turnRateDegPerSec: cold ? null : 0, ball: cold ? null : 0,
    headingMagDeg: cold ? null : magnetic, compassMagDeg: magnetic,
    rpm: cold ? 0 : cruise ? 1650 : final ? 930 : 750,
    oilPsi: cold ? 0 : cruise ? 55 : final ? 51 : 50,
    fuelL: cold ? null : parked ? 79.89833 : 72, flapsDeg: cold ? null : final ? 20 : 0,
    volts: cold ? null : 28, alternatorWarning: false,
    com: cold ? changeCom(working, { kind: "power", powered: false })
      : final ? changeCom(working, { kind: "mic", com: 2 }) : working,
    nav: { active: 113200, standby: "111.500" },
    // Selector position only. There is no encoder or surveillance service here.
    xpdr: parked ? freshPanel().xpdr : { ...freshPanel().xpdr, mode: "ALT" },
    source: "NAV", deviation: null, draft: [], loaded: [], leg: null,
    gpsDistanceNm: null, gpsBearingMagDeg: null, gpsPassed: false,
  };
}

// Trainer A's airspeed scale is unreadable below 10 m/s.
export function onAirspeedScale(kt: number | null): kt is number {
  return kt !== null && kt >= 10 * 3600 / 1852 && kt <= 120;
}

const unavailable = "Indication unavailable";
const reading = (value: number | null, units: string) =>
  value === null ? unavailable : Math.round(value) + " " + units;
const azimuth = (value: number | null) =>
  value === null ? unavailable : String(Math.round(value) % 360).padStart(3, "0") + "° magnetic";
const side = (value: number) => value < 0 ? "left" : "right";
const line = ({ active, standby }: Readonly<Radio>) =>
  mhz(active) + " active, " + standby + " standby MHz";

// Share the actual digits across glass, text and dock. The course remains
// valid to the end plane, so never round a positive distance to zero.
export function gpsFix(p: Pick<PanelReading, "com" | "source" | "gpsPassed" | "loaded" | "leg" | "deviation"
  | "gpsDistanceNm" | "gpsBearingMagDeg">) {
  const { gpsDistanceNm: nm, gpsBearingMagDeg: bearing, leg } = p;
  if (!p.com.powered || p.source !== "GPS" || p.gpsPassed || leg === null || !localLeg(p, leg)
    || p.deviation === null || nm === null || !(nm > 0 && Number.isFinite(nm))
    || bearing === null || !(bearing >= 0 && bearing < 360)) return null;
  return {
    to: p.loaded[leg + 1], distance: (nm < 0.01 ? "<0.01" : nm.toFixed(2)) + " NM",
    bearing: String(Math.round(bearing) % 360).padStart(3, "0") + "°",
  };
}

/** Announce transitions separately from constantly changing numbers. */
export function navigationStatus(p: PanelReading) {
  if (!p.com.powered) return "CDI · Dark";
  return "CDI · " + p.source + (p.deviation === null ? " · Flagged · No guidance" : " · Valid");
}

export function needleText(value: number) {
  if (!value) return "centered";
  return (Math.round(100 * Math.abs(value)) || "<1") + "% " + side(value);
}

export function readInstrument(id: InstrumentId | StackId, p: PanelReading): string {
  switch (id) {
    case "airspeed": return onAirspeedScale(p.airspeedKt) ? reading(p.airspeedKt, "kt") : "Off scale";
    case "attitude": return p.pitchDeg === null || p.bankDeg === null ? unavailable : [
      p.pitchDeg === 0 ? "Pitch level" : Math.abs(p.pitchDeg).toFixed(1) + "° nose " + (p.pitchDeg > 0 ? "up" : "down"),
      p.bankDeg === 0 ? "wings level" : Math.abs(p.bankDeg).toFixed(1) + "° " + side(p.bankDeg) + " bank",
    ].join(", ");
    case "altitude": return reading(p.altitudeFtMsl, "ft MSL") + " · 29.92 inHg";
    case "turn": return p.turnRateDegPerSec === null || p.ball === null ? unavailable : [
      p.turnRateDegPerSec === 0 ? "No turn" : Math.abs(p.turnRateDegPerSec).toFixed(1) + "°/s " + side(p.turnRateDegPerSec),
      p.ball === 0 ? "ball centered" : "ball " + side(p.ball),
    ].join(", ");
    case "heading": return azimuth(p.headingMagDeg);
    case "vertical": return Math.abs(p.verticalFpm) > 2000 ? "Off scale" : reading(p.verticalFpm, "ft/min");
    case "compass": return azimuth(p.compassMagDeg);
    case "cdi": return !p.com.powered ? "Flagged · no guidance" : p.source + " · " +
      (p.deviation === null ? "invalid" : needleText(p.deviation));
    case "rpm": return reading(p.rpm, "rpm");
    case "oil": return reading(p.oilPsi, "psi");
    case "fuel": return reading(p.fuelL, "L");
    case "flaps": return p.flapsDeg === null ? unavailable : Math.round(p.flapsDeg) + "°";
    case "volts": return reading(p.volts, "V") + (p.volts !== null && p.alternatorWarning ? " · alternator warning" : "");
    case "audio": {
      const { mic, volume, monitor } = p.com.audio;
      const paths = routeCom(p.com).receive.map(path => path.com);
      const keys = comIds.filter(id => monitor[id]);
      const setting = "MIC " + mic + " · " + volume + "% · ";
      if (!p.com.powered) return setting + "Dark";
      return setting + (paths.length ? "monitoring COM " + paths.join(" and ") : "no reception")
        + " · MON " + (keys.join(" and ") || "off");
    }
    case "com1": return !p.com.powered ? "Dark" : "COM 1 " + line(p.com.radio[1]) + " · NAV " + line(p.nav);
    case "com2": return !p.com.powered ? "Dark" : line(p.com.radio[2]);
    case "navigator": {
      if (!p.com.powered) return "Dark";
      const fix = gpsFix(p);
      return [
        navigationStatus(p),
        p.leg === null ? "No active leg" : (p.gpsPassed ? "Ended" : "Active") + " leg " + (p.leg + 1)
          + " · " + p.loaded.slice(p.leg, p.leg + 2).join(" → "),
        ...(fix ? [fix.distance + " to " + fix.to, "Bearing " + fix.bearing + " magnetic"] : []),
        "Draft " + (p.draft.join(" → ") || "empty"), "Loaded " + (p.loaded.join(" → ") || "empty"),
      ].join(" · ");
    }
    case "transponder": return p.xpdr.mode + " · " + (!p.com.powered ? "Dark"
      : p.xpdr.code + (p.xpdr.pending ? " · entry " + p.xpdr.pending : ""));
  }
}
