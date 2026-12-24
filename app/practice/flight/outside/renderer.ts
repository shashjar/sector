import type { Region } from "./Region";
import { Mesh, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from "three";
import { setCabinCamera, setCamera, viewport, type Look, type Pose, type Viewport } from "@/lib/practice/flight/projection";
import { sightLimit, type Weather } from "@/lib/practice/flight/weather";
import { presentation } from "./presentation";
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
  /** Keep still instrument details sharp even on a slow renderer. */
  pausedInspection?: boolean;
}>;
type SeatLens = Pick<SeatFrame, "look" | "focalPx" | "magnification">;
export type SeatReading = SeatLens & { text: string; visible: boolean; review: boolean; issue?: string };

// Report only the failed stage. Driver messages may contain graphics
// configuration, shader source or other details unrelated to the lesson.
const faults = {
  browser: "WebGL 2 could not start.",
  setup: "The scene could not be prepared.",
  shader: "A graphics shader failed.",
  allocation: "The graphics buffer could not be created.",
  draw: "The scene could not be drawn.",
  timeout: "The graphics driver took too long.",
  behind: "The view fell behind. Use the text panel or retry while paused.",
  sync: "The graphics driver did not confirm the image.",
  display: "The image could not be displayed.",
  context: "The browser lost its graphics context.",
};
type Fault = keyof typeof faults;
export function sameLens(a: SeatLens, b: SeatLens) {
  return a.look === b.look && a.focalPx === b.focalPx && a.magnification === b.magnification;
}
// A named view may recreate an identical look. Value equality can discard
// a superseded draw, but never authorize a pick or a traffic observation.
function sameView(a: SeatLens, b: SeatLens) {
  return sameLens(a, b) || (a.focalPx === b.focalPx && a.magnification === b.magnification
    && a.look.yawDeg === b.look.yawDeg && a.look.downDeg === b.look.downDeg
    && a.look.eyeM.every((value, i) => value === b.look.eyeM[i]));
}
export type SeatOptics = Readonly<{
  camera: PerspectiveCamera; cabin: PerspectiveCamera; area: Viewport;
  interior: Scene; outside: Pick<ReturnType<typeof createOutside>, "scene" | "hangar">;
}>;
// A moving exterior shares the lens, daylight and both occlusion passes.
// The seat owns this layer. Its update may supply nonvisual observations
// even when the driver is missing, using the very same scene geometry.
export type SeatLayer<T> = { update(frame: T, optics: SeatOptics): void; dispose(): void };
type Interior<T> = {
  update: (frame: T) => void;
  dispose: () => void;
  sameHardware?: (a: T, b: T) => boolean;
  sameValidity?: (a: T, b: T) => boolean;
  samePicture?: (next: T) => boolean;
};

// One canvas and one shell. Draw the field first. Keep the same eye and
// lens when resetting depth for nearby hardware, even during inspection.
export function mountSeat<T extends SeatFrame = SeatFrame>(
  canvas: HTMLCanvasElement,
  update: (reading: SeatReading, frame: T) => void,
  install?: (scene: Scene) => Interior<T>,
  layer?: SeatLayer<T>,
  region?: Region,
) {
  const camera = new PerspectiveCamera(), cabin = new PerspectiveCamera();
  const shell = createShell({ backing: !install });
  const interior = new Scene().add(shell);
  let renderer: WebGLRenderer | undefined, outside: ReturnType<typeof createOutside> | undefined;
  let instruments: Interior<T> | undefined;
  let display: ReturnType<typeof presentation> | undefined;
  let disabled = true, disposed = false, prepared = false;
  let issue: string | undefined;
  let interrupt: (() => void) | undefined;
  let reported = false;
  function reportFailure() {
    if (!issue || !interrupt || reported || disposed) return;
    const pause = interrupt;
    interrupt = undefined;
    reported = true;
    pause();
  }
  function disable(reason: Fault) {
    disabled = true;
    issue ??= faults[renderer?.getContext().isContextLost() ? "context" : reason];
  }
  try {
    const context = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (context) {
      renderer = new WebGLRenderer({ canvas, context });
      renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
      renderer.setClearColor(0x070a0e);
      renderer.autoClear = false;
      display = presentation(renderer, context);
      renderer.debug.onShaderError = () => {
        disable("shader");
        throw new Error("Field shader unavailable");
      };
    } else disable("browser");
    if (context || layer) {
      outside = createOutside(region);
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
    disable("setup");
  }

  let pending: number | undefined;
  let snapshot: T | undefined;
  let drawn: Viewport | undefined;
  let lens: T | undefined, preparedFrame: T | undefined;
  let inFlight = false, dirty = false, generation = 0;
  function aligned(frame: T) {
    return frame === preparedFrame || (preparedFrame && sameLens(frame, preparedFrame)
      && instruments?.sameHardware?.(frame, preparedFrame));
  }
  // Camera and hardware readiness is independent of needle movement,
  // command eligibility and whether this tick has a traffic observation.
  function controlsAligned() {
    return lens && snapshot && aligned(lens) && aligned(snapshot);
  }
  function syncBusy() {
    if (!install) return;
    const busy = disabled || !snapshot || snapshot.textOnly ? null : controlsAligned() ? "false" : "true";
    if (canvas.ariaBusy !== busy) canvas.ariaBusy = busy;
  }
  function render() {
    pending = undefined;
    dirty = false;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!snapshot || !w || !h || document.hidden) return;
    const current = preparedFrame = snapshot;
    const { pose, look, weather, review, focalPx, magnification } = current;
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
        disable("setup");
      }
    }
    const submitted = display;
    const draw = visible && !current.textOnly && !disabled;
    if (draw && renderer && submitted && outside) {
      let stage: Fault = "allocation";
      try {
        const finish = submitted.begin(w, h, area, current.pausedInspection);
        outside.decorate(finish === "full");
        stage = "draw";
        renderer.clear();
        if (daylight) {
          if (!layer) outside.update(weather);
          renderer.render(outside.scene, camera);
          renderer.clearDepth();
        }
        if (!layer) instruments?.update(snapshot);
        renderer.render(interior, cabin);
      } catch {
        disable(stage);
      }
    }
    const text = daylight ? describe(weather, area, camera, cabin, interior, !!review, undefined, region)
      : reason === "unsupported" ? "This view requires daylight." : "No outside view in these conditions.";
    const reading = { look, focalPx, magnification, text: (disabled ? "3D view unavailable. " : "") + text,
      visible: visible && !disabled, review: !!review, issue };
    if (!draw || !submitted || disabled) {
      drawn = lens = undefined;
      syncBusy();
      reportFailure();
      if (!disposed) update(reading, current);
      return;
    }
    const version = generation;
    inFlight = true;
    try {
      submitted.submit(() => {
        if (disposed || disabled) return;
        inFlight = false;
        // Discard a glance or control excursion already reversed on the
        // displayed picture. A sustained pan or yoke movement still draws.
        const hardware = instruments?.sameHardware;
        const returned = snapshot && lens && sameView(lens, snapshot)
          && (!sameView(current, snapshot) || (hardware && !hardware(current, snapshot) && hardware(lens, snapshot)));
        // Even the first draw can lose power or guidance before its fence
        // signals. Discard it and queue the latest sample as usual.
        const expired = snapshot && instruments?.sameValidity?.(current, snapshot) === false;
        const sameSurface = !document.hidden && generation === version && canvas.isConnected
          && canvas.clientWidth === w && canvas.clientHeight === h;
        if (sameSurface && !returned && !expired) {
          try {
            // A still inspection queued behind this draw is a request for
            // full quality, not further movement on a stale picture.
            if (submitted.present(w, h, dirty && !snapshot?.pausedInspection)) {
              lost("behind");
              return;
            }
          } catch {
            lost("display");
            return;
          }
          drawn = area;
          lens = current;
          syncBusy();
          update(reading, current);
        } else {
          dirty = true;
          // An expired radio or a cancelled glance can starve the picture
          // just as a late presentation can. Ignore hidden time and resizes.
          if (sameSurface && submitted.discard(!!snapshot?.pausedInspection)) return lost("behind");
        }
        if (dirty) schedule();
      }, lost);
    } catch {
      lost("sync");
    }
  }

  function schedule() {
    dirty = true;
    if (!disposed && !inFlight && pending === undefined && !document.hidden) pending = requestAnimationFrame(render);
  }
  function invalidate() {
    generation++;
    drawn = lens = undefined;
    syncBusy();
    schedule();
  }
  function lost(reason: Fault) {
    if (disposed || disabled) return;
    disable(reason);
    inFlight = false;
    display?.cancel();
    invalidate();
    // A visible Radio or Card tab may hide just the canvas. Stop the
    // clock now, before a host frame, even if no redraw is possible.
    reportFailure();
  }
  const observer = new ResizeObserver(invalidate);
  observer.observe(canvas);
  // A background tab can finish an old fence, or suspend polling entirely.
  // Keep the one outstanding draw bounded. Resume with a fresh picture.
  document.addEventListener("visibilitychange", invalidate);
  const contextLost = () => lost("context");
  canvas.addEventListener("webglcontextlost", contextLost);
  function surface(clientX: number, clientY: number) {
    if (!drawn || !lens || !snapshot || disabled || snapshot.textOnly || !instruments || document.hidden || !canvas.isConnected
      || renderer?.getContext().isContextLost()) return "waiting" as const;
    // The displayed frame, prepared hardware and newest input must all
    // agree. Needles can be in motion without relocating a switch.
    if (!controlsAligned()) return "waiting" as const;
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
    onFailure(pause: () => void) {
      if (disposed || reported) return;
      interrupt = pause;
      // Installation itself may have failed before the host attached.
      reportFailure();
    },
    show(frame: T) {
      if (disposed) return;
      const modeChanged = snapshot?.textOnly !== frame.textOnly;
      // The radio and lens may be identical on pause. Request full
      // quality once even if the cabin has no physical change to draw.
      const inspect = frame.pausedInspection && !snapshot?.pausedInspection && !frame.textOnly;
      snapshot = frame;
      // Keep the latest snapshot even when idle. A resize still draws it,
      // and a pending update that changes back must not show an older pose.
      if (modeChanged) invalidate();
      else {
        syncBusy();
        if (layer || inspect || !instruments?.samePicture?.(frame)) schedule();
      }
    },
    surface,
    displaying(frame: T) {
      return !disposed && !disabled && !document.hidden && canvas.isConnected
        && !frame.textOnly && frame === lens && !renderer?.getContext().isContextLost();
    },
    pick(clientX: number, clientY: number) {
      const found = surface(clientX, clientY);
      return found && found !== "waiting" ? found.hit.object : null;
    },
    dispose() {
      if (disposed) return;
      disabled = disposed = true;
      interrupt = undefined;
      snapshot = undefined;
      lens = preparedFrame = undefined;
      syncBusy();
      if (pending !== undefined) cancelAnimationFrame(pending);
      document.removeEventListener("visibilitychange", invalidate);
      canvas.removeEventListener("webglcontextlost", contextLost);
      observer.disconnect();
      shell.geometry.dispose();
      shell.material.dispose();
      layer?.dispose();
      instruments?.dispose();
      outside?.dispose();
      display?.dispose();
      renderer?.dispose();
      // React can run a fresh effect against the same mounted canvas.
      if (renderer && !canvas.isConnected && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
    },
  };
}
