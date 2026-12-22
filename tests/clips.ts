import { expect, type Page } from "@playwright/test";

/** Deterministically exercise a busy receiver, without waiting for a full hour. */
export async function simulatedReceiver(page: Page) {
  await page.addInitScript(() => {
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
        super(...args);
        window.addEventListener("test-clip", (event) => {
          const durationSec = (event as CustomEvent<number>).detail;
          this.port.dispatchEvent(new MessageEvent("message", { data: {
            type: "transmission", durationSec, sampleRate: 8000, reason: "silence",
            samples: new Float32Array(Math.floor(8000 * durationSec)),
          } }));
        });
      }
    };
  });
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  return (...durations: number[]) => page.evaluate((times) => {
    for (const detail of times) window.dispatchEvent(new CustomEvent("test-clip", { detail }));
  }, durations);
}
