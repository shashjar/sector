// Count completed draws, without requiring a particular frame rate or GPU.
import { installCabin, type DeckFrame } from "@/app/practice/flight/interior/assembly";
import { mountSeat } from "@/app/practice/flight/outside/renderer";
import { scan } from "@/lib/practice/flight/projection";
import { sample } from "./bench";

async function run() {
  const root = document.getElementById("fixture")!;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:320px;height:220px";
  root.append(canvas);
  let draws = 0;
  const renderer = mountSeat<DeckFrame>(canvas, result => { if (result.visible) draws++; }, installCabin);
  const ready = { ...sample("Ready"), look: scan };
  const frame = () => new Promise(requestAnimationFrame);
  try {
    renderer.show(ready);
    await frame();
    await frame();
    await frame();
    const initial = draws;
    for (let tick = 1; tick <= 20; tick++) {
      renderer.show({ ...ready, tick, controls: { ...ready.controls },
        indications: { ...ready.indications, fuelL: ready.indications.fuelL! - tick * 0.1 / 1200 } });
      await frame();
    }
    const idle = draws;
    renderer.show({ ...ready, controls: { ...ready.controls, throttle: 0.4 } });
    await frame();
    const moved = draws;
    canvas.style.width = "306px";
    for (let i = 0; i < 5 && draws === moved; i++) await frame();
    return { initial, idle, moved, resized: draws };
  } finally {
    renderer.dispose();
  }
}

void run().then(result => { document.getElementById("fixture")!.textContent = JSON.stringify(result); });
