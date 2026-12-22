import { expect, test } from "@playwright/test";
import { simulatedReceiver } from "./clips";

test("playback speed, seeking and adjacent clips share one player and survive new captures", async ({ page }) => {
  await page.addInitScript(() => {
    const players: HTMLAudioElement[] = [];
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const player = Reflect.construct(target, args) as HTMLAudioElement;
        players.push(player);
        return player;
      },
    });
    Object.defineProperty(window, "activeReplaySpeeds", { get: () =>
      players.filter((player) => !player.paused).map((player) => player.playbackRate),
    });
  });
  const speeds = () => page.evaluate(() => Reflect.get(window, "activeReplaySpeeds"));
  const receive = await simulatedReceiver(page);
  await receive(7, 8, 9);
  const transport = page.getByRole("group", { name: "Clip playback" });
  const first = transport.getByRole("button", { name: "Previous clip" });
  const last = transport.getByRole("button", { name: "Next clip" });
  const slider = transport.getByRole("slider");
  const rate = transport.getByLabel("Replay speed");
  await expect(last).toBeDisabled();
  await rate.selectOption("0.5");
  await transport.getByRole("button", { name: "Play selected clip" }).click();
  await expect.poll(speeds).toEqual([0.5]);
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0);
  await first.click();
  await expect(slider).toHaveAttribute("max", "8");
  await expect.poll(speeds).toEqual([0.5]);
  await first.click();
  await expect(first).toBeDisabled();
  await expect(slider).toHaveAttribute("max", "7");
  await slider.fill("3.5");
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThanOrEqual(3.45);
  for (const speed of [0.75, 1.25, 1]) {
    await rate.selectOption(String(speed));
    await expect.poll(speeds).toEqual([speed]);
  }
  await receive(10);
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await expect(slider).toHaveAttribute("max", "7");
  await last.click();
  await expect(slider).toHaveAttribute("max", "8");
  await page.getByRole("listitem").nth(1).getByRole("button", { name: "Stop", exact: true }).click();
  await expect.poll(speeds).toEqual([]);
  await slider.fill("2");
  await expect.poll(speeds).toEqual([1]);
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThanOrEqual(1.95);
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSFO");
  await page.getByRole("option", { name: "Tune KSFO Tower" }).click();
  await expect(transport).toHaveCount(0);
  await expect.poll(speeds).toEqual([]);
});

test("the active replay is released on eviction", async ({ page }) => {
  const receive = await simulatedReceiver(page);
  await receive(15);
  const toolbar = page.getByRole("group", { name: "Clip playback" });
  const play = toolbar.getByRole("button", { name: "Play selected clip" });
  await play.click();
  await expect(toolbar.getByRole("button", { name: "End selected clip" })).toBeVisible();
  await receive(...Array(60).fill(1));
  await expect(play).toBeVisible();
  await expect(toolbar.getByRole("slider")).toHaveAttribute("max", "1");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole("contentinfo").getByRole("button", { name: /Transcript 60/ }).click();
  await expect(toolbar).toBeInViewport({ ratio: 0.99 });
  expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("rotating a phone keeps filtered clips and replay controls in reach", async ({ page }) => {
  await page.route("**/api/ground", (route) => route.fulfill({ json: { transmissions: [] } }));
  const receive = await simulatedReceiver(page, () => "Check a simulated radio call");
  await receive(1, 2, 3, 4, 5, 6);
  await page.getByRole("button", { name: "Search transcript" }).click();
  await page.getByRole("searchbox").fill("radio");
  await expect(page.getByRole("listitem")).toHaveCount(6);
  await page.setViewportSize({ width: 320, height: 660 });
  await page.getByRole("contentinfo").getByRole("button", { name: /Transcript 6/ }).click();
  await page.setViewportSize({ width: 667, height: 320 });
  const toolbar = page.getByRole("group", { name: "Clip playback" });
  await expect(toolbar).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByRole("listitem").last()).toBeInViewport();
  await expect(page.getByRole("button", { name: /Latest/ })).toHaveCount(0);
  await toolbar.getByRole("button", { name: "Play selected clip" }).click();
  await expect(page.getByRole("listitem").last().getByRole("button", { name: "Stop" })).toBeVisible();
});

test("a failed media decoder falls back to PCM and the playhead advances after a seek", async ({ page }) => {
  await page.addInitScript(() => {
    window.Audio = class extends Audio {
      play() { return Promise.reject(new DOMException("No decoder", "NotSupportedError")); }
    };
  });
  const emit = await simulatedReceiver(page);
  await emit(6);
  await page.getByRole("button", { name: "Play selected clip" }).click();
  const seek = page.getByRole("slider", { name: "Seek within clip" });
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0.3);
  await seek.fill("3");
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(3.2);
  await page.getByRole("button", { name: "End selected clip" }).click();
  await expect(page.getByRole("button", { name: "Play selected clip" })).toBeVisible();
});
