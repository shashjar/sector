import { AmbientLight, DirectionalLight, type Object3D, type Scene } from "three";
import { parts } from "@/lib/practice/flight/interior/inspection";
import type { SeatSnapshot } from "@/lib/practice/flight/interior/seat";
import type { SeatFrame } from "../outside/renderer";
import { sameControls, samePicture } from "./appearance";
import { createEnclosure } from "./enclosure";
import { createHardware } from "./hardware";
import { createInstruments } from "./instruments";

export type DeckFrame = SeatSnapshot & SeatFrame;

export function installCabin(scene: Scene) {
  const interior = createEnclosure();
  const controls = createHardware();
  const instruments = createInstruments();
  let previous: DeckFrame | undefined;
  interior.panel.add(instruments.group);
  const ambient = new AmbientLight(0xffffff, 1.2);
  const light = new DirectionalLight(0xffffff, 2.2);
  light.position.set(-0.8, 1, 0.45);
  scene.add(interior.group, controls.group, ambient, light);
  return {
    sameHardware(next: DeckFrame) {
      return !!previous && sameControls(previous.controls, next.controls);
    },
    samePicture(next: DeckFrame) {
      return !!previous && samePicture(previous, next);
    },
    update(seat: DeckFrame) {
      if (previous?.controls !== seat.controls) controls.update(seat.controls);
      if (previous?.indications !== seat.indications) instruments.update(seat.indications);
      previous = seat;
    },
    dispose() {
      instruments.group.removeFromParent();
      instruments.dispose();
      controls.dispose();
      interior.dispose();
      scene.remove(ambient, light);
      ambient.dispose();
      light.dispose();
      previous = undefined;
    },
  };
}

export function instrumentAt(hit: Object3D | null) {
  for (let node = hit; node; node = node.parent) {
    const id = node.userData.instrumentId;
    if (id) return parts.find(part => part.id === id);
  }
}
