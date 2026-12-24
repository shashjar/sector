import { Mesh } from "three";
import { attitude, worldPoint } from "@/lib/practice/flight/projection";
import { visualCues, type Scan, type Targets } from "@/lib/practice/flight/trafficView";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat, type SeatLayer, type SeatReading } from "../outside/renderer";
import { airframe, contactShadow } from "./airframe";
import { observeShape } from "./measure";
import { obstructions } from "./obstructions";

export type TrafficFrame = DeckFrame & { targets: Targets };
export type TrafficReading = SeatReading & { cues: readonly string[] | null };

export function trafficLayer(record: (frame: TrafficFrame, scan: Scan | null) => void): SeatLayer<TrafficFrame> {
  const geometry = airframe();
  const shadow = contactShadow();
  let planes: Mesh[] | undefined;
  let field: ReturnType<typeof obstructions> | undefined;
  return {
    update(frame, optics) {
      const { outside } = optics;
      if (!planes) {
        // Borrow the field's solid shader. This preserves haze, the sight
        // limit, weather ceiling and hardware depth without another pass.
        planes = frame.targets.shapes.map(() => new Mesh(geometry, outside.hangar.material).add(shadow.clone()));
        outside.scene.add(...planes);
      }
      if (frame.tick !== frame.targets.tick) {
        for (const plane of planes) plane.visible = false;
        record(frame, null);
        return;
      }
      frame.targets.shapes.forEach((shape, index) => {
        const plane = planes![index];
        plane.position.copy(worldPoint(shape.positionM));
        plane.quaternion.copy(attitude({ ...shape, pitchDeg: 0, bankDeg: 0 }));
        plane.visible = true;
        plane.children[0].visible = shape.positionM[2] === 0;
      });
      outside.scene.updateMatrixWorld();
      field ??= obstructions(outside.scene.children);
      const solids = field.solids.filter(part => part.visible);
      const test = (plane: Mesh) => observeShape(frame.pose, frame.weather, plane, { ...optics, solids });
      const pair = [test(planes[0]), test(planes[1])] as const;
      // A subpixel or obstructed fragment must not sneak into just one
      // representation of the exercise.
      planes.forEach((plane, i) => { plane.visible = pair[i].cue !== null; });
      record(frame, { targets: frame.targets, pair });
    },
    dispose() {
      for (const plane of planes ?? []) plane.removeFromParent();
      field?.dispose();
      geometry.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}

// Preserve the seat API, including physical surface picks. Never project a
// previous camera's observations into a frame still waiting for the renderer.
export function mountTraffic(canvas: HTMLCanvasElement, read: (frame: TrafficFrame, next: TrafficReading) => void) {
  let sample: Scan | null = null;
  let drawn: TrafficFrame | undefined, pending: TrafficFrame | undefined;
  let width = 0, height = 0;
  const layer = trafficLayer((frame, next) => {
    drawn = frame;
    sample = next;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
  });
  function evidence(frame: TrafficFrame) {
    return pending === frame && drawn === frame && width === canvas.clientWidth && height === canvas.clientHeight ? sample : null;
  }
  const seat = mountSeat<TrafficFrame>(canvas, next => {
    if (pending) read(pending, { ...next, cues: visualCues(evidence(pending)) });
  }, installCabin, layer);
  return {
    ...seat,
    show(frame: TrafficFrame) {
      pending = frame;
      seat.show(frame);
    },
    // The host uses the full result only for evidence or detached review.
    evidence,
    dispose() {
      pending = drawn = undefined;
      sample = null;
      seat.dispose();
    },
  };
}
