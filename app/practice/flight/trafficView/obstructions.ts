import { Box3, BufferGeometry, Matrix4, Mesh, Sphere, Vector3, type Object3D } from "three";

// The field draws thousands of tree faces in one batch. Give CPU sight
// rays smaller bounding volumes without changing the render geometry,
// duplicating vertex buffers or submitting any of these proxies to WebGL.
export function obstructions(parts: readonly Object3D[]) {
  const proxies: Mesh[] = [];
  const solids: Mesh[] = [];
  const identity = new Matrix4();
  for (const part of parts) {
    if (!(part instanceof Mesh) || !part.material.depthWrite) continue;
    const index = part.geometry.index;
    if (!index || index.count < 12000 || !part.matrixWorld.equals(identity)) {
      solids.push(part);
      continue;
    }
    const position = part.geometry.getAttribute("position");
    const groups = new Map<string, { indices: number[]; bounds: Box3 }>();
    const v = new Vector3();
    for (let i = 0; i < index.count; i += 3) {
      v.fromBufferAttribute(position, index.getX(i));
      const key = Math.floor(v.x / 128) + "," + Math.floor(v.z / 128);
      const group = groups.get(key) ?? { indices: [], bounds: new Box3() };
      for (let k = i; k < i + 3; k++) {
        const j = index.getX(k);
        group.indices.push(j);
        group.bounds.expandByPoint(v.fromBufferAttribute(position, j));
      }
      groups.set(key, group);
    }
    for (const { indices, bounds } of groups.values()) {
      const geometry = new BufferGeometry().setAttribute("position", position).setIndex(indices);
      geometry.boundingBox = bounds;
      geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
      const proxy = new Mesh(geometry, part.material);
      proxies.push(proxy);
      solids.push(proxy);
    }
  }
  return {
    solids,
    dispose() { for (const proxy of proxies) proxy.geometry.dispose(); },
  };
}
