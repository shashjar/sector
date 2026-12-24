import { expect, type Locator, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const hold = (page: Page) => button(page, "Hold to talk");
const optIn = (page: Page) => page.getByRole("checkbox", { name: "Record this take" });
const evidence = (page: Page) => page.evaluate(() => {
  const { requests, stopped, contexts, streams, playing, urls } = window.privateProbe;
  return { requests, stopped, contexts, streams, playing, urls };
});
const inactive = { contexts: 0, streams: 0, playing: 0, urls: 0 };
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const logs = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/ptt.tsx");
  await expect(hold(page)).toBeVisible();
  const output: string[] = [];
  logs.set(page, output);
  page.on("console", message => output.push(message.type()));
});

test.afterEach(async ({ page }) => {
  await expect.poll(() => evidence(page)).toMatchObject(inactive);
  expect(logs.get(page)).toEqual([]);
});

async function grant(page: Page, request: number, allow = true) {
  await expect.poll(() => evidence(page)).toMatchObject({ requests: request });
  await page.evaluate(yes => window.privateProbe.grant(yes), allow);
}

async function record(page: Page, request: number) {
  await optIn(page).check();
  await button(page, "Start").click();
  await grant(page, request);
  await expect(page.getByText("Recording", { exact: true })).toBeVisible();
}

async function center(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("Missing control");
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

async function pressUntil(page: Page, target: Locator, phone: boolean) {
  if (!phone) {
    await target.focus();
    await page.keyboard.down("Space");
    return () => page.keyboard.up("Space");
  }
  await target.scrollIntoViewIfNeeded();
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [await center(target)] });
  return async () => {
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
  };
}

// An accessibility switch can activate a focused control without a prior
// key or pointer event, including immediately after an interrupted press.
const activate = (target: Locator) => target.evaluate(node => (node as HTMLButtonElement).click());

for (const phone of [false, true]) test.describe(phone ? "Touch release" : "Keyboard release", () => {
  if (phone) test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  test("holding Stop across the time limit cannot restart a private reply", async ({ page }) => {
    await page.clock.install({ time: new Date(0) });
    await page.clock.pauseAt(new Date(60_000));
    const start = button(page, "Start");
    const activity = page.locator("main");
    await activate(start);
    await expect(activity).toHaveAttribute("data-activity", "talk");
    const release = await pressUntil(page, button(page, "Stop"), phone);
    await page.clock.fastForward(20_100);
    await expect(start).toBeVisible();
    await release();
    await expect(activity).toHaveAttribute("data-activity", "idle");
    if (!phone) await expect(start).toBeFocused();
    await capture(page, phone ? "phone-interrupted" : "desktop-interrupted");
    await activate(start);
    await expect(activity).toHaveAttribute("data-activity", "talk");
    await activate(button(page, "Stop"));
    await expect(activity).toHaveAttribute("data-activity", "idle");
    // A timer pulse alone must not block a deliberate stop.
    await activate(start);
    const stop = await pressUntil(page, button(page, "Stop"), phone);
    await page.clock.fastForward(1100);
    await stop();
    await expect(activity).toHaveAttribute("data-activity", "idle");
    expect(await evidence(page)).toEqual({ ...inactive, requests: 0, stopped: 0 });
  });

  test("holding Stop playback as a take ends cannot replay it", async ({ page }) => {
    await record(page, 1);
    await button(page, "Stop").click();
    const play = button(page, "Play take");
    await activate(play);
    await expect.poll(() => evidence(page)).toMatchObject({ playing: 1 });
    const release = await pressUntil(page, button(page, "Stop playback"), phone);
    await page.evaluate(() => window.privateProbe.end());
    await expect(play).toBeVisible();
    await release();
    try {
      expect(await evidence(page)).toMatchObject({ playing: 0, urls: 1 });
      if (!phone) await expect(play).toBeFocused();
      await activate(play);
      await expect.poll(() => evidence(page)).toMatchObject({ playing: 1 });
      await activate(button(page, "Stop playback"));
      await expect.poll(() => evidence(page)).toMatchObject({ playing: 0 });
    } finally {
      await button(page, "Discard").click();
    }
  });
});

test("holding Cancel request through a grant discards the newly started take", async ({ page }) => {
  await optIn(page).check();
  await button(page, "Start").click();
  const release = await pressUntil(page, button(page, "Cancel request"), false);
  await grant(page, 1);
  await expect(page.getByText("Recording", { exact: true })).toBeVisible();
  await release();
  await expect.poll(() => evidence(page)).toEqual({ ...inactive, requests: 1, stopped: 1 });
  await expect(button(page, "Play take")).toHaveCount(0);
  await expect(optIn(page)).not.toBeChecked();
});

test("unrecorded by default, with keyboard holds and an accessible start and stop", async ({ page }) => {
  await expect(page.getByText(/No uploads or speech recognition/)).toBeVisible();
  await expect(optIn(page)).not.toBeChecked();
  await hold(page).focus();
  await page.keyboard.down("Space");
  await page.keyboard.down("Space");
  await expect(page.getByText("Speaking · mic off")).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("data-activity", "talk");
  await page.keyboard.up("Space");
  await expect(page.getByText(/Nothing was recorded/)).toBeVisible();
  await button(page, "Start").press("Enter");
  await button(page, "Stop").press("Enter");
  await optIn(page).check();
  await expect(page.locator("main")).toHaveAttribute("data-activity", "idle");
  expect(await evidence(page)).toEqual({ ...inactive, requests: 0, stopped: 0 });
  await capture(page, "consent");
});

test("a modified hold key must never turn into a latched microphone request", async ({ page }) => {
  await optIn(page).check();
  const pad = hold(page);
  for (const key of ["Shift+Enter", "Control+Enter", "Alt+Space", "Shift+Space"]) {
    await pad.press(key);
    await expect(page.locator("main")).toHaveAttribute("data-activity", "idle");
    await expect(optIn(page)).toBeChecked();
  }
  await button(page, "Start").press("Shift+Enter");
  await pad.click({ modifiers: ["Shift"] });
  await expect(optIn(page)).toBeChecked();
  expect(await evidence(page)).toEqual({ ...inactive, requests: 0, stopped: 0 });
  // A zero-detail activation without modifiers still works for switch users.
  await pad.evaluate(node => (node as HTMLElement).click());
  await expect(page.getByText("Waiting for permission")).toBeVisible();
  await expect.poll(() => evidence(page)).toMatchObject({ requests: 1 });
  await button(page, "Cancel request").press("Enter");
  await grant(page, 1);
  await expect.poll(() => evidence(page)).toMatchObject({ ...inactive, stopped: 1 });
});

test("release before permission, immediate disposal of a late grant and recovery after denial", async ({ page }) => {
  await optIn(page).check();
  const { x, y } = await center(hold(page));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect.poll(() => evidence(page)).toMatchObject({ requests: 1, contexts: 1 });
  await page.mouse.up();
  await expect(page.getByText(/Request cancelled/)).toBeVisible();
  await grant(page, 1);
  await expect.poll(() => evidence(page)).toMatchObject({ ...inactive, stopped: 1 });
  await optIn(page).check();
  await button(page, "Start").click();
  await grant(page, 2, false);
  await expect(page.getByText(/Microphone unavailable/)).toBeVisible();
  await expect(optIn(page)).not.toBeChecked();
  await capture(page, "denied");
  await button(page, "Start").click();
  await expect(page.getByText("Speaking · mic off")).toBeVisible();
  await button(page, "Stop").click();
  expect((await evidence(page)).requests).toBe(2);
});

test("timed recording, bounded private playback and explicit discard", async ({ page }) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await optIn(page).check();
  await hold(page).focus();
  await page.keyboard.down("Enter");
  await grant(page, 1);
  await expect(page.getByText("Recording", { exact: true })).toBeVisible();
  await page.clock.fastForward(2100);
  await expect(page.getByText("2 / 20 s")).toBeVisible();
  await page.keyboard.up("Enter");
  await expect(button(page, "Play take")).toBeVisible();
  expect(await evidence(page)).toMatchObject({ ...inactive, stopped: 1, urls: 1 });
  await page.evaluate(() => { window.privateProbe.blocked = true; });
  await button(page, "Play take").click();
  await expect(page.getByText(/Playback unavailable/)).toBeVisible();
  await page.evaluate(() => { window.privateProbe.blocked = false; });
  await button(page, "Play take").click();
  await expect(button(page, "Stop playback")).toBeVisible();
  expect((await evidence(page)).playing).toBe(1);
  await button(page, "Stop playback").press("Enter");
  expect((await evidence(page)).playing).toBe(0);
  await button(page, "Play take").click();
  await page.clock.fastForward(20_100);
  await expect(button(page, "Play take")).toBeVisible();
  expect((await evidence(page)).playing).toBe(0);
  await button(page, "Discard").click();
  await expect.poll(() => evidence(page)).toMatchObject(inactive);

  await record(page, 2);
  await page.clock.fastForward(20_100);
  await expect(button(page, "Play take")).toBeVisible();
  expect(await evidence(page)).toMatchObject({ stopped: 2, streams: 0, contexts: 0, urls: 1 });
  await button(page, "Discard").click();
});

test("changing frequency while permission is pending cannot arm a later reply", async ({ page }) => {
  await optIn(page).check();
  await button(page, "Start").click();
  await expect.poll(() => evidence(page)).toMatchObject({ requests: 1 });
  await button(page, "Retune").click();
  await expect(optIn(page)).not.toBeChecked();
  await button(page, "Start").click();
  await grant(page, 1);
  await expect.poll(() => evidence(page)).toMatchObject({ ...inactive, requests: 1, stopped: 1 });
  await expect(page.getByText("Speaking · mic off")).toBeVisible();
  await button(page, "Stop").click();
});

test("cancel while held, then release after the permission response", async ({ page }) => {
  await optIn(page).check();
  await hold(page).focus();
  await page.keyboard.down("Space");
  await expect.poll(() => evidence(page)).toMatchObject({ requests: 1, contexts: 1 });
  await page.keyboard.press("Escape");
  await expect(optIn(page)).not.toBeChecked();
  await grant(page, 1);
  await page.keyboard.up("Space");
  await expect.poll(() => evidence(page)).toMatchObject({ ...inactive, requests: 1, stopped: 1 });
  await expect(page.locator("main")).toHaveAttribute("data-activity", "idle");
});

test("retune, pause, blur and exit clear ownership without stale audio", async ({ page }) => {
  await record(page, 1);
  await button(page, "Retune").click();
  await expect(page.getByText("Tower 119.850")).toBeVisible();
  await expect.poll(() => evidence(page)).toMatchObject(inactive);
  await record(page, 2);
  await button(page, "Stop").click();
  await button(page, "Play take").click();
  await button(page, "Pause").click();
  await expect(hold(page)).toBeDisabled();
  await expect.poll(() => evidence(page)).toMatchObject(inactive);
  await button(page, "Resume").click();
  await record(page, 3);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect.poll(() => evidence(page)).toMatchObject(inactive);
  await button(page, "Resume").click();
  await record(page, 4);
  await button(page, "Stop").click();
  await button(page, "Play take").click();
  await button(page, "Exit").click();
  await page.evaluate(() => window.privateProbe.end());
  await expect(page.getByText("Practice closed")).toBeVisible();
  expect((await evidence(page)).stopped).toBe(4);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });

  for (const stage of ["pending", "established"]) test("steering survives a lost " + stage + " talk capture", async ({ page }) => {
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    await optIn(page).tap();
    const direction = stage === "pending" ? "left" : "right";
    const steering = page.getByText("Steering " + direction);
    const steer = { id: 4, ...await center(button(page, "Steer " + direction)) };
    const talk = { id: 8, ...await center(hold(page)) };
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd" | "touchMove", ...touchPoints: typeof steer[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await hold(page).evaluate(el => {
      el.addEventListener("pointerdown", event => { el.dataset.held = String((event as PointerEvent).pointerId); });
      el.addEventListener("gotpointercapture", () => { el.dataset.captured = "yes"; });
    });
    await touch("touchStart", steer);
    await expect(steering).toBeVisible();
    expect(await center(hold(page))).toEqual({ x: talk.x, y: talk.y });
    if (stage === "pending") await capture(page, "aim");
    await touch("touchStart", steer, talk);
    await grant(page, 1);
    await expect(page.getByText("Recording", { exact: true })).toBeVisible();
    await expect(steering).toBeVisible();
    if (stage === "established") {
      talk.x -= 34;
      await touch("touchMove", steer, talk);
      await expect(hold(page)).toHaveAttribute("data-captured", "yes");
      await touch("touchEnd", steer);
      await expect(page.getByText("Rudder centered")).toBeVisible();
      expect((await evidence(page)).streams).toBe(1);
      await touch("touchStart", talk, steer);
      await expect(steering).toBeVisible();
    } else {
      expect(await hold(page).getAttribute("data-captured")).toBeNull();
    }
    if (stage === "established") await capture(page, "steering");
    await hold(page).evaluate(el => el.releasePointerCapture(Number(el.dataset.held)));
    await expect.poll(() => evidence(page)).toMatchObject({ ...inactive, stopped: 1 });
    await expect(steering).toBeVisible();
    await touch("touchEnd");
    await expect(page.getByText("Rudder centered")).toBeVisible();
    expect(await evidence(page)).toMatchObject({ ...inactive, requests: 1, stopped: 1 });
    await expect(page.getByText("Practice cleared. Microphone off.")).toBeInViewport();
    if (stage === "pending") await capture(page, "recovered");
    await page.locator("html").evaluate(el => { el.style.fontSize = "200%"; });
    expect(await page.locator("main, section").evaluateAll(els =>
      els.every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
  });
});
