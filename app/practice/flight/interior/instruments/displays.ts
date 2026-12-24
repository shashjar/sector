import { mhz, type Radio } from "@/lib/practice/avionics";
import { routeCom } from "@/lib/practice/flight/com";
import { gpsFix, type PanelReading } from "@/lib/practice/flight/interior/panel";
import { positionLabel, type StackReading } from "@/lib/practice/flight/stack";
import { type Ink, ivory, label, rad, stroke, yellow } from "./hardware";

const live = "#beffaf";
const standby = "#ffcf7b";
// Seven glass segments per digit. The period does not occupy a whole digit.
const patterns = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"];

function digits(ctx: Ink, value: string, x: number, y: number, height: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  const factor = height / 6;
  ctx.scale(factor, factor);
  const advance = (symbol: string) => symbol === "." ? 1.95 : 4.8;
  ctx.translate(-[...value].reduce((w, c) => w + advance(c), 0) / 2, 0);
  function bar(on: boolean, x: number, y: number, rotation: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = on ? color : "#19231d";
    ctx.shadowColor = color;
    ctx.shadowBlur = on ? 2.8 : 0;
    ctx.beginPath();
    ctx.moveTo(-1.31, 0);
    ctx.lineTo(-0.97, -0.35);
    ctx.lineTo(0.97, -0.35);
    ctx.lineTo(1.31, 0);
    ctx.lineTo(0.97, 0.35);
    ctx.lineTo(-0.97, 0.35);
    ctx.fill();
    ctx.restore();
  }
  for (const c of value) {
    if (c === ".") {
      ctx.fillStyle = color;
      ctx.fillRect(0.52, 2.05, 0.9, 0.9);
    } else {
      const lit = patterns[Number.parseInt(c, 10)] ?? "";
      bar(lit.includes("a"), 2.4, -2.69, 0);
      bar(lit.includes("b"), 3.79, -1.37, Math.PI / 2);
      bar(lit.includes("c"), 3.79, 1.37, Math.PI / 2);
      bar(lit.includes("d"), 2.4, 2.69, 0);
      bar(lit.includes("e"), 1.01, 1.37, Math.PI / 2);
      bar(lit.includes("f"), 1.01, -1.37, Math.PI / 2);
      bar(lit.includes("g"), 2.4, 0, 0);
    }
    ctx.translate(advance(c), 0);
  }
  ctx.restore();
}

function inset(ctx: Ink, x: number, y: number, w: number, h: number) {
  const left = x - w / 2, top = y - h / 2;
  ctx.fillStyle = "#51555a";
  ctx.fillRect(left - 0.78, top + 0.4, w + 1.56, h + 0.85);
  ctx.fillStyle = "#090b0d";
  ctx.fillRect(left - 0.85, top - 0.98, w + 1.7, h + 1.5);
  const window = ctx.createLinearGradient(0, top, 0, top + h);
  window.addColorStop(0, "#182023");
  window.addColorStop(0.5, "#0e1515");
  window.addColorStop(1, "#060b0a");
  ctx.fillStyle = window;
  ctx.fillRect(left, top, w, h);
}

export const comRows = (first: boolean) => first ? [
  { row: "COM 1", id: "com1", y: 18 * Math.sqrt(1.04) },
  { row: "NAV", id: "nav", y: -18 * Math.sqrt(1.04) },
] : [{ row: "COM 2", id: "com2", y: 0 }];

function frequency(ctx: Ink, x: number, radio: Readonly<Radio>, active: boolean, lit: boolean) {
  inset(ctx, x, 0, 36, 12.6);
  if (lit) digits(ctx, active ? mhz(radio.active) : radio.standby, x, 0, 6, active ? live : standby);
}

export function comPanel(ctx: Ink, p: PanelReading, first: boolean) {
  const { com, nav } = p;
  const receiver = first ? 1 : 2;
  const tx = routeCom(com).transmit?.com === receiver;
  for (const { row, id, y } of comRows(first)) {
    ctx.save();
    ctx.translate(0, -y);
    const radio = id === "nav" ? nav : com.radio[receiver];
    if (first) label(ctx, row, -65, -11.25, 2.85, ivory, 16);
    label(ctx, first ? "ACT" : "ACTIVE", first ? -48 : -55, -11.25, 2.7);
    label(ctx, "STBY", -15, -11.25, 2.7);
    label(ctx, "XFER", 17, -11.25, 2.55);
    if (id !== "nav" && tx) label(ctx, "TX", -65, 11.55, 2.85, yellow);
    if (id !== "nav" && routeCom(com).receive.some(path => path.com === receiver)) label(ctx, "RX", -56, 11.55, 2.85, live);
    label(ctx, "MHz", -15, 11.75, 2.4, "#bfc3c1");
    frequency(ctx, -55, radio, true, com.powered);
    frequency(ctx, -15, radio, false, com.powered);
    ctx.restore();
  }
  if (first) stroke(ctx, [[-73, 0], [71, 0]], 0.45, "#696868");
  else {
    label(ctx, "COM 2", -61, -24, 4.1);
    stroke(ctx, [[-44, -24], [69, -24]], 0.6, "#797976");
    label(ctx, "WHOLE    FINE", 52, 23, 2.5);
    label(ctx, "25 kHz", -59, 24.5, 2.5, "#b9bcb8");
  }
}

export function audioPanel(ctx: Ink, p: PanelReading) {
  label(ctx, "MIC", -59, -19.2, 3.2);
  label(ctx, "1", -70, -12.5, 3.4);
  label(ctx, "2", -48, -12.5, 3.4);
  label(ctx, "EXTRA MON", -11.5, -17.2, 3.15);
  for (const id of [1, 2] as const) {
    const x = id === 1 ? -25 : 2;
    inset(ctx, x, -11, 7.5, 2.2);
    if (p.com.powered && p.com.audio.monitor[id]) {
      ctx.fillStyle = live;
      ctx.fillRect(x - 3, -11.65, 6, 1.3);
    }
    label(ctx, "COM " + id, x, 13.5, 3.05);
  }
  for (let d = -135; d <= 135; d += 27) {
    ctx.save();
    ctx.translate(52, 0);
    ctx.rotate(d * rad);
    stroke(ctx, [[0, -13.9], [0, -15.8]], 0.62);
    ctx.restore();
  }
  label(ctx, "VOL", 52, -20, 3.15);
  label(ctx, "−", 40.5, 15, 3.15);
  label(ctx, "+", 64, 15, 3.15);
  for (const x of [-38, 20]) stroke(ctx, [[x, -18], [x, 18]], 0.56, "#676967");
}

export const navigatorKeys = ["ADD", "DEL", "LOAD", "ACT", "SRC", "CXL"];

export function navigatorPanel(ctx: Ink, p: PanelReading, selector?: StackReading["selector"]) {
  label(ctx, "NAVIGATOR", -59, -46, 3.15);
  label(ctx, "FIX", 52, -35, 3.05);
  label(ctx, "POSITION", 52, 9, 2.7);
  navigatorKeys.forEach((name, i) => label(ctx, name, -60 + 24 * i, 25, 2.7));
  inset(ctx, -22, -15, 102, 48);
  if (!p.com.powered) return;
  const active = p.leg !== null ? p.loaded.slice(p.leg, p.leg + 2).join(" → ") : "NONE";
  const info = [
    ["DRAFT", p.draft.join("  ") || "EMPTY"],
    ["LOADED", p.loaded.join("  ") || "EMPTY"],
  ];
  for (const [i, row] of info.entries()) {
    const y = -32 + i * (selector ? 8.3 : 10.1);
    label(ctx, row[0], -58, y, 3.5, "#7aa69a");
    label(ctx, row[1], -10, y, 4.1, "#c1ffd7", 63);
  }
  if (selector) {
    label(ctx, "FIX", -58, -15.4, 3.5, "#7aa69a");
    label(ctx, selector.fix, -28, -15.4, 4.1, standby, 28);
    label(ctx, positionLabel(selector, p.draft.length).toUpperCase(), 9, -15.4, 4.1, standby, 27);
  }
  // Keep the green active destination next to its values, even while the
  // amber selector points at a different draft fix or loaded leg.
  const activeY = selector ? -7.2 : -11.8;
  const leg = p.leg === null ? "ACT" : (p.gpsPassed ? "END " : "ACT ") + (p.leg + 1);
  label(ctx, leg, -58, activeY, 3.5, p.gpsPassed ? standby : "#7aa69a");
  label(ctx, active, -10, activeY, 4.1, p.gpsPassed ? standby : live, 63);
  const y = selector ? 2.6 : 0.7;
  stroke(ctx, [[-69, y - 5], [25, y - 5]], 0.5, "#456b68");
  label(ctx, "CDI", -64, y, 3.3, "#8dbab0");
  label(ctx, p.source, -51, y, 4.2, live);
  const fix = gpsFix(p);
  if (fix) {
    label(ctx, fix.distance, -23, y, 4.6, live, 31);
    label(ctx, "BRG", -1.6, y, 3.3, "#8dbab0");
    label(ctx, fix.bearing + "M", 16, y, 4.6, live, 19);
  } else if (p.deviation === null) label(ctx, p.source === "GPS" && p.gpsPassed ? "LEG END    FLAG" : "FLAG", 0, y, 3.65, standby);
}

export function transponderPanel(ctx: Ink, p: PanelReading) {
  const { xpdr } = p;
  label(ctx, "CODE", -56, -26, 2.8);
  label(ctx, "ENTRY", -25, -26, 2.8);
  label(ctx, "CLR", 0, -26, 2.7);
  label(ctx, "CXL", 23, -26, 2.7);
  for (const [i, name] of ["STBY", "ON", "ALT"].entries()) label(ctx, name, 40 + i * 15, i === 1 ? -29 : -24, 2.65, ivory, 11.5);
  inset(ctx, -56, -14, 31, 13);
  inset(ctx, -25, -14, 25, 13);
  if (p.com.powered) {
    digits(ctx, xpdr.code, -56, -14, 7.8, live);
    digits(ctx, xpdr.pending.padEnd(4, " "), -25, -14, 6.15, standby);
  }
}
