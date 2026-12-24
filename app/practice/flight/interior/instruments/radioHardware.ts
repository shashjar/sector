import { Group } from "three";
import { box, ivory, label, lathe, metal, plate, rad, screw, stroke, surfaceInk } from "./hardware";

export function chassis(height: number) {
  const depth = height / 2;
  const parts = [
    box(160, height, 2.4, 0x16191c).translate(0, 0, -1),
    plate(159, height - 0.8, 2, 0x272a2e).translate(0, 0, 0.26),
    box(155, 0.75, 1, 0x6b6d6c).translate(0, depth - 1.2, 0.4),
    box(156, 1, 1, 0x0f1011).translate(0, -depth + 1.25, 0.4),
  ];
  for (const x of [-76, 76]) for (const dir of [-1, 1]) {
    parts.push(...screw(x, dir * (depth - 4.6), 0.55, (x + dir * height) * rad));
  }
  return metal(parts);
}

function knurl(radius: number, top: number, bottom: number, grooves: number) {
  // Cut real grooves around the barrel. Leave the face and index intact.
  const points = lathe([[radius - 0.6, bottom], [radius, bottom + 1], [radius, top - 1.1],
    [radius - 1.1, top], [0, top]], 0x313436, grooves * 2);
  const positions = points.getAttribute("position");
  const inset = 1 - 0.65 / radius;
  for (let i = 5; i < positions.count; i += 10) {
    for (const row of [i + 1, i + 2]) {
      positions.setXY(row, positions.getX(row) * inset, positions.getY(row) * inset);
    }
  }
  points.computeVertexNormals();
  return points;
}

export function dial(parent: Group, id: string, x: number, y: number, ring: "inner" | "outer" | "single") {
  const inner = ring === "inner", outer = ring === "outer";
  const radius = inner ? 7 : outer ? 13 : 11;
  const height = inner ? 28 : outer ? 16 : 20;
  const parts = [
    knurl(radius, height, inner ? 16 : 2.1, inner ? 20 : 32),
    lathe([[radius - 2, height], [radius - 2.65, height + 0.45], [0, height + 0.45]], 0x181a1d, 32),
  ];
  if (!inner) {
    parts.push(lathe([[radius + 1.5, 0.4], [radius + 1.5, 1.1], [radius, 2.1], [0, 2.1]], 0x121415, 38));
  }
  parts.push(box(1.25, 3.7, 0.52, 0xd2cbb5).translate(0, radius - 3.05, height + 0.46));
  const cap = metal(parts);
  cap.position.set(x, y, 0);
  cap.userData.controlId = id;
  parent.add(cap);
  return cap;
}

export function key(parent: Group, id: string, x: number, y: number, mark: string) {
  // One mesh per independently pressable key. The moving cap and the
  // legend share a UV map. Fixed edges sample the white margin.
  const surface = plate(13.35, 13.35, 1.6, 0xffffff).translate(0, -0.15, 4.45);
  const base = [
    box(14, 14, 3.5, 0x24262a).translate(0, 0, 2.65),
    plate(14, 14, 1.65, 0x626467).translate(0, 0, 4.42),
  ];
  for (const part of base) {
    const uv = part.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 0);
  }
  const top = surface.getAttribute("uv");
  for (let i = 0; i < top.count; i++) {
    top.setXY(i, 0.5 + top.getX(i) / 16, 0.5 + top.getY(i) / 16);
  }
  const button = metal([...base, surface]);
  const { ctx, texture } = surfaceInk(16, 16, 128);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-8, -8, 16, 16);
  ctx.fillStyle = "#373b3d";
  ctx.fillRect(-7.25, -7.25, 14.5, 14.5);
  if (mark === "transfer" || mark === "SRC") {
    for (const s of [-1, 1]) {
      stroke(ctx, [[-4.7 * s, -1.2 * s], [4.1 * s, -1.2 * s], [1.4 * s, -3.9 * s]], 0.89);
    }
  } else if (mark === "LOAD") {
    stroke(ctx, [[0, -4.3], [0, 1.9]], 1.15);
    stroke(ctx, [[-3.4, -1.1], [0, 2.3], [3.4, -1.1]], 1.15);
    stroke(ctx, [[-4.6, 2.1], [-4.6, 4.4], [4.6, 4.4], [4.6, 2.1]], 0.9);
  } else if (mark === "ACT") {
    stroke(ctx, [[-3.2, -4.1], [4.2, 0], [-3.2, 4.1], [-3.2, -4.7]], 1.1);
  } else if (mark === "CLR") {
    stroke(ctx, [[-5, 0], [-2, -3.5], [4.6, -3.5], [4.6, 3.5], [-2, 3.5], [-5.3, -0.35]], 0.9);
    stroke(ctx, [[-0.3, -1.65], [2.8, 1.65]], 0.85);
    stroke(ctx, [[-0.3, 1.65], [2.8, -1.65]], 0.85);
  } else if (mark === "CXL") {
    stroke(ctx, [[-3.4, -3.4], [3.4, 3.4]], 1.35);
    stroke(ctx, [[-3.4, 3.4], [3.4, -3.4]], 1.35);
  } else if (mark === "ADD" || mark === "DEL") {
    stroke(ctx, [[-4, 0], [4, 0]], 1.45);
    if (mark === "ADD") stroke(ctx, [[0, -4], [0, 4]], 1.45);
  } else {
    label(ctx, mark, 0, 0, 5.3, ivory, 11.9);
  }
  button.material.map = texture;
  button.position.set(x, y, 0);
  button.userData.controlId = id;
  button.userData.key = true;
  parent.add(button);
  return button;
}
