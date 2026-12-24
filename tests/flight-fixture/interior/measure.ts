// Private browser measurement, including real canvas-printed materials.
// Test the visible geometry without adding a diagnostic API to the cockpit.
import { MathUtils, Mesh, Scene, type BufferGeometry, type Material, type Texture } from "three";
import { installCabin } from "@/app/practice/flight/interior/assembly";
import { scan } from "@/lib/practice/flight/projection";
import { sample } from "./bench";

const scene = new Scene();
const cabin = installCabin(scene);
const disposals = new Map<BufferGeometry | Material | Texture, number>();
function track(item: BufferGeometry | Material | Texture) {
  if (disposals.has(item)) return;
  disposals.set(item, 0);
  item.addEventListener("dispose", () => disposals.set(item, disposals.get(item)! + 1));
}

scene.traverse(part => {
  if (!(part instanceof Mesh)) return;
  track(part.geometry);
  for (const material of [part.material].flat()) {
    if (material.map) track(material.map);
    track(material);
  }
});

function observe(id: string, name = "Pointer") {
  const part = scene.getObjectsByProperty("isGroup", true).find(group => group.userData.instrumentId === id);
  const needle = part?.getObjectByName(name);
  if (!needle) throw new Error("Missing " + id + " / " + name);
  return needle.visible ? Math.round(MathUtils.radToDeg(needle.rotation.z) * 100) / 100 : null;
}

const ready = sample("Ready");
const bank = sample("Bank");
function readings() {
  return {
    knots: observe("airspeed"), hundreds: observe("altitude"), thousands: observe("altitude", "Thousands hand"),
    horizon: observe("attitude", "Horizon"), vertical: observe("vertical"),
    heading: observe("heading", "Compass card"), compass: observe("compass", "Compass card"),
  };
}
cabin.update({ ...sample("Cold"), look: scan });
const off = readings();
cabin.update({ ...bank, look: scan, indications: { ...bank.indications, verticalFpm: -1000, altitudeFtMsl: 3250 } });
const turning = readings();
cabin.update({ ...ready, look: scan, indications: { ...ready.indications, verticalFpm: 2001, airspeedKt: 19 } });
const outside = readings();
cabin.dispose();
document.getElementById("fixture")!.textContent = JSON.stringify({
  off, turning, outside, tracked: disposals.size, children: scene.children.length,
  releasedOnce: [...disposals.values()].every(n => n === 1),
});
