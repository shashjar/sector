import { BufferGeometry, Color, Float32BufferAttribute, type Vector3 } from "three";

// Build static colored surfaces once, batched by material. Order corners
// around convex faces. Calibrate in the part's original meter coordinates.
type Point3 = readonly [number, number, number];
export class Faces {
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly colors = new Map<number, Color>();
  private readonly indices: number[] = [];

  constructor(private readonly point: (p: Point3) => Vector3) {}

  face(paint: number | readonly number[], ...corners: Point3[]) {
    const start = this.xyz.length / 3;
    corners.forEach((point, index) => {
      const hex = typeof paint === "number" ? paint : paint[index];
      if (!this.colors.has(hex)) this.colors.set(hex, new Color(hex));
      this.colors.get(hex)!.toArray(this.rgb, this.rgb.length);
      this.point(point).toArray(this.xyz, this.xyz.length);
      if (index >= 2) this.indices.push(start, start + index - 1, start + index);
    });
  }

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}
