// A momentary glance returns to the same lens object while the GPU is
// still preparing the opposite view. Never raycast through that camera.
import { installCabin, type DeckFrame } from "@/app/practice/flight/interior/assembly";
import { mountSeat } from "@/app/practice/flight/outside/renderer";
import { scan } from "@/lib/practice/flight/projection";
import { sample } from "./bench";
import { deferred, waitFor } from "./deferred";

async function run() {
  const root = document.getElementById("fixture")!;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:360px;height:240px";
  root.append(canvas);
  const gpu = deferred(canvas);
  let frames = 0;
  const renderer = mountSeat<DeckFrame>(canvas, reading => { if (reading.visible) frames++; }, installCabin);
  const ready = { ...sample("Ready"), look: scan };
  const glance = { ...ready, look: { ...scan, yawDeg: -75 } };
  const travel = { ...ready, controls: { ...ready.controls, throttle: .4 } };
  const hold = (frame: DeckFrame) => gpu.hold(() => renderer.show(frame));
  const blocked = () => renderer.surface(142, 127) === "waiting";
  const settle = async () => {
    const before = frames;
    gpu.release();
    await waitFor(() => frames > before && !blocked());
    return frames - before;
  };
  const hide = (hidden: boolean) => {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  try {
    renderer.show(ready);
    await waitFor(() => frames > 0);
    const first = blocked();
    await hold(glance);
    renderer.show(ready);
    const during = blocked();
    const after = await settle();

    await hold(glance);
    renderer.show({ ...ready, look: { ...scan, eyeM: [...scan.eyeM] } });
    const restored = await settle();

    await hold(travel);
    renderer.show({ ...ready, controls: { ...ready.controls } });
    const moving = blocked();
    const returned = await settle();

    await hold(travel);
    renderer.show(ready);
    canvas.style.width = "312px";
    const resize = blocked();
    await settle();

    await hold(travel);
    const previous = frames;
    hide(true);
    await gpu.complete();
    const hidden = frames === previous && blocked() && !renderer.displaying(travel);
    renderer.show({ ...ready, controls: { ...ready.controls, throttle: .75 } });
    hide(false);
    const resuming = blocked();
    await settle();

    // A background tab may suspend animation frames until it is visible.
    await hold(travel);
    hide(true);
    renderer.show(ready);
    hide(false);
    const resumed = await settle();

    await hold(glance);
    const last = frames;
    renderer.dispose();
    gpu.release();
    await new Promise(requestAnimationFrame);
    return { first, during, after, restored, moving, returned, resize, hidden, resuming, resumed,
      released: frames === last && blocked() };
  } finally {
    Reflect.deleteProperty(document, "hidden");
    renderer.dispose();
  }
}

void run().then(result => { document.getElementById("fixture")!.textContent = JSON.stringify(result); });
