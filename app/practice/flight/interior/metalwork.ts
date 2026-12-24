import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshPhongMaterial, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type XYZ = [x: number, y: number, z: number];

// Join pieces that always move together. One opaque draw per physical
// assembly, with independent pivots retained for switches, handles and axes.
export class Casting {
  private readonly pieces: BufferGeometry[] = [];

  piece(color: number, source: BufferGeometry, center: XYZ) {
    const g = source.index ? source.toNonIndexed() : source;
    g.translate(...center);
    g.deleteAttribute("uv");
    // Preserve colors already baked into shaped cloth and contact shadows.
    if (!g.hasAttribute("color")) {
      const rgb = new Color(color), colors = new Float32Array(g.getAttribute("position").count * 3);
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
      g.setAttribute("color", new Float32BufferAttribute(colors, 3));
    }
    this.pieces.push(g);
  }

  box(color: number, size: XYZ, center: XYZ, radius = 0) {
    this.piece(color, radius ? new RoundedBoxGeometry(...size, 1, radius) : new BoxGeometry(...size), center);
  }

  drum(color: number, radius: number, length: number, center: XYZ, axis: "x" | "y" | "z" = "z", segments = 24) {
    const g = new CylinderGeometry(radius, radius, length, segments);
    if (axis === "z") g.rotateX(Math.PI / 2);
    if (axis === "x") g.rotateZ(-Math.PI / 2);
    this.piece(color, g, center);
  }

  join(parent: Group, finish: Material, name: string, pivot: XYZ = [0, 0, 0]) {
    const mesh = new Mesh(mergeGeometries(this.pieces, false), finish);
    mesh.name = name;
    mesh.position.set(...pivot);
    parent.add(mesh);
    return mesh;
  }
}

export function satin() {
  return new MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x292c2b });
}

export function freeGeometry(group: Group) {
  group.traverse(child => {
    if (child instanceof Mesh) child.geometry.dispose();
  });
  group.removeFromParent();
}
