import {
  CircleGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, ShapeGeometry,
} from "three";
import { onAirspeedScale, type InstrumentId, type PanelReading } from "@/lib/practice/flight/interior/panel";
import { attitude, heading } from "./gyro";
import { box, ivory, label, lathe, metal, plate, print, rad, screw } from "./hardware";
import { dialFace, scales } from "./scales";

function housing(unit: Group, radius: number, id: InstrumentId) {
  const outer = radius + (id === "compass" ? 3 : 4);
  const width = 2 * (outer + 1);
  const parts = [
    plate(width, width, 8, 0x26292b, radius).translate(0, 0, 0.35),
    lathe([[outer, 0.4], [outer, 1.45], [outer - 0.75, 2.35], [radius + 1.1, 2.35],
      [radius, 1.15], [radius, 0]], 0x383c3f),
    lathe([[radius, 0], [radius, -21], [0, -21]], 0x101214),
    lathe([[outer - 0.65, 2.31], [outer - 0.9, 2.38], [outer - 1, 2.35]], 0x6b6c69),
  ];
  let angle = [...id].reduce((n, c) => n + c.charCodeAt(0), 0) * 0.24;
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const d = outer - 5;
    angle += 1.1;
    parts.push(...screw(x * d, y * d, 0.42, angle));
  }
  unit.add(metal(parts));

  // Independent glass with a restrained reflection. Keep legends and
  // fixed references down near their scales to minimize parallax.
  const { ctx, material } = print(2 * radius, 2 * radius);
  const sheen = ctx.createLinearGradient(-radius * 0.4, -radius, radius * 0.23, radius);
  for (const [at, alpha] of [[0, 0.12], [0.25, 0.046], [0.4, 0.035], [0.48, 0.014], [1, 0.01]]) {
    sheen.addColorStop(at, "rgba(213,231,242," + alpha + ")");
  }
  ctx.fillStyle = sheen;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  material.transparent = true;
  material.depthWrite = false;
  const glass = new Mesh(new CircleGeometry(radius, 72), material);
  glass.renderOrder = 3;
  glass.position.z = -1;
  glass.raycast = () => {};
  unit.add(glass);
}

function pointer(unit: Group, length: number, short = false) {
  const shape = new Shape();
  const half = short ? 2.55 : 0.85;
  shape.moveTo(0, length);
  shape.lineTo(half, length - 5);
  shape.lineTo(half * 0.75, 7);
  shape.lineTo(half * 1.5, 4);
  shape.lineTo(half * 1.15, -7.3);
  shape.lineTo(-half * 1.15, -7.3);
  shape.lineTo(-half * 1.5, 4);
  shape.lineTo(-half * 0.75, 7);
  shape.lineTo(-half, length - 5);
  shape.closePath();
  const shaft = new ShapeGeometry(shape);
  const pivot = new Group();
  pivot.name = short ? "Thousands hand" : "Pointer";
  const face = new Mesh(shaft, new MeshBasicMaterial({ color: short ? 0xe9d4a2 : 0xf7f2dc }));
  const shadow = new Mesh(shaft, new MeshBasicMaterial({ color: 0x090a0a }));
  shadow.position.set(0.38, -0.41, short ? -0.36 : -0.7);
  pivot.add(shadow, face);
  pivot.position.z = short ? -11.4 : -10.6;
  unit.add(pivot);
  return pivot;
}

function needles(unit: Group, id: Exclude<InstrumentId, "attitude" | "heading" | "compass" | "cdi">) {
  const hand = pointer(unit, 33.2);
  const thousands = id === "altitude" ? pointer(unit, 20, true) : null;
  const ball = id === "turn" ? metal([lathe([[3.42, -10.5], [3.32, -8.5], [2.8, -7.7], [0, -7.5]], 0x202225, 24)], true) : null;
  if (ball) unit.add(ball);
  unit.add(metal([
    lathe([[4.4, -10.6], [4.4, -8.65], [3.5, -8.15], [0, -8.15]], 0x333638, 28),
    lathe([[1.6, -8.15], [1.35, -7.8], [0, -7.8]], 0xa09a83, 16),
  ], true));
  return (p: PanelReading) => {
    if (id === "altitude") {
      hand.rotation.z = -2 * Math.PI * (p.altitudeFtMsl / 1000);
      thousands!.rotation.z = hand.rotation.z / 10;
      return false;
    }
    if (id === "turn") {
      hand.visible = ball!.visible = p.turnRateDegPerSec !== null && p.ball !== null;
      hand.rotation.z = -8 * rad * Math.max(-6, Math.min(6, p.turnRateDegPerSec ?? 0));
      const offset = 16 * rad * (p.ball ?? 0);
      ball!.position.set(71 * Math.sin(offset), 56 - 71 * Math.cos(offset), 0);
      return !hand.visible;
    }
    if (id === "vertical") {
      hand.visible = Math.abs(p.verticalFpm) <= 2000;
      hand.rotation.z = rad * (90 - 150 * p.verticalFpm / 2000);
      return !hand.visible;
    }
    const values = { airspeed: p.airspeedKt, oil: p.oilPsi, fuel: p.fuelL, rpm: p.rpm, flaps: p.flapsDeg, volts: p.volts };
    const value = values[id];
    const max = scales[id].limit;
    hand.visible = id === "airspeed" ? onAirspeedScale(value) : value !== null && value >= 0 && value <= max;
    hand.rotation.z = rad * (150 - 300 * (value ?? 0) / max);
    return !hand.visible;
  };
}

function badge(unit: Group, text: string, y: number, caution = true) {
  const w = text.length * 3.35 + 4;
  const { ctx, material } = print(w, 7, 192);
  ctx.fillStyle = caution ? "#a83920" : "#121916";
  ctx.fillRect(-w / 2, -3.5, w, 7);
  label(ctx, text, 0, 0, 3.7, caution ? ivory : "#adf9ae", w - 3);
  const flag = new Mesh(new PlaneGeometry(w, 7), material);
  flag.position.set(0, y, -2.7);
  unit.add(flag);
  return flag;
}

function course(unit: Group) {
  const needle = metal([box(1.45, 43, 0.9, 0xe6d584)]);
  const nav = badge(unit, "NAV", 17, false);
  const gps = badge(unit, "GPS", 17, false);
  unit.add(needle);
  return (p: PanelReading) => {
    nav.visible = p.com.powered && p.source === "NAV";
    gps.visible = p.com.powered && p.source === "GPS";
    needle.visible = p.com.powered && p.deviation !== null;
    needle.position.set(28.5 * (p.deviation ?? 0), 0, -6);
    return !needle.visible;
  };
}

export function createDial(id: InstrumentId, radius: number) {
  const group = new Group();
  housing(group, radius, id);
  if (id !== "attitude" && id !== "heading" && id !== "compass") {
    const { ctx, material } = print(82, 82);
    dialFace(ctx, id);
    const face = new Mesh(new CircleGeometry(41.1, 72), material);
    face.position.z = -12;
    group.add(face);
  }
  const sample = id === "attitude" ? attitude(group) : id === "heading" || id === "compass" ? heading(group, id === "compass")
    : id === "cdi" ? course(group) : needles(group, id);
  const offScale = id === "airspeed" || id === "vertical";
  const flag = badge(group, id === "cdi" ? "INVALID" : offScale ? "OFF SCALE" : "OFF",
    id === "heading" ? -22 : id === "attitude" ? -15 : 0);
  const warning = id === "volts" ? badge(group, "ALT", -23) : null;
  return {
    group,
    update(p: PanelReading) {
      flag.visible = sample(p);
      if (warning) warning.visible = p.volts !== null && p.alternatorWarning;
    },
  };
}
