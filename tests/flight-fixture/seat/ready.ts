import { expect, type Page } from "@playwright/test";

// Only for seated fixtures with a paused Playwright clock. A clock batch
// can finish before the GPU has drawn the controls. Let one more animation
// frame poll the real fence, never repeat the student's gesture.
export async function waitForControls(page: Page, selector = 'canvas[aria-label="Look around the cockpit"]') {
  await expect.poll(async () => {
    const state = await page.evaluate(selector => {
      const canvas = document.querySelector(selector);
      if (!canvas) return "No mounted cockpit canvas";
      if (canvas.ariaBusy === "false") return "ready";
      if (canvas.ariaBusy === "true") return "waiting for a matching view";
      return canvas.closest("section")?.querySelector('[role="status"]')?.textContent || "No active 3D view";
    }, selector);
    if (state === "waiting for a matching view") await page.clock.runFor(16);
    return state;
  }, { intervals: [16, 32, 64], timeout: 15_000, message: "Wait for a presented cockpit before reaching" }).toBe("ready");
}
