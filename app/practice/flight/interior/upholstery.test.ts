import { BoxGeometry, Color, Float32BufferAttribute, Group, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from "three";
import { afterAll, describe, expect, it } from "vitest";
import { cabinPoint, type Body } from "@/lib/practice/flight/projection";
import { createShell } from "../outside/shell";
import { cabinLining } from "./enclosure";
import { Casting } from "./metalwork";
import { furnish } from "./upholstery";

const cabin = createShell({ backing: false });
const lining = cabinLining().join(new Group(), new MeshBasicMaterial(), "trim");
afterAll(() => {
  for (const mesh of [cabin, lining]) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

describe("Trainer A door and window boundaries", () => {
  it("keeps both pillars at their analytical tangents at normal and extreme eyes", () => {
    const eyes: Body[] = [[0, -0.28, 1.70], [0.09, -0.39, 1.78], [-0.06, -0.15, 1.62]];
    for (const [f, r, u] of eyes) {
      for (const post of [-0.60, 0.60]) {
        const center = Math.atan2(post - r, 0.46 - f);
        const arc = Math.asin(0.02 / Math.hypot(0.46 - f, post - r));
        for (const sign of [-1, 1]) {
          const occlusion = [0.99, 1.01].map(factor => {
            const a = center + sign * factor * arc;
            const ray = new Raycaster(cabinPoint([f, r, u]), new Vector3(Math.sin(a), 0, -Math.cos(a)));
            return ray.intersectObjects([cabin, lining])[0]?.object;
          });
          expect(occlusion[0]).toBe(cabin);
          expect(occlusion[1]).toBeUndefined();
        }
      }
    }
  });

  it("keeps the sill and roof rail solid, without trimming the clear opening", () => {
    for (const side of [-1, 1]) {
      const eye = cabinPoint([0, -0.28, 1.70]);
      const blocked = [1.228, 1.232, 1.918, 1.922].map(height => {
        const dir = cabinPoint([0, side * 0.62, height]).sub(eye);
        const far = dir.length() + 0.01;
        return new Raycaster(eye, dir.normalize(), 0, far).intersectObjects([cabin, lining]).length > 0;
      });
      expect(blocked).toEqual([true, false, false, true]);
    }
  });

  it("preserves the narrow over-the-shoulder blind spot on a right glance", () => {
    const fromSeat = (origin: Body, yaw: number, down: number) => {
      const a = yaw * Math.PI / 180;
      const dir = new Vector3(Math.sin(a), -Math.tan(down * Math.PI / 180), -Math.cos(a));
      return new Raycaster(cabinPoint(origin), dir.normalize()).intersectObjects([cabin, lining])[0]?.object;
    };
    expect(fromSeat([0, -0.28, 1.7], 106, 14)).toBe(lining);
    expect(fromSeat([-0.06, -0.15, 1.62], 103, 20)).toBe(lining);
    expect(fromSeat([-0.06, -0.15, 1.62], 106, 8)).toBeUndefined();
  });

  it("seats face up, padding faces inward and knee space ahead of the cushion stays clear", () => {
    for (const side of [-1, 1]) {
      const eye = cabinPoint([0, side * 0.28, 1.7]);
      const seat = new Raycaster(eye, new Vector3(0, -1, 0)).intersectObject(lining)[0];
      expect(seat.point.y).toBeCloseTo(0.90, 1);
      const raised = new Raycaster(cabinPoint([0, side * 0.455, 1.7]), new Vector3(0, -1, 0));
      expect(raised.intersectObject(lining)[0].point.y).toBeGreaterThan(seat.point.y + 0.01);
      const elbow = new Raycaster(cabinPoint([0, side * 0.28, 1.1]), new Vector3(side, 0, 0));
      expect(elbow.intersectObject(lining)[0].point.x * side).toBeCloseTo(0.535, 2);
      const knee = new Raycaster(cabinPoint([0.18, side * 0.28, 1]), new Vector3(0, -1, 0));
      expect(knee.intersectObject(lining)[0].point.y).toBeLessThan(0.5);
    }
  });
});

describe("static color batching", () => {
  it("retains indexed baked colors and defaults unpainted pieces to linear RGB", () => {
    const casting = new Casting();
    const box = new BoxGeometry();
    const values = new Float32Array(box.getAttribute("position").count * 3).fill(0.25);
    box.setAttribute("color", new Float32BufferAttribute(values, 3));
    casting.piece(0, box, [0, 0, 0]);
    casting.box(0x804030, [1, 1, 1], [1, 0, 0]);
    const mesh = casting.join(new Group(), lining.material, "test");
    const { color, position } = mesh.geometry.attributes;
    expect(color.count).toBe(position.count);
    expect(new Color().fromBufferAttribute(color, 0).toArray()).toEqual([0.25, 0.25, 0.25]);
    expect(new Color().fromBufferAttribute(color, color.count - 1).getHex()).toBe(0x804030);
    mesh.geometry.dispose();
    box.dispose();
  });

  it("closes recessed seams without folding triangles or projecting through the sidewalls", () => {
    const casting = new Casting();
    for (const side of [-1, 1]) furnish(casting, side);
    const { geometry } = casting.join(new Group(), lining.material, "trim");
    const { position, normal } = geometry.attributes;
    const triangle = new Triangle(), face = new Vector3(), vertex = new Vector3();
    let leastAlignment = Infinity;
    for (let i = 0; i < position.count; i += 3) {
      triangle.setFromAttributeAndIndices(position, i, i + 1, i + 2).getNormal(face);
      let alignment = 0;
      for (let j = 0; j < 3; ++j) alignment += vertex.fromBufferAttribute(normal, i + j).dot(face);
      leastAlignment = Math.min(leastAlignment, alignment);
    }
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.x).toBeGreaterThan(-0.62);
    expect(geometry.boundingBox!.max.x).toBeLessThan(0.62);
    expect(leastAlignment).toBeGreaterThan(0);
    geometry.dispose();
  });

  it("uses two opaque batches with bounded geometry and complete RGB triplets", () => {
    let triangles = 0;
    for (const { geometry, material } of [lining, cabin]) {
      const { color, position } = geometry.attributes;
      expect(geometry.groups).toHaveLength(0);
      expect(material.transparent).toBe(false);
      expect(color.itemSize).toBe(3);
      expect(color.count).toBe(position.count);
      expect(color.array.every(v => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
      triangles += (geometry.index?.count ?? position.count) / 3;
    }
    expect(triangles).toBeLessThan(10_000);
  });
});
