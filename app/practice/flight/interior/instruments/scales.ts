import type { InstrumentId } from "@/lib/practice/flight/interior/panel";
import { type Ink, ivory, label, rad, stroke, yellow } from "./hardware";

// Scale measurements are in mm on the dial itself. Positive angles turn
// clockwise from the index at twelve o'clock.
export const scales = {
  airspeed: { limit: 120, unit: "KNOTS", title: "AIRSPEED", step: 2, major: 10, divisor: 1 },
  rpm: { limit: 3000, unit: "RPM × 100", title: "ENGINE", step: 100, major: 500, divisor: 100 },
  oil: { limit: 80, unit: "PSI", title: "OIL PRESS", step: 10, major: 10, divisor: 1 },
  fuel: { limit: 80, unit: "LITERS", title: "FUEL", step: 2, major: 10, divisor: 1 },
  flaps: { limit: 20, unit: "DEGREES", title: "FLAPS", step: 1, major: 5, divisor: 1 },
  volts: { limit: 32, unit: "VOLTS", title: "MAIN BUS", step: 1, major: 4, divisor: 1 },
} as const;

export function background(ctx: Ink, radius = 41) {
  const falloff = ctx.createRadialGradient(0, -4, 1, 0, 0, radius);
  falloff.addColorStop(0, "#242626");
  falloff.addColorStop(0.79, "#181b1c");
  falloff.addColorStop(0.97, "#0e1011");
  falloff.addColorStop(1, "#030506");
  ctx.fillStyle = falloff;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
}

function tick(ctx: Ink, degrees: number, outer: number, length: number, width: number, color = ivory) {
  ctx.save();
  ctx.rotate(degrees * rad);
  ctx.fillStyle = color;
  ctx.fillRect(-width / 2, -outer, width, length);
  ctx.restore();
}

function number(ctx: Ink, value: number, degrees: number, radius = 24, max = 13) {
  label(ctx, String(value), Math.sin(degrees * rad) * radius, -Math.cos(degrees * rad) * radius, 4.5, ivory, max);
}

function single(ctx: Ink, id: keyof typeof scales) {
  const { limit, title, unit, step, major, divisor } = scales[id];
  for (let value = 0; value <= limit; value += step) {
    const angle = 300 * (value / limit - 0.5);
    const large = value % major === 0;
    tick(ctx, angle, 35, large ? 6 : 3.4, large ? 1.35 : 0.74);
    if (large) number(ctx, value / divisor, angle, id === "airspeed" ? 24.4 : 23, id === "airspeed" ? 9.4 : 12);
  }
  label(ctx, title, 0, -12, 3.2, ivory, 27);
  label(ctx, unit, 0, 12.6, 2.95, "#c3c4bd", 25);
}

function vertical(ctx: Ink) {
  for (let step = -20; step <= 20; ++step) {
    const degrees = -90 + 7.5 * step;
    const large = step % 5 === 0;
    tick(ctx, degrees, 35, large ? 6 : 3, large ? 1.35 : 0.68);
    if (large) number(ctx, Math.abs(step), degrees);
  }
  label(ctx, "VERTICAL", 0, -11.3, 3.3);
  label(ctx, "SPEED", 0, -6.5, 3.3);
  label(ctx, "100 FT / MIN", 0, 10, 2.9);
  label(ctx, "UP", 23, -5.2, 2.6);
  label(ctx, "DN", 23, 5.2, 2.6);
  stroke(ctx, [[21, 0], [27, 0]], 0.5);
}

function altitude(ctx: Ink) {
  for (let i = 0; i < 50; i++) {
    const major = i % 5 === 0;
    tick(ctx, i * 7.2, 35, major ? 6 : 3, major ? 1.45 : 0.8);
    if (major) number(ctx, i / 5, i * 7.2);
  }
  label(ctx, "ALT", 0, -13.5, 4.1);
  label(ctx, "FEET", 0, -8.8, 2.6, "#ccccbe");
  ctx.fillStyle = "#68706f";
  ctx.fillRect(6, -4, 14, 8);
  ctx.fillStyle = "#090b0d";
  ctx.fillRect(6.4, -3.6, 13.2, 7.2);
  label(ctx, "29.92", 13, 0, 3.8, ivory, 11.5);
}

function turn(ctx: Ink) {
  for (const d of [-24, 0, 24]) tick(ctx, d, 34, 7, 1.7);
  label(ctx, "L", -21.5, -23, 4.5);
  label(ctx, "R", 21.5, -23, 4.5);
  label(ctx, "2 MIN", 0, -13, 3.5);
  label(ctx, "TURN", 0, 26, 3.2);
  ctx.lineCap = "round";
  for (const [width, color] of [[10, "#090b0c"], [8, "#abae9c"], [6.7, "#dedccc"]] as const) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, -56, 71, 74 * rad, 106 * rad);
    ctx.stroke();
  }
  for (const x of [-4.2, 4.2]) stroke(ctx, [[x, 11], [x, 19]], 0.72, "#141714");
}

function course(ctx: Ink) {
  ctx.strokeStyle = "#c4c2b1";
  ctx.lineWidth = 0.65;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.arc(i * 5.7, 0, i ? 0.95 : 2.5, 0, 2 * Math.PI);
    ctx.stroke();
  }
  for (const y of [-31, 31]) tick(ctx, y > 0 ? 180 : 0, 34, 9, 1.35);
  label(ctx, "COURSE", 0, 17, 3.5);
}

export function compass(ctx: Ink, small: boolean) {
  const radius = small ? 29 : 41;
  background(ctx, radius);
  const names = ["N", "E", "S", "W"];
  for (let d = 0; d < 360; d += 5) {
    const major = d % 30 === 0, cardinal = d % 90 === 0;
    tick(ctx, d, radius - 5, major ? 4 : 2.2, major ? 1.35 : 0.61);
    if (!major) continue;
    ctx.save();
    ctx.rotate(d * rad);
    label(ctx, cardinal ? names[d / 90] : String(d / 10), 0, small ? -15.5 : -25, cardinal ? 5 : 4.5,
      cardinal ? yellow : ivory, small ? 6.25 : 10);
    ctx.restore();
  }
}

export function dialFace(ctx: Ink, id: InstrumentId) {
  background(ctx);
  switch (id) {
    case "vertical": return vertical(ctx);
    case "altitude": return altitude(ctx);
    case "turn": return turn(ctx);
    case "cdi": return course(ctx);
    case "attitude":
      for (const angle of [-30, -20, -10, 0, 10, 20, 30]) {
        tick(ctx, angle, 38.3, angle % 30 ? 3.1 : 5.8, 1.3);
      }
      return;
    case "heading": case "compass": return;
    default: single(ctx, id);
  }
}
