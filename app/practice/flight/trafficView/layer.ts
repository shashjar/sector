import type { Region } from "../outside/Region";
import { Mesh, type Vector2 } from "three";
import { attitude, worldPoint } from "@/lib/practice/flight/projection";
import { visualCues, type Scan, type Targets } from "@/lib/practice/flight/trafficView";
import { installCabin, type DeckFrame } from "../interior/assembly";
import { mountSeat, type SeatLayer, type SeatReading } from "../outside/renderer";
import { airframe, contactShadow } from "./airframe";
import { observeShape } from "./measure";
import { obstructions } from "./obstructions";
import { inView } from "./sight";

export type TrafficFrame = DeckFrame & { targets: Targets };
export type TrafficReading = SeatReading & { cues: readonly string[] | null };

export function trafficLayer(record: (frame: TrafficFrame, scan: Scan | null, pixels: readonly Vector2[]) => void): SeatLayer<TrafficFrame> {
  const geometry = airframe();
  const shadow = contactShadow();
  const planes: Mesh[] = [];
  let field: ReturnType<typeof obstructions> | undefined;
  return {
    update(frame, optics) {
      const { outside } = optics;
      // Index the fixed obstacles once. Keep all current aircraft in the
      // ray test, including a third track joining a running flight.
      field ??= obstructions(outside.scene.children);
      const count = frame.targets.shapes.length;
      while (planes.length < count) {
        const plane = new Mesh(geometry, outside.hangar.material).add(shadow.clone());
        planes.push(plane);
        outside.scene.add(plane);
      }
      while (planes.length > count) planes.pop()!.removeFromParent();
      if (frame.tick !== frame.targets.tick) {
        for (const plane of planes) plane.visible = false;
        record(frame, null, []);
        return;
      }
      frame.targets.shapes.forEach((shape, index) => {
        const plane = planes[index];
        plane.position.copy(worldPoint(shape.positionM));
        plane.quaternion.copy(attitude({ ...shape, pitchDeg: 0, bankDeg: 0 }));
        plane.visible = true;
        plane.children[0].visible = shape.positionM[2] === 0;
      });
      outside.scene.updateMatrixWorld();
      const solids = [...field.solids.filter(part => part.visible), ...planes];
      const pixels: Vector2[] = [];
      const test = (plane: Mesh) => observeShape(frame.pose, frame.weather, plane, { ...optics, solids },
        visible => pixels.push(...visible));
      const pair: Scan["pair"] = [test(planes[0]), test(planes[1]), ...planes.slice(2).map(test)];
      // A subpixel or obstructed fragment must not sneak into just one
      // representation of the exercise.
      planes.forEach((plane, i) => { plane.visible = pair[i].cue !== null; });
      record(frame, { targets: frame.targets, pair }, pixels);
    },
    dispose() {
      for (const plane of planes) plane.removeFromParent();
      field?.dispose();
      geometry.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}

// Preserve the seat API, including physical surface picks. Never project a
// previous camera's observations into a frame still waiting for the renderer.
export function mountTraffic(canvas: HTMLCanvasElement, read: (frame: TrafficFrame, next: TrafficReading) => void, region?: Region) {
  let sample: Scan | null = null;
  let measured: TrafficFrame | undefined, drawn: TrafficFrame | undefined, pending: TrafficFrame | undefined;
  let width = 0, height = 0;
  let points: readonly Vector2[] = [];
  const layer = trafficLayer((frame, next, pixels) => {
    points = pixels;
    measured = frame;
    drawn = undefined;
    sample = next;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
  });
  function evidence(frame: TrafficFrame) {
    return pending === frame && drawn === frame && width === canvas.clientWidth && height === canvas.clientHeight ? sample : null;
  }
  const seat = mountSeat<TrafficFrame>(canvas, (next, frame) => {
    // Measuring a new view can precede presentation. Pair the observation
    // with the picture actually shown, never a newer request in the queue.
    drawn = frame === measured ? frame : undefined;
    read(frame, { ...next, cues: drawn ? visualCues(sample) : null });
  }, installCabin, layer, region);
  return {
    ...seat,
    show(frame: TrafficFrame) {
      pending = frame;
      seat.show(frame);
    },
    // The host uses the full result only for evidence or detached review.
    evidence,
    sight(targets: Targets, look: TrafficFrame["look"], focalPx?: number, magnification?: number) {
      if (!pending || pending.targets !== targets || pending.look !== look || pending.focalPx !== focalPx
        || pending.magnification !== magnification || !seat.displaying(pending)) return null;
      const reading = evidence(pending);
      return reading?.pair.some(item => item.limit === "shape") && inView(canvas, points) ? reading : null;
    },
    dispose() {
      pending = drawn = measured = undefined;
      sample = null;
      seat.dispose();
    },
  };
}
