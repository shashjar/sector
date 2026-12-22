import { expect, type Page } from "@playwright/test";
import type { Aircraft } from "../lib/adsb";

/** Deterministically exercise a busy receiver, without waiting for a full hour. */
export async function simulatedReceiver(page: Page, transcribe?: () => string, aircraft: Aircraft[] = []) {
  await page.addInitScript(() => {
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
        super(...args);
        // Simulate a fresh capture in the current opt-in, just as the worklet does.
        let revision: number | null = null;
        this.port.postMessage = new Proxy(this.port.postMessage, {
          apply(send, port, args) {
            if (args[0]?.type === "transcription") revision = args[0].revision;
            return Reflect.apply(send, port, args);
          },
        });
        window.addEventListener("test-clip", (event) => {
          const durationSec = (event as CustomEvent<number>).detail;
          this.port.dispatchEvent(new MessageEvent("message", { data: {
            type: "transmission", revision, durationSec, sampleRate: 8000, reason: "silence",
            samples: new Float32Array(Math.floor(8000 * durationSec)),
          } }));
        });
      }
    };
  });
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/transcribe", (route) => route.fulfill({
    json: route.request().method() === "GET" ? { configured: !!transcribe } : { text: transcribe?.() ?? "" },
  }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft, fetchedAt: Date.now() } }));
  await page.goto("/");
  if (transcribe) await expect(page.getByRole("switch", { name: "Transcribe" })).toBeChecked();
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  return (...durations: number[]) => page.evaluate((times) => {
    for (const detail of times) window.dispatchEvent(new CustomEvent("test-clip", { detail }));
  }, durations);
}
