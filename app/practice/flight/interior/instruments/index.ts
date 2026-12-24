import { Group, Mesh, type BufferGeometry, type Material, type Texture } from "three";
import { instrumentLayout, stackLayout, panelY, type PanelReading } from "@/lib/practice/flight/interior/panel";
import { createDial } from "./dial";
import { createUnit } from "./stack";
import type { StackPaint } from "@/lib/practice/flight/stack";

export function createInstruments() {
  const group = new Group();
  const displays: ((value: PanelReading, stack?: StackPaint) => void)[] = [];
  for (const part of [...instrumentLayout, ...stackLayout]) {
    const face = "diameter" in part ? createDial(part.id, part.diameter * 500)
      : createUnit(part.id, part.u, part.height * 1000);
    face.group.userData.instrumentId = part.id;
    face.group.position.set(part.r, panelY(part.u), 0);
    face.group.scale.setScalar(0.001);
    group.add(face.group);
    displays.push(face.update);
  }
  return {
    group,
    update(p: PanelReading, stack?: StackPaint) {
      for (const draw of displays) draw(p, stack);
    },
    dispose() {
      // A pointer and its shadow share a shape. Release every resource once.
      const owned = new Set<BufferGeometry | Material | Texture>();
      group.traverse(part => {
        if (!(part instanceof Mesh)) return;
        owned.add(part.geometry);
        for (const material of [part.material].flat()) {
          if (material.map) owned.add(material.map);
          owned.add(material);
        }
      });
      group.clear();
      displays.length = 0;
      for (const item of owned) item.dispose();
    },
  };
}
