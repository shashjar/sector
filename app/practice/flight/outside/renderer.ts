import { Mesh, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from "three";
import { setCabinCamera, setCamera, viewport, type Look, type Pose, type Viewport } from "@/lib/practice/flight/projection";
import { sightLimit, type Weather } from "@/lib/practice/flight/weather";
import { describe, firstSurface } from "./describe";
import { createShell } from "./shell";
import { createOutside } from "./world";

export type SeatFrame = Readonly<{
  pose: Pose;
  weather: Weather;
  review?: boolean;
  look: Look;
  magnification?: number;
  focalPx?: number;
  /** Measure the view and occlusions without drawing a hidden canvas. */
  textOnly?: boolean;
}>;
export type SeatReading = { text: string; visible: boolean; review: boolean };
export type SeatOptics = Readonly<{
  camera: PerspectiveCamera; cabin: PerspectiveCamera; area: Viewport;
  interior: Scene; outside: ReturnType<typeof createOutside>;
}>;
// A moving exterior shares the lens, daylight and both occlusion passes.
// The seat owns this layer. Its update may supply nonvisual observations
// even when the driver is missing, using the very same scene geometry.
export type SeatLayer<T> = { update(frame: T, optics: SeatOptics): void; dispose(): void };
type Interior<T> = {
  update: (frame: T) => void;
  dispose: () => void;
  sameHardware?: (next: T) => boolean;
  samePicture?: (next: T) => boolean;
};

// One canvas and one shell. Draw the field first. Keep the same eye and
// lens when resetting depth for nearby hardware, even during inspection.
export function mountSeat<T extends SeatFrame = SeatFrame>(
  canvas: HTMLCanvasElement,
  update: (reading: SeatReading) => void,
  install?: (scene: Scene) => Interior<T>,
  layer?: SeatLayer<T>,
) {
  const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera();
  const shell = createShell({ backing: !install });
  const interior = new Scene().add(shell);
  let renderer: WebGLRenderer | undefined, outside: ReturnType<typeof createOutside> | undefined;
  let instruments: Interior<T> | undefined;
  let disabled = true, disposed = false, prepared = false;
  try {
    const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (context) {
      renderer = new WebGLRenderer({ canvas, context });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      renderer.setClearColor(0x070a0e);
      renderer.autoClear = false;
      renderer.debug.onShaderError = () => { throw new Error("Field shader unavailable"); };
    }
    if (context || layer) {
      outside = createOutside();
      instruments = install?.(interior);
      // Geometry stays rigid in local space. Tilted panels and the seats
      // have broad bounding spheres. Give the raycaster tight local boxes
      // so a sightline through a window can skip their thousands of faces.
      interior.traverse(part => {
        if (part instanceof Mesh && !part.geometry.boundingBox) part.geometry.computeBoundingBox();
      });
      prepared = true;
      disabled = !renderer;
    }
  } catch {
    // A missing drawing surface or failed driver still permits text steps.
    disabled = true;
  }

  let pending: number | undefined;
  let snapshot: T | undefined;
  let drawn: Viewport | undefined;
  let lens: SeatFrame | undefined;
  function render() {
    pending = undefined;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!snapshot || !w || !h) return;
    const { pose, look, weather, review } = snapshot;
    const area = viewport(w, h);
    area.focal = snapshot.focalPx ?? area.focal * (snapshot.magnification ?? 1);
    setCamera(camera, pose, look, area);
    setCabinCamera(cabin, look, area);
    const reason = sightLimit(weather, 0, camera.position.y, camera.position.y);
    const daylight = reason === "possible" && weather.view.kind === "daylight" && weather.view.rangeM > 0;
    const visible = daylight || !!instruments;
    if (layer && prepared && outside) {
      try {
        outside.update(weather);
        instruments?.update(snapshot);
        interior.updateMatrixWorld();
        layer.update(snapshot, { camera, cabin, area, interior, outside });
      } catch {
        disabled = true;
      }
    }
    if (snapshot.textOnly) drawn = lens = undefined;
    if (visible && !snapshot.textOnly && !disabled && renderer && outside) {
      try {
        const ratio = renderer.getPixelRatio();
        if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
          renderer.setSize(w, h, false);
        }
        renderer.setViewport(area.left, area.top, area.width, area.height);
        renderer.clear();
        if (daylight) {
          if (!layer) outside.update(weather);
          renderer.render(outside.scene, camera);
          renderer.clearDepth();
        }
        if (!layer) instruments?.update(snapshot);
        renderer.render(interior, cabin);
        drawn = area;
        lens = snapshot;
      } catch {
        disabled = true;
      }
    }
    const text = daylight ? describe(weather, area, camera, cabin, interior, !!review)
      : reason === "unsupported" ? "This view requires daylight." : "No outside view in these conditions.";
    update({ text: (disabled ? "3D view unavailable. " : "") + text, visible: visible && !disabled, review: !!review });
  }

  function schedule() {
    if (!disposed && pending === undefined) pending = requestAnimationFrame(render);
  }
  function lost() {
    disabled = true;
    schedule();
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", lost);
  function surface(clientX: number, clientY: number) {
    if (!drawn || disabled || snapshot?.textOnly || !instruments) return "waiting" as const;
    // A pending needle refresh alone cannot move a switch under the pilot's
    // hand. A changed lens, moving hardware or a resize invalidates the pick.
    if (pending !== undefined && (!snapshot || lens?.look !== snapshot.look
      || lens.focalPx !== snapshot.focalPx || lens.magnification !== snapshot.magnification
      || !instruments.sameHardware?.(snapshot))) return "waiting" as const;
    const rect = canvas.getBoundingClientRect();
    if (canvas.clientWidth !== drawn.width + 2 * drawn.left || canvas.clientHeight !== drawn.height + 2 * drawn.top) {
      return "waiting" as const;
    }
    const x = (clientX - rect.left - drawn.left) / drawn.width;
    const y = (clientY - rect.top - drawn.top) / drawn.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    const hit = firstSurface(cabin, interior, new Vector2(2 * x - 1, 1 - 2 * y));
    return hit && { hit, camera: cabin, area: drawn, origin: { x: rect.left, y: rect.top } };
  }
  return {
    show(frame: T) {
      if (disposed) return;
      const modeChanged = snapshot?.textOnly !== frame.textOnly;
      snapshot = frame;
      // Keep the latest snapshot even when idle. A resize still draws it,
      // and a pending update that changes back must not show an older pose.
      if (layer || modeChanged || !instruments?.samePicture?.(frame)) schedule();
    },
    surface,
    displaying(frame: T) {
      return !disposed && !disabled && !frame.textOnly && frame === lens && !renderer?.getContext().isContextLost();
    },
    pick(clientX: number, clientY: number) {
      const found = surface(clientX, clientY);
      return found && found !== "waiting" ? found.hit.object : null;
    },
    dispose() {
      if (disposed) return;
      disabled = disposed = true;
      snapshot = undefined;
      lens = undefined;
      if (pending !== undefined) cancelAnimationFrame(pending);
      canvas.removeEventListener("webglcontextlost", lost);
      observer.disconnect();
      shell.geometry.dispose();
      shell.material.dispose();
      layer?.dispose();
      instruments?.dispose();
      outside?.dispose();
      renderer?.dispose();
      // React can run a fresh effect against the same mounted canvas.
      if (renderer && !canvas.isConnected && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}
