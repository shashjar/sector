import { CircleGeometry, Group, Mesh, RingGeometry, SphereGeometry } from "three";
import type { PanelReading } from "@/lib/practice/flight/interior/panel";
import { type Ink, ivory, label, print, rad, stroke, yellow } from "./hardware";
import { compass, dialFace } from "./scales";

function triangle(ctx: Ink, x: number, top: number, height: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x - 2.45, top + height);
  ctx.lineTo(x + 2.45, top + height);
  ctx.fill();
}

// The ladder is painted on the moving sphere in degrees. Use an equatorial
// patch centered on the sphere's +Z pole. Fixed wings sit above the card.
function horizon() {
  const extent = 64;
  const { ctx, material } = print(extent * 2, extent * 2, 768);
  const globe = new SphereGeometry(67, 52, 42, Math.PI / 2 - extent * rad, 2 * extent * rad,
    Math.PI / 2 - extent * rad, 2 * extent * rad);
  const colors = ctx.createLinearGradient(0, -32, 0, 32);
  colors.addColorStop(0, "#1d568b");
  colors.addColorStop(0.49, "#5d9fcc");
  colors.addColorStop(0.51, "#955d36");
  colors.addColorStop(1, "#56351e");
  ctx.fillStyle = colors;
  ctx.fillRect(-extent, -extent, extent * 2, extent * 2);
  stroke(ctx, [[-extent, 0], [extent, 0]], 0.96);
  for (let pitch = -35; pitch <= 35; pitch += 5) {
    if (!pitch) continue;
    const long = pitch % 10 === 0;
    const half = long ? 8 : 3.8;
    const sign = Math.sign(pitch);
    stroke(ctx, [[-half, -pitch + sign * 1.4], [-half, -pitch], [half, -pitch], [half, -pitch + sign * 1.4]], 0.58);
    if (long && Math.abs(pitch) <= 20) for (const x of [-12.8, 12.8]) label(ctx, String(Math.abs(pitch)), x, -pitch, 3.65, ivory, 6);
  }
  const mesh = new Mesh(globe, material);
  mesh.position.z = -72;
  return mesh;
}

export function attitude(unit: Group) {
  const ball = horizon();
  ball.name = "Horizon";
  const ring = print(82, 82);
  // The bank markings belong to the case. Its moving index follows the sky.
  dialFace(ring.ctx, "attitude");
  const bezel = new Mesh(new RingGeometry(31, 41.1, 72), ring.material);
  bezel.position.z = -8;
  const moving = print(82, 82, 256);
  triangle(moving.ctx, 0, -32.8, 4.3, yellow);
  moving.material.transparent = true;
  moving.material.depthWrite = false;
  const marker = new Mesh(new CircleGeometry(41, 56), moving.material);
  marker.position.z = -3;
  marker.raycast = () => {};
  unit.add(ball, bezel, marker);
  fixedIndex(unit, "attitude", 41, -4);
  return (p: PanelReading) => {
    ball.visible = marker.visible = p.pitchDeg !== null && p.bankDeg !== null;
    ball.rotation.set((p.pitchDeg ?? 0) * rad, 0, (p.bankDeg ?? 0) * rad, "ZXY");
    marker.rotation.z = ball.rotation.z;
    return !ball.visible;
  };
}

export function heading(unit: Group, small: boolean) {
  const sheet = print(small ? 58 : 82, small ? 58 : 82);
  compass(sheet.ctx, small);
  const card = new Mesh(new CircleGeometry(small ? 29 : 41, 72), sheet.material);
  card.name = "Compass card";
  card.position.z = -12;
  unit.add(card);
  fixedIndex(unit, small ? "compass" : "heading", small ? 29 : 41, -11.2);
  return (p: PanelReading) => {
    const value = small ? p.compassMagDeg : p.headingMagDeg;
    card.visible = value !== null;
    card.rotation.z = (value ?? 0) * rad;
    return !card.visible;
  };
}

function fixedIndex(unit: Group, id: string, radius: number, z: number) {
  const { ctx, material } = print(radius * 2, radius * 2);
  material.transparent = true;
  material.depthWrite = false;
  const index = new Mesh(new CircleGeometry(radius, 64), material);
  index.position.z = z;
  index.renderOrder = 2;
  index.raycast = () => {};
  unit.add(index);
  if (id === "attitude") {
    for (const d of [-1, 1]) {
      const edge: [number, number][] = [[d * 28, 0], [d * 10, 0], [d * 10, 4.3]];
      stroke(ctx, edge, 3.1, "#24211d");
      stroke(ctx, edge, 1.65, yellow);
    }
    ctx.fillStyle = yellow;
    ctx.beginPath();
    ctx.arc(0, 0, 1.55, 0, 2 * Math.PI);
    ctx.fill();
  }
  if (id === "compass") {
    triangle(ctx, 0, -22, -5.3, ivory);
    stroke(ctx, [[0, -11], [0, 9]], 0.9, yellow);
  }
  if (id === "heading") {
    triangle(ctx, 0, -32.6, -5.5, yellow);
    for (const d of [-1, 1]) {
      stroke(ctx, [[d * 32, 0], [d * 37.2, 0]], 1.3);
      stroke(ctx, [[d * 21, -21], [d * 26, -26]], 1.2);
    }
    stroke(ctx, [[0, -13], [0, 14]], 2.25, yellow);
    stroke(ctx, [[-14, 1], [0, -2], [14, 1]], 2.55, yellow);
    stroke(ctx, [[-5, 12], [5, 12]], 1.8, yellow);
  }
}
