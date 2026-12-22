import { expect, test } from "@playwright/test";

test("steady bursts pause only uploads until a varying signal returns", async ({ page }) => {
  // Send audio through the actual worklet, including preroll, hang and the
  // active opt-in revision. No outside receiver or transcription service.
  await page.addInitScript(() => {
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(...args: ConstructorParameters<typeof AudioWorkletNode>) {
        super(...args);
        window.addEventListener("test-signal", (event) => {
          const { bursts, varying } = (event as CustomEvent<{ bursts: number, varying: boolean }>).detail;
          const rate = this.context.sampleRate;
          const buffer = this.context.createBuffer(1, Math.ceil((0.4 + bursts * 1.1) * rate), rate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < data.length; i++) {
            const t = i / rate;
            if (t < 0.4 || (t - 0.4) % 1.1 > 0.6) continue;
            const gain = varying ? 1 + 0.9 * Math.sin(2 * Math.PI * 4 * t) : 1;
            data[i] = 0.05 * gain * Math.sin(2 * Math.PI * 500 * t);
          }
          const source = this.context.createBufferSource();
          source.buffer = buffer;
          source.connect(this);
          source.start();
        });
      }
    };
  });
  const play = (bursts: number, varying = false) => page.evaluate((detail) => {
    window.dispatchEvent(new CustomEvent("test-signal", { detail }));
  }, { bursts, varying });

  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  let uploads = 0;
  await page.route("**/api/transcribe", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { configured: true } });
    uploads++;
    return route.fulfill({ json: { text: "" } });
  });

  await page.goto("/");
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const toggle = panel.getByRole("switch", { name: "Transcribe" });
  await expect(toggle).toBeChecked();
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  await play(4);
  const banner = panel.getByText(/Steady noise detected/);
  await expect(banner).toBeVisible({ timeout: 12000 });
  const replay = panel.getByRole("button", { name: "Replay", exact: true });
  await expect(replay).toHaveCount(4);
  expect(uploads).toBe(3);
  await replay.last().click();
  await expect(panel.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect(replay).toHaveCount(4);

  await toggle.click();
  await expect(banner).toBeHidden();
  await toggle.click();
  await expect(banner).toBeVisible();
  await play(1);
  await expect(replay).toHaveCount(5);
  await expect(panel.getByText(/Noise pause · replay only/)).toHaveCount(2);
  expect(uploads).toBe(3);

  await play(1, true);
  await expect(replay).toHaveCount(6);
  await expect(banner).toBeHidden();
  await expect(panel.getByText("No speech recognised")).toHaveCount(4);
  expect(uploads).toBe(4);
});
