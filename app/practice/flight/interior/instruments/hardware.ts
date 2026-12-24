// Parts are machined in millimeters in their own local XY plane.
// Positive Z points out of the fascia toward the seated pilot.
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshPhongMaterial, Path, Shape, ShapeGeometry, SRGBColorSpace, Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const rad = Math.PI / 180;
export type Part = BufferGeometry;

export function color(part: Part, hex: number) {
  const c = new Color(hex);
  const count = part.getAttribute("position").count;
  const colors = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  return part.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

export const box = (w: number, h: number, depth: number, hex: number) =>
  color(new BoxGeometry(w, h, depth), hex);

// A lathed profile runs from the back outer edge up over the lip, then in
// and down toward the axle. Split the profile to make a sharp edge.
type Profile = readonly [radius: number, height: number][];
export const lathe = (profile: Profile, hex: number, segments = 56) =>
  color(new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), segments).rotateX(Math.PI / 2), hex);

export function plate(width: number, height: number, curve: number, hex: number, hole?: number) {
  const x = width / 2, y = height / 2;
  const shape = new Shape();
  shape.moveTo(-x + curve, -y);
  shape.lineTo(x - curve, -y);
  shape.quadraticCurveTo(x, -y, x, -y + curve);
  shape.lineTo(x, y - curve);
  shape.quadraticCurveTo(x, y, x - curve, y);
  shape.lineTo(-x + curve, y);
  shape.quadraticCurveTo(-x, y, -x, y - curve);
  shape.lineTo(-x, -y + curve);
  shape.quadraticCurveTo(-x, -y, -x + curve, -y);
  if (hole) {
    const aperture = new Path();
    aperture.absarc(0, 0, hole, 0, 2 * Math.PI, true);
    shape.holes.push(aperture);
  }
  return color(new ShapeGeometry(shape, hole ? 24 : 5), hex);
}

// Combine nonmoving surfaces *within* one physical control. Preserve a
// distinct mesh for each movable or separately pickable piece.
export function metal(parts: Part[], polished = false) {
  const mesh = new Mesh(mergeGeometries(parts), new MeshPhongMaterial({
    vertexColors: true, specular: polished ? 0x777575 : 0x23272a, shininess: polished ? 50 : 22,
  }));
  for (const part of parts) part.dispose();
  return mesh;
}

export function screw(x: number, y: number, z: number, angle: number) {
  const head = lathe([[2.1, 0], [2, 0.42], [1.55, 0.83], [0, 1]], 0x716f68, 12).translate(x, y, z);
  const groove = (a: number) => box(2.65, 0.44, 0.22, 0x181a1a).rotateZ(a).translate(x, y, z + 0.98);
  return [head, groove(angle), groove(angle + Math.PI / 2)];
}

// A local, original print surface. The artwork shares one physical scale
// across textures, with +Y down in the canvas and +Y up in the scene.
export function surfaceInk(width: number, height: number, pixels = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = Math.round(pixels * height / width);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Instrument printing unavailable");
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return { ctx, texture };
}

export function print(width: number, height: number, pixels = 512) {
  const { ctx, texture } = surfaceInk(width, height, pixels);
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  return { ctx, material, texture };
}

export type Ink = CanvasRenderingContext2D;
export const ivory = "#efece0";
export const yellow = "#f7b94c";

export function label(ctx: Ink, value: string, x: number, y: number, height: number, fill = ivory, width?: number) {
  ctx.fillStyle = fill;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  // Specify cap height instead of the larger line box.
  ctx.font = "600 100px Arial, sans-serif";
  const cap = ctx.measureText("M").actualBoundingBoxAscent;
  ctx.font = "600 " + height * 100 / (cap || 70) + "px Arial, sans-serif";
  ctx.fillText(value, x, y + height / 2, width);
}

export function stroke(ctx: Ink, points: readonly [number, number][], thickness: number, ink = ivory) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = thickness;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.stroke();
}
