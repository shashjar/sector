import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    receiverGains: GainNode[];
  }
}

async function setup(page: Page) {
  await page.addInitScript(() => {
    // Observe real Web Audio parameters without replacing the audio graph.
    window.receiverGains = [];
    window.AudioContext = class extends AudioContext {
      createGain() {
        const gain = super.createGain();
        window.receiverGains.push(gain);
        return gain;
      }
    };
  });
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
}

async function tune(page: Page, ident = "KSQL") {
  await page.getByRole("combobox", { name: /Search airports/ }).fill(ident);
  await page.getByRole("option", { name: `Tune ${ident} Tower` }).click();
}

function liveGain(page: Page) {
  return page.evaluate(() => window.receiverGains.at(-1)?.gain.value);
}

test("muting the receiver keeps capture and replay active and survives a retune", async ({ page }) => {
  const deliver = Promise.withResolvers<void>();
  let connections = 0;
  await page.route("https://d.liveatc.net/**", async (route) => {
    if (++connections > 1) return route.fulfill({ status: 404 });
    await deliver.promise;
    return route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
  });
  await setup(page);
  await tune(page);
  const slider = page.getByRole("slider", { name: "Live radio volume" });
  await slider.fill("42");
  await expect.poll(() => liveGain(page)).toBeCloseTo(0.42);
  await page.getByRole("button", { name: "Mute live radio", exact: true }).click();
  await expect.poll(() => liveGain(page)).toBe(0);
  await expect.poll(() => connections).toBe(1);
  deliver.resolve();

  const clips = page.getByRole("list");
  const replay = clips.getByRole("button", { name: "Replay", exact: true });
  await replay.click();
  await expect(clips.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.receiverGains[0].gain.value)).toBeLessThan(0.3);
  await expect(replay).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.receiverGains[0].gain.value)).toBeCloseTo(1);
  expect(await liveGain(page)).toBe(0);
  await tune(page, "KSFO");
  await expect.poll(() => page.evaluate(() => window.receiverGains.length)).toBe(4);
  expect(await liveGain(page)).toBe(0);

  await page.reload();
  await tune(page);
  await expect.poll(() => liveGain(page)).toBe(0);
  await page.getByRole("button", { name: "Unmute live radio" }).click();
  await expect(slider).toHaveValue("42");
  await expect.poll(() => liveGain(page)).toBeCloseTo(0.42);
});

test("phone volume popover fits beside the other receiver controls", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await setup(page);
  await tune(page);
  const bar = page.getByRole("contentinfo");
  const speaker = bar.getByRole("button", { name: /Live radio volume/ });
  const controls = bar.getByRole("region", { name: "Live radio controls" });
  await expect(bar.getByRole("button", { name: "Try again" })).toBeVisible();
  for (const width of [320, 360, 420, 720, 900]) {
    await page.setViewportSize({ width, height: 640 });
    for (const button of await bar.getByRole("button").all()) {
      await expect(button).toBeInViewport({ ratio: 0.99 });
    }
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await speaker.click();
    await expect(controls).toBeInViewport({ ratio: 0.99 });
    const box = (await controls.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
    const slider = controls.getByRole("slider");
    await slider.press("Home");
    await expect(speaker).toHaveAccessibleName(/muted/);
    await expect.poll(() => liveGain(page)).toBe(0);
    await slider.press("End");
    await expect.poll(() => liveGain(page)).toBe(1);
    await page.keyboard.press("Escape");
    await expect(controls).toBeHidden();
  }
  await bar.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(speaker).toBeHidden();
});
