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
  // The new duration is visible before the replacement player starts.
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(0);
  await slider.fill("3.5");
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThanOrEqual(3.45);
  const fromMark = transport.getByRole("button", { name: /Play from/ });
  await transport.getByRole("button", { name: "Mark current position" }).click();
  const label = await fromMark.innerText();
  for (const speed of [0.75, 1.25, 1]) {
    await rate.selectOption(String(speed));
    await expect.poll(speeds).toEqual([speed]);
  }
  await receive(10);
  await expect(page.getByRole("listitem")).toHaveCount(4);
  await expect(slider).toHaveAttribute("max", "7");
  await expect(fromMark).toHaveText(label);
  await last.click();
  await expect(fromMark).toHaveCount(0);
  await expect(slider).toHaveAttribute("max", "8");
  await page.getByRole("listitem").nth(1).getByRole("button", { name: "Stop", exact: true }).click();
  await expect.poll(speeds).toEqual([]);
  await slider.fill("2");
  await expect.poll(speeds).toEqual([1]);
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThanOrEqual(1.95);
  await transport.getByRole("button", { name: "Mark current position" }).click();
  await expect(fromMark).toBeVisible();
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
  await toolbar.getByRole("button", { name: "Mark current position" }).click();
  const marked = toolbar.getByRole("button", { name: /Play from/ });
  await expect(marked).toBeVisible();
  await receive(...Array(60).fill(1));
  await expect(play).toBeVisible();
  await expect(toolbar.getByRole("slider")).toHaveAttribute("max", "1");
  await expect(marked).toHaveCount(0);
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
  await toolbar.getByRole("button", { name: "Mark current position" }).click();
  for (const width of [667, 530]) {
    await page.setViewportSize({ width, height: 320 });
    await expect(toolbar.getByRole("button", { name: /Play from/ })).toBeInViewport({ ratio: 1 });
    await expect(toolbar).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole("listitem").last()).toBeInViewport();
  }
});

test("a failed media decoder falls back to PCM and the playhead advances after a seek", async ({ page }) => {
  await page.addInitScript(() => {
    window.Audio = class extends Audio {
      play() { return Promise.reject(new DOMException("No decoder", "NotSupportedError")); }
    };
  });
  const emit = await simulatedReceiver(page);
  await emit(12);
  await page.getByRole("button", { name: "Play selected clip" }).click();
  const seek = page.getByRole("slider", { name: "Seek within clip" });
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(0.3);
  await seek.fill("3");
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(3.2);
  await page.getByRole("button", { name: "Mark current position" }).click();
  await page.getByRole("button", { name: "End selected clip" }).click();
  await expect(seek).toHaveValue("0");
  await page.getByRole("button", { name: /Play from/ }).click();
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(3.2);
  await page.getByRole("button", { name: "End selected clip" }).click();
  await expect(page.getByRole("button", { name: "Play selected clip" })).toBeVisible();
});

test("a listener can move, replay and clear one local start mark on a phone", async ({ page }) => {
  await page.addInitScript(() => {
    const starts: { offset: number; speed: number }[] = [];
    const seeks: number[] = [];
    let recordings = 0;
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = data => {
      if (data instanceof Blob && data.type === "audio/wav") recordings++;
      return create(data);
    };
    window.Audio = class extends Audio {
      get currentTime() { return super.currentTime; }
      set currentTime(value: number) {
        seeks.push(value);
        super.currentTime = value;
      }
      play() {
        starts.push({ offset: this.currentTime, speed: this.playbackRate });
        return super.play();
      }
    };
    Object.defineProperty(window, "replayProbe", { get: () => ({ starts, recordings, seeks }) });
  });
  const probe = () => page.evaluate(() => Reflect.get(window, "replayProbe"));
  const receive = await simulatedReceiver(page);
  let uploads = 0;
  page.on("request", request => { if (request.method() === "POST") uploads++; });
  await receive(10.5);
  await page.setViewportSize({ width: 320, height: 600 });
  const show = page.getByRole("contentinfo").getByRole("button", { name: /Transcript 1/ });
  await show.click();
  await page.getByRole("button", { name: "Listen first" }).click();
  const toolbar = page.getByRole("group", { name: "Clip playback" });
  const mark = toolbar.getByRole("button", { name: "Mark current position" });
  const fromMark = toolbar.getByRole("button", { name: /Play from/ });
  const slider = toolbar.getByRole("slider");
  const play = toolbar.getByRole("button", { name: "Play selected clip" });
  const stop = toolbar.getByRole("button", { name: "End selected clip" });
  await expect(mark).toBeDisabled();
  await toolbar.getByLabel("Replay speed").selectOption("0.5");
  await slider.fill("2");
  // Starting at an offset sets currentTime even before playback advances.
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(2);
  await slider.press("Tab");
  await expect(mark).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fromMark).toBeVisible();
  const first = await fromMark.innerText();
  // A range fill sends both input and change. Only the requested seek should
  // reach the player, even when the last progress tick had a different value.
  await slider.fill("9");
  expect((await probe()).seeks).toEqual([2, 9]);
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(9);
  await toolbar.getByRole("button", { name: "Move mark to current position" }).click();
  await expect(fromMark).not.toHaveText(first);
  const label = await fromMark.innerText();
  const offset = Number(label.match(/[\d.]+/)![0]);
  expect(offset).toBeGreaterThanOrEqual(9);
  expect(await toolbar.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(toolbar).toBeInViewport({ ratio: 1 });

  // Let the real player finish, then replay the suffix exactly once at the new speed.
  await expect(play).toBeVisible();
  await expect(fromMark).toHaveText(label);
  await toolbar.getByLabel("Replay speed").selectOption("1.25");
  await fromMark.press("Space");
  await expect(stop).toBeVisible();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(8.9);
  await expect(play).toBeVisible();
  await play.click();
  await stop.click();
  const { starts, recordings } = await probe();
  expect(starts).toHaveLength(3);
  expect(starts[1].offset.toFixed(1)).toBe(offset.toFixed(1));
  expect(starts[1].speed).toBe(1.25);
  expect(starts[2].offset).toBe(0);
  expect(recordings).toBe(1);
  await toolbar.getByRole("button", { name: "Clear replay mark" }).press("Enter");
  await expect(fromMark).toHaveCount(0);
  await expect(mark).toBeFocused();

  await play.click();
  await mark.click();
  await expect(fromMark).toBeVisible();
  await page.getByRole("button", { name: "Hide transcript" }).click();
  await show.click();
  await expect(fromMark).toHaveCount(0);
  expect(uploads).toBe(0);
});
