import type { Page } from "@playwright/test";

// The local flight lasts several minutes. Deliver ordinary animation frames
// in batches between pilot decisions. Only the delay case exceeds the
// room's 250 ms lag limit. No edits to world, controls, radio or position.
// Browser interactions, React commits and images still use real DOM nodes.
export async function manualFrames(page: Page, paint = true) {
  await page.evaluate(paint => {
    const refresh = window.requestAnimationFrame.bind(window);
    let now = performance.now(), next = 0;
    const queued = new Map<number, FrameRequestCallback>();
    Object.defineProperty(performance, "now", { configurable: true, value: () => now });
    window.requestAnimationFrame = callback => {
      queued.set(++next, callback);
      return next;
    };
    window.cancelAnimationFrame = id => { queued.delete(id); };
    Reflect.set(window, "stepFrames", (ms: number, stall = false) => {
      do {
        const dt = stall ? ms : Math.min(ms, 200);
        now += dt;
        const ids = [...queued.keys()];
        for (const id of ids) {
          const next = queued.get(id);
          queued.delete(id);
          next?.(now);
        }
        ms -= dt;
      } while (ms > 0);
    });
    // Keep native display opportunities while pilot time is frozen.
    // A real WebGL fence cannot settle inside a synchronous frame batch.
    // A test of cancelling an unfinished replay owns every frame instead.
    if (paint) {
      const draw = () => {
        Reflect.get(window, "stepFrames")(0);
        refresh(draw);
      };
      refresh(draw);
    }
  }, paint);
  return async (ms = 50) => {
    await page.evaluate(n => Reflect.get(window, "stepFrames")(n), ms);
    // Let pending React commits reach the canvas before another gesture.
    await page.evaluate(() => new Promise<void>(resolve => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = () => { port1.close(); port2.close(); resolve(); };
      port2.postMessage("");
    }));
    await page.evaluate(() => Reflect.get(window, "stepFrames")(0));
  };
}
