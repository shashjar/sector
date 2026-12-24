import { expect, test, type Page } from "@playwright/test";
import { simulatedReceiver } from "./clips";
import { isolated } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";
import { manualFrames } from "./flight-fixture/manualFrames";

const preview = process.env.SECTOR_FLIGHT_PREVIEW === "1";
const path = "/practice/flight";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const practice = (page: Page) => page.getByRole("link", { name: /All practice/ });
const enter = (page: Page) => button(page, "Enter simulation");

test("only the flight review build can enter, with no link in Practice", async ({ page }) => {
  await page.goto("/practice");
  await expect(page.locator('a[href^="/practice/flight"]')).toHaveCount(0);
  const response = await page.goto(path);
  expect(response?.status()).toBe(preview ? 200 : 404);
  await expect(enter(page)).toHaveCount(preview ? 1 : 0);
});

if (preview) {
  test("arrow keys cross lazy lessons without losing the selected radio or starting an exercise", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!);
    await page.goto(path);
    const group = page.getByRole("group", { name: "Choose a lesson" });
    const radio = (name: string) => group.getByRole("radio", { name, exact: true });
    await radio("First call").focus();
    for (const name of ["Busy channel", "Left seat", "Ramp to hold", "Local flight", "Arrival prep", "Cross-country", "Landing practice", "First call"]) {
      await page.keyboard.press("ArrowRight");
      await expect(radio(name)).toBeChecked();
      await expect(enter(page)).toBeEnabled();
      await expect(radio(name)).toBeFocused();
      await expect(page.getByRole("timer")).toHaveCount(0);
    }
    await page.keyboard.press("ArrowLeft");
    await expect(radio("Landing practice")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(radio("First call")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(enter(page)).toBeFocused();
    await clean();
  });

  test("finishing a slow download respects a pilot who moved to All practice", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!);
    await page.goto(path);
    const local = page.getByRole("radio", { name: "Local flight", exact: true });
    await expect(enter(page)).toBeEnabled();
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route("**/_next/static/**", async route => {
      if (route.request().resourceType() === "script") await promise;
      await route.fallback();
    });
    try {
      await local.press("Space");
      await expect(page.getByText(/Loading Local flight/)).toBeVisible();
      await expect(local).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(practice(page)).toBeFocused();
    } finally {
      resolve();
    }
    await expect(enter(page)).toBeEnabled();
    await expect(practice(page)).toBeFocused();
    await expect(local).toBeChecked();
    await clean();
  });

  test("a missing lesson chunk leaves working alternatives and a way out", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!);
    await page.goto(path);
    await page.setViewportSize({ width: 320, height: 540 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const first = page.getByRole("radio", { name: "First call", exact: true });
    await expect(first).toBeChecked();
    // Block only new scripts. First call is already in the initial bundle.
    await page.route("**/_next/static/**", route =>
      route.request().resourceType() === "script" ? route.abort() : route.fallback());
    await page.getByRole("radio", { name: "Local flight", exact: true }).press("Space");
    await expect(page.getByText("Local flight unavailable")).toBeVisible();
    await expect(page.getByText("Unavailable", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(practice(page)).toBeInViewport();
    await expect(enter(page)).toHaveCount(0);
    await first.press("Space");
    await enter(page).press("Enter");
    await expect(button(page, "Your call")).toBeEnabled();
    await clean();
  });

  test("keyboard pause, stop, guarded restart and exit keep the rehearsal private", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!);
    await page.goto(path);
    await expect(page.getByText(/stops live listening/)).toBeVisible();
    await enter(page).press("Enter");
    await expect(page.getByRole("heading", { name: "Alder Bend", exact: true })).toBeFocused();
    await expect(page.getByRole("timer")).toHaveText("00:00");
    for (const cue of ["N734KT", "West ramp", "Parking brake set", "121.700 MHz", "Alder Bend Ground"]) {
      await expect(page.getByText(cue, { exact: true }).and(page.locator("p, h2"))).toBeVisible();
    }
    // Keep this keyboard handoff independent of the machine's wall clock.
    // A real frame gap can correctly replace Pause before we press Enter.
    const advance = await manualFrames(page);
    await button(page, "Resume").press("Space");
    await advance(1000);
    await expect(page.getByRole("timer")).toHaveText("00:01");
    await expect(button(page, "Pause")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(button(page, "Resume")).toBeFocused();
    await advance(1000);
    await expect(page.getByRole("timer")).toHaveText("00:01");
    await button(page, "Stop").press("Enter");
    await expect(page.getByRole("heading", { name: "Rehearsal stopped" })).toBeFocused();
    await button(page, "Restart").press("Enter");
    await expect(button(page, "Stay")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(button(page, "Restart")).toBeFocused();
    await button(page, "Restart").press("Enter");
    await button(page, "Start again").press("Space");
    await expect(page.getByRole("heading", { name: "Alder Bend", exact: true })).toBeFocused();
    await expect(page.getByRole("timer")).toHaveText("00:00");
    await expect(button(page, "Resume")).toBeEnabled();
    await practice(page).press("Enter");
    await button(page, "Stay").press("Enter");
    await expect(practice(page)).toBeFocused();
    await expect(page).toHaveURL(path);
    await clean();
    await practice(page).press("Enter");
    await page.getByRole("link", { name: "Discard and leave" }).press("Enter");
    await expect(page).toHaveURL("/practice");
    await page.goBack();
    await expect(enter(page)).toBeVisible();
    await expect(page.getByRole("timer")).toHaveCount(0);
    await clean();
  });

  test.describe("phone", () => {
    test.use({ hasTouch: true, viewport: { width: 320, height: 600 } });
    test("releasing Pause after an interruption cannot resume the flight", async ({ page, baseURL }) => {
      const clean = await isolated(page, baseURL!);
      await page.goto(path);
      await enter(page).tap();
      await button(page, "Resume").tap();
      const pause = await button(page, "Pause").boundingBox();
      if (!pause) throw Error("Pause is missing");
      const touch = await page.context().newCDPSession(page);
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart",
        touchPoints: [{ x: pause.x + pause.width / 2, y: pause.y + pause.height / 2 }] });
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      await expect(button(page, "Resume")).toBeVisible();
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await touch.detach();
      await expect(button(page, "Resume")).toBeVisible({ timeout: 500 });
      await expect(page.locator("header")).toContainText("Paused while away");
      await button(page, "Resume").tap();
      await expect(button(page, "Pause")).toBeVisible();
      await clean();
    });

    test("the same touch controls fit with standard and doubled text", async ({ page, baseURL }) => {
      const clean = await isolated(page, baseURL!);
      async function fits() {
        await expect(page.getByText("Simulation", { exact: true })).toBeInViewport();
        await expect(practice(page)).toBeInViewport();
        expect(await page.locator("main, main *:visible").evaluateAll(nodes => nodes
          .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.tagName + " " + el.textContent?.slice(0, 20)))).toEqual([]);
        expect(await page.locator("header button:visible, header a, dialog[open] button").evaluateAll(nodes =>
          nodes.every(el => el.getBoundingClientRect().height >= 44))).toBe(true);
      }
      for (const size of ["100%", "200%"]) {
        await page.goto(path);
        await page.addStyleTag({ content: "html { font-size: " + size + "; }" });
        await fits();
        await enter(page).tap();
        await fits();
        await expect(page.locator("header").getByRole("status")).toHaveText("Paused");
        await expect(page.locator("header").getByRole("status")).toBeInViewport({ ratio: 0.95 });
        await button(page, "Resume").tap();
        await button(page, "Pause").tap();
        await button(page, "Stop").tap();
        await button(page, "Restart").tap();
        await expect(button(page, "Stay")).toBeInViewport();
        await expect(button(page, "Start again")).toBeInViewport();
        await button(page, "Start again").tap();
        await fits();
        await practice(page).tap();
        await expect(page.getByRole("link", { name: "Discard and leave" })).toBeInViewport();
        await button(page, "Stay").tap();
        await clean();
      }
    });
  });

  test("Back before the first lesson frame and Forward never reopen a tuned receiver", async ({ page, baseURL }) => {
    const calls: string[] = [];
    await page.route("**/*", route => {
      const { origin, pathname } = new URL(route.request().url());
      return origin === new URL(baseURL!).origin && !pathname.startsWith("/api/")
        ? route.continue() : route.fulfill({ status: 404 });
    });
    page.on("request", request => {
      if (new URL(request.url()).hostname === "d.liveatc.net") calls.push("receiver");
    });
    await simulatedReceiver(page);
    expect(calls.length).toBeGreaterThan(0);
    await page.goto(path);
    const tuned = calls.length;
    await page.goBack();
    await expect(page.getByText("No frequency tuned")).toBeVisible();
    await page.goForward();
    await enter(page).click();
    await button(page, "Resume").click();
    await page.goBack();
    await expect(page.getByText("No frequency tuned")).toBeVisible();
    await page.goForward();
    await expect(enter(page)).toBeVisible();
    expect(calls.length).toBe(tuned);
  });
}

// The test-only entry runs even in a closed build. No route or query parameter
// in the product can select this variant.
test("an isolated adapter freezes to type, rejects old callbacks and releases its clock", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!);
  await mountFlight(page, "tests/flight-fixture/example.tsx");
  const press = (name: string) => button(page, name).press("Enter");
  const draft = page.getByRole("textbox", { name: "Draft" });
  await enter(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Coach unavailable" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(button(page, "Type call")).toBeVisible();

  // Deliver exactly one monotonic browser sample at a time, including a
  // delayed frame and a hide between command acceptance and the next step.
  const clock = await page.evaluateHandle(() => {
    let now = 100, id = 0;
    let cancelled: FrameRequestCallback | undefined;
    const frames = new Map<number, FrameRequestCallback>();
    performance.now = () => now;
    window.requestAnimationFrame = callback => { frames.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => { cancelled = frames.get(key); frames.delete(key); };
    return {
      advance(ms: number) {
        now += ms;
        const pending = [...frames.values()];
        frames.clear();
        for (const callback of pending) callback(now - 5);
        return frames.size;
      },
      lateCallback() {
        if (!cancelled) throw new Error("Expected a cancelled frame");
        cancelled(now);
        return frames.size;
      },
      hide() {
        for (const hidden of [true, false]) {
          Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
          document.dispatchEvent(new Event("visibilitychange"));
        }
        return frames.size;
      },
    };
  });
  const advance = (ms: number) => clock.evaluate((value, elapsed) => value.advance(elapsed), ms);
  const hide = () => clock.evaluate(value => value.hide());
  await press("Resume");
  expect(await advance(50)).toBe(1);
  await expect(page.getByText("Tick 1", { exact: true })).toBeVisible();
  await press("Type call");
  await draft.fill("private word");
  expect(await hide()).toBe(0);
  expect(await advance(60000)).toBe(0);
  await expect(draft).toHaveValue("private word");
  await expect(page.getByText("Tick 1", { exact: true })).toBeVisible();
  await press("Cancel edit");
  await expect(button(page, "Resume")).toBeEnabled();
  await press("Type call");
  await press("Send and resume");
  expect(await hide()).toBe(0);
  await press("Type call");
  await expect(draft).toHaveValue("private word");
  await expect(page.getByText("Received nothing")).toBeVisible();
  await press("Send and resume");
  await press("Old callback");
  expect(await advance(50)).toBe(1);
  await expect(page.getByText("Received private word", { exact: true })).toBeVisible();
  await expect(page.getByText("Tick 2", { exact: true })).toBeVisible();
  // Multiple paints before a tick accrue no observation or stale ticket.
  // A single paint spanning ticks 3–6 has evidence only for the first.
  for (let i = 0; i < 5; i++) expect(await advance(5)).toBe(1);
  expect(await advance(175)).toBe(1);
  await expect(page.getByText("Tick 6", { exact: true })).toBeVisible();
  expect(await advance(251)).toBe(0);
  await expect(page.getByText("Paused after delay")).toBeVisible();
  await press("Stop");
  await expect(page.getByText("1 submissions · private word")).toBeVisible();
  await expect(page.getByText("Observed at 1, 2, 3", { exact: true })).toBeVisible();
  await press("Restart");
  await press("Start again");
  await expect(page.locator("main")).not.toContainText("private word");
  await press("Type call");
  await expect(draft).toBeEmpty();
  await draft.fill("unsent");
  await press("Discard and resume");
  expect(await advance(50)).toBe(1);
  await expect(page.getByText("Received nothing")).toBeVisible();
  await press("Type call");
  await draft.fill("conflict");
  await press("Send and resume");
  expect(await advance(50)).toBe(0);
  await expect(button(page, "Resume")).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("Choose Stop");
  await press("Stop");
  await press("Restart");
  await press("Start again");
  for (let attempt = 0; attempt < 2; attempt++) {
    await press("Resume");
    expect(await advance(50)).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    expect(await advance(10000)).toBe(0);
    await press("Resume");
    expect(await clock.evaluate(value => value.lateCallback())).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    expect(await advance(10000)).toBe(0);
    await expect(enter(page)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("private word");
    if (!attempt) await enter(page).press("Enter");
  }
  await clean();
});

test("running intervals isolate delayed adapters across edits, blur, stop, retry and unmount", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!, true);
  await mountFlight(page, "tests/flight-fixture/adapters.tsx");
  await enter(page).click();
  await expect(button(page, "Resume")).toBeEnabled();
  const step = await manualFrames(page);
  const press = (name: string) => button(page, name).press("Enter");
  const events = () => page.evaluate(() => Reflect.get(window, "adapterTest").log as string[]);
  const next = () => page.evaluate(() => Reflect.get(window, "adapterTest").next());
  expect(await events()).toEqual([]);
  await press("Resume");
  await step(200);
  expect(await events()).toEqual(["enter 1 branch 0", "variant 1 tick 1", "variant 1 tick 2", "variant 1 tick 3", "variant 1 tick 4"]);
  await press("Type note");
  await press("Finish edit");
  await next(); // preceding interval, now expired
  await step(50);
  expect((await events()).slice(-3)).toEqual(["enter 2 branch 0", "close 1", "variant 2 tick 5"]);
  await next();
  await step(50);
  expect((await events()).slice(-2)).toEqual(["variant 2 tick 6", "voice 2 tick 6"]);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await step(200);
  expect((await events()).slice(-3)).toEqual(["end 2", "abort 2", "close 2"]);
  await press("Resume");
  await step(50);
  await press("Stop");
  await next();
  await expect(page.getByText("Review tick 7")).toBeVisible();
  await step(200);
  await expect(page.getByText("Review tick 7")).toBeVisible();
  await press("Try again");
  await press("Resume");
  await step(50);
  expect((await events()).slice(-2)).toEqual(["enter 4 branch 1", "variant 4 tick 1"]);
  await page.evaluate(() => Reflect.get(window, "adapterTest").unmount());
  await next();
  await step(200);
  const trace = await events();
  for (const id of [1, 2, 3, 4]) {
    for (const event of ["abort", "end", "close"]) expect(trace.filter(e => e === event + " " + id)).toHaveLength(1);
  }
  expect(trace.filter(e => e.startsWith("voice"))).toEqual(["voice 2 tick 6"]);
  await clean();
});

for (const station of ["Cockpit", "Radio"]) {
  test("losing the required " + station + " cancels the running interval and opens review", async ({ page, baseURL }) => {
    const clean = await isolated(page, baseURL!, true);
    await page.addInitScript(name => { Reflect.set(window, "flightStation", name); }, station);
    await mountFlight(page, "tests/flight-fixture/adapters.tsx");
    await enter(page).click();
    const step = await manualFrames(page);
    const press = (name: string) => button(page, name).press("Enter");
    await press("Resume");
    await step(100);
    await press("Lose station");
    await expect(page.getByRole("alert")).toContainText(station + " unavailable");
    await page.evaluate(() => Reflect.get(window, "adapterTest").next());
    await step(200);
    await expect(page.getByText("Review tick 2")).toBeVisible();
    await expect(button(page, "Resume")).toHaveCount(0);
    expect(await page.evaluate(() => Reflect.get(window, "adapterTest").log)).toEqual([
      "enter 1 branch 0", "variant 1 tick 1", "variant 1 tick 2", "end 1", "abort 1", "close 1",
    ]);
    await press("Try again");
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(button(page, "Resume")).toBeEnabled();
    await expect(button(page, "Lose station")).toBeEnabled();
    await clean();
  });
}

test("an interruption during adapter registration retires that interval before the second slot opens", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!, true);
  await mountFlight(page, "tests/flight-fixture/adapters.tsx");
  await enter(page).click();
  const step = await manualFrames(page);
  const interrupt = (name: "blur" | "pagehide") => page.evaluate(name =>
    Reflect.get(window, "adapterTest").interrupt(name), name);
  const events = () => page.evaluate(() => Reflect.get(window, "adapterTest").log as string[]);
  await interrupt("blur");
  await button(page, "Resume").press("Enter");
  await step(200);
  expect(await events()).toEqual(["enter 1 branch 0", "end 1"]);
  await expect(page.getByText("Paused while away")).toBeVisible();
  await interrupt("pagehide");
  await button(page, "Resume").press("Enter");
  await step(200);
  await expect(enter(page)).toBeVisible();
  expect(await events()).toEqual(["enter 1 branch 0", "end 1", "enter 2 branch 0", "end 2"]);
  await enter(page).click();
  await button(page, "Resume").press("Enter");
  await page.evaluate(() => Reflect.get(window, "adapterTest").next());
  await step(50);
  expect((await events()).slice(-3)).toEqual(["enter 3 branch 0", "variant 3 tick 1", "voice 3 tick 1"]);
  await clean();
});
