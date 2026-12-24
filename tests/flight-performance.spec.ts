import { expect, test, type Page } from "@playwright/test";
import { manualFrames } from "./flight-fixture/manualFrames";
import { mountFlight } from "./flight-fixture/mount";
import { isolated } from "./flight-fixture/isolation";
import { enter, taxiToBravo } from "./flight-fixture/taxi";
import { returnFromTower } from "./flight-fixture/arrival";
import { atTower, button } from "./flight-fixture/localFlight";
import { park } from "./flight-fixture/park";
import { countPixels, distribution, instrument, memory, readySeat, resources, seated, wall } from "./flight-fixture/performance";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.describe.configure({ timeout: 480_000 });

async function journey(page: Page, base: string, retries: number, cost: number) {
  const cdp = await page.context().newCDPSession(page);
  await instrument(page, cost);
  const ground = await enter(page, base, "local");
  const { clean, timer, advance, hit } = ground;
  await readySeat(page);
  await page.evaluate(() => window.flightMeter.watch());
  let peakHeap = 0, firstRetry = 0;
  let fullHistory: { nodes: number; listeners: number } | undefined;
  async function snapshot(stage: string) {
    const reading = { stage, ...await memory(cdp), ...await resources(page) };
    peakHeap = Math.max(peakHeap, reading.heap);
    expect(reading.peak).toBe(1);
    expect(reading.live).toBeLessThanOrEqual(1);
    console.log(JSON.stringify({ cost, ...reading }));
    return reading;
  }
  const start = await snapshot("ready");
  await ground.act("Resume");
  await taxiToBravo(page, ground);
  const held = await timer.innerText();
  const hold = await ground.taxi.innerText();
  await hit("Radio");
  const rampCopy = await ground.log.innerText();
  await hit("Checks");
  await snapshot("Bravo");
  await hit("Continue to Tower");
  await expect(timer).toHaveText(held);
  const departure = await atTower(page, clean, false, advance);
  const arrival = await returnFromTower(page, departure);
  const final = await timer.innerText();
  const towerCopy = await arrival.log.innerText();
  await snapshot("final");
  const { contact, ended, record } = await park(page, arrival);
  const trace = { held, hold, rampCopy, final, towerCopy, contact, ended, movement: await record.innerText() };
  console.log("trace", held, final, contact, ended);
  await snapshot("review");
  expect(peakHeap - start.heap).toBeLessThan(64);
  for (let i = 1; i <= retries; i++) {
    await hit("Try again");
    await readySeat(page);
    await expect(timer).toHaveText("00:00");
    await ground.act("Resume", 500);
    await hit("Stop");
    await expect(button(page, "Try again")).toBeEnabled();
    const retry = await snapshot("retry " + i);
    if (i === 1) firstRetry = retry.heap;
    expect(retry.heap - firstRetry).toBeLessThan(16);
    // The review retains the original and four recent attempts.
    if (i === 5) fullHistory = retry;
    if (i > 5 && fullHistory) {
      expect(retry.nodes).toBeLessThanOrEqual(fullHistory.nodes + 15);
      expect(retry.listeners).toBeLessThanOrEqual(fullHistory.listeners + 2);
    }
  }
  await page.getByRole("link", { name: "All practice" }).press("Enter");
  await page.getByRole("link", { name: "Discard and leave" }).press("Enter");
  await expect(page).toHaveURL(/\/practice$/);
  await advance(5000);
  const exited = await snapshot("exit");
  expect(exited).toMatchObject({ live: 0, pending: 0, frames: 0 });
  if (cost < 90) expect(exited.resolved).toBe(exited.submitted);
  else expect(exited.resolved).toBeLessThan(exited.submitted);
  await advance(5000);
  expect(await resources(page)).toMatchObject({
    live: 0, pending: 0, frames: 0, started: exited.started, submitted: exited.submitted, presented: exited.presented,
  });
  await cdp.detach();
  await clean();
  return trace;
}

test("connected flight · identical events with decoration and under load, ten fresh attempts", async ({ browser, baseURL }) => {
  const run = async (cost: number, retries: number) => {
    const page = await browser.newPage({ baseURL, viewport: { width: 1280, height: 800 } });
    try {
      return await journey(page, baseURL!, retries, cost);
    } finally {
      await page.close();
    }
  };
  const detailed = await run(16, 0);
  const economy = await run(125, 10);
  expect(economy).toEqual(detailed);
});

for (const mobile of [false, true]) test.describe(mobile ? "phone" : "desktop", () => {
  test.use({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1,
  });
  for (const entry of ["West ramp", "Cruise example"]) test("wall clock · " + entry, async ({ page, baseURL }) => {
    test.skip(process.env.SECTOR_FLIGHT_PROFILE !== "1", "Single-worker, quiet host measurement");
    const clean = await isolated(page, baseURL!);
    await instrument(page);
    const radio = (name: string) => page.getByRole("radio", { name, exact: true });
    await page.goto("/practice/flight");
    await expect(radio("First call")).toBeChecked();
    const route = await page.evaluate(() => performance.now());
    await radio("Local flight").press("Space");
    await radio(entry).press("Space");
    const start = await page.evaluate(() => performance.now());
    await button(page, "Enter simulation").press("Enter");
    await readySeat(page);
    const { last, driver } = await resources(page);
    const scripts = await page.evaluate(() => (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .filter(entry => new URL(entry.name).pathname.endsWith(".js")).reduce((sum, entry) => sum + entry.encodedBodySize, 0));
    console.log(JSON.stringify({ mobile, entry, driver, route, first: last - start, scripts }));
    const parked = entry === "West ramp";
    const span = parked ? 15_000 : 20_000;
    const { elapsed, interrupted, frames, fresh, responses, controls, outstanding } = await wall(page, span, parked);
    await expect(button(page, "Resume")).toBeEnabled();
    await page.getByRole("button", { name: /^Pace and coaching/ }).press("Enter");
    await page.getByRole("combobox", { name: "Pace", exact: true }).selectOption("steps");
    await button(page, "Close").press("Enter");
    const [m, s] = (await page.getByRole("timer").innerText()).split(":").map(Number);
    const committed = Math.round((m * 60 + s) * 1000) - (parked ? 0 : 880_350);
    const measured = await resources(page);
    const reading = {
      mobile, entry, submissions: measured.submitted, resolves: measured.resolved,
      elapsed, committed, endpoint: frames.at(-1), drift: elapsed - committed, interrupted, outstanding,
      frames: distribution(frames), fresh: distribution(fresh), responses: distribution(responses), controls: distribution(controls),
    };
    console.log(JSON.stringify(reading));
    expect(committed).toBeGreaterThanOrEqual(0);
    expect(measured.peak).toBe(1);
    await clean();
  });
});

test("same sign and active radio at all finishes", async ({ page, baseURL }) => {
  const clean = await isolated(page, baseURL!, true);
  await mountFlight(page, "tests/flight-fixture/quality.ts");
  const cue = page.locator("#fixture p"), canvas = page.locator("canvas");
  for (const subject of ["Sign", "Radio"]) {
    let full = "";
    for (const finish of ["full", "plain", "economy"]) {
      await button(page, subject).press("Enter");
      await expect(cue).toHaveAttribute("data-finish", finish, { timeout: 15_000 });
      if (finish === "full") full = await cue.innerText();
      await expect(cue).toHaveText(full);
      const png = await canvas.screenshot({ path: test.info().outputPath(subject + "-" + finish + ".png") });
      const image = await countPixels(page, png);
      if (subject === "Sign") {
        expect(image.red).toBeGreaterThan(950);
        expect(image.white).toBeGreaterThan(90);
        expect(image.yellow).toBeGreaterThan(350);
        expect(image.asphalt).toBeGreaterThan(10_000);
      } else {
        expect(image.active).toBeGreaterThan(100);
        expect(image.standby).toBeGreaterThan(100);
      }
    }
    expect(full).toContain(subject === "Sign" ? "Center · a red sign" : "COM 1 121.700 active, 121.400 standby MHz");
  }
  await clean();
});

async function ramp(page: Page, baseURL: string, without3D = false, cost?: number) {
  const clean = await isolated(page, baseURL);
  await instrument(page, cost);
  if (without3D) await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(fn, node, args) {
        return /webgl/i.test(args[0]) ? null : Reflect.apply(fn, node, args);
      },
    });
  });
  const hit = (name: string) => button(page, name).press("Enter");
  const role = (name: string) => page.getByRole("radio", { name });
  await page.goto("/practice/flight");
  await expect(role("First call")).toBeChecked();
  await role("Local flight").press("Space");
  await role("West ramp").press("Space");
  await hit("Enter simulation");
  if (without3D) await expect(button(page, "Retry 3D")).toBeVisible({ timeout: 30_000 });
  else await readySeat(page);
  const advance = await manualFrames(page);
  const timer = page.getByRole("timer");
  const panel = page.getByRole("region", { name: "Text panel" });
  return { clean, hit, advance, timer, panel };
}

test("no WebGL · remain usable in text and switch deliberately to steps", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const { clean, hit, advance, timer, panel } = await ramp(page, baseURL!, true);
  await expect(panel).toBeVisible();
  await expect(timer).toHaveText("00:00");
  await hit("Retry 3D");
  await expect(button(page, "Retry 3D")).toBeVisible();
  await hit("Resume");
  await advance(2000);
  await expect(timer).toHaveText("00:02");
  await expect(button(page, "Pause to retry 3D")).toBeDisabled();
  await hit("Throttle 10%");
  await advance(2000);
  await expect(button(page, "Throttle 10%")).toHaveAttribute("aria-pressed", "true");
  await expect(timer).toHaveText("00:04");
  await page.getByRole("button", { name: /^Pace and coaching/ }).press("Enter");
  await page.getByRole("combobox", { name: "Pace", exact: true }).selectOption("steps");
  await hit("Close");
  await expect(page.getByRole("region", { name: "Outside description" })).toContainText(/horizon/i);
  await expect(page.locator("canvas")).toHaveCount(0);
  await advance(8000);
  await expect(timer).toHaveText("00:04.00");
  expect((await resources(page)).started).toBe(0);
  await clean();
});

test("resize, background suspension and running context loss never resume the flight", async ({ page, baseURL }) => {
  const { clean, hit, advance, timer, panel } = await ramp(page, baseURL!);
  await hit("Resume");
  await advance(1000);
  for (const [width, height] of [[390, 844], [844, 390], [1280, 800]]) {
    const prior = (await resources(page)).presented;
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await resources(page)).presented, { timeout: 8000 }).toBeGreaterThan(prior);
    await readySeat(page);
    const exact = await seated(page).evaluate((node: HTMLCanvasElement) =>
      [node.width, node.height, node.clientWidth, node.clientHeight]);
    expect(exact.slice(0, 2)).toEqual(exact.slice(2));
  }
  const visibility = (hidden: boolean) => page.evaluate(value => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  await visibility(true);
  await advance(5000);
  await visibility(false);
  await advance(2000);
  await readySeat(page);
  await expect(timer).toHaveText("00:01");
  await expect(button(page, "Resume")).toBeEnabled();
  await hit("Resume");
  await advance(1000);
  await seated(page).focus();
  await seated(page).evaluate((node: HTMLCanvasElement) => {
    node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(panel).toBeVisible();
  await expect(button(page, "Retry 3D")).toBeFocused();
  await expect(button(page, "Resume")).toBeEnabled();
  await advance(5000);
  await expect(timer).toHaveText("00:02");
  await hit("Retry 3D");
  await readySeat(page);
  await advance(5000);
  await expect(timer).toHaveText("00:02");
  expect(await resources(page)).toMatchObject({ started: 2, live: 1, peak: 1 });
  await hit("Resume");
  await advance(1000);
  await expect(timer).toHaveText("00:03");
  await clean();
});

test("map and unrelated drills neither preload the cabin nor request its scene", async ({ browser, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  for (const path of ["/practice/flight", "/", "/practice", "/practice/ksql"]) {
    const context = await browser.newContext({ baseURL, serviceWorkers: "block" });
    const page = await context.newPage();
    const lesson: string[] = [];
    let scripts = 0;
    // The map can normally contact tile and data services. Permit only
    // the local HTML document and build artifacts in this synthetic check.
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || request.method() !== "GET") return route.abort();
      if (url.pathname === path && request.isNavigationRequest()) return route.continue();
      if (/\.(glb|gltf|ktx2)$|\/flight\//i.test(url.pathname)) lesson.push(url.pathname);
      if (!url.pathname.startsWith("/_next/static/")) return route.abort();
      if (!url.pathname.endsWith(".js")) return route.continue();
      const response = await route.fetch({ maxRedirects: 0 });
      scripts++;
      if (/Trainer A cockpit|Alder Bend Ground|No complete cockpit framebuffer/.test(await response.text())) {
        lesson.push(url.pathname);
      }
      await route.fulfill({ response });
    });
    try {
      await page.goto(path);
      await expect(page.locator("body")).not.toBeEmpty();
      await page.waitForLoadState("networkidle");
      expect(scripts).toBeGreaterThan(0);
      if (path === "/practice/flight") expect(lesson.length).toBeGreaterThan(0);
      else expect(lesson).toEqual([]);
      console.log(JSON.stringify({ path, scripts, flight: lesson.length }));
    } finally {
      await context.close();
    }
  }
});

test("an isolated stall recovers, an expired fence stops once and retains the throttle", async ({ page, baseURL }) => {
  const { clean, hit, advance, timer, panel } = await ramp(page, baseURL!);
  const delay = (ms: number) => page.evaluate(n => { window.flightMeter.delay = n; }, ms);
  await hit("Resume");
  await delay(350);
  await hit("Throttle 10%");
  await advance(500);
  await expect.poll(async () => (await resources(page)).pending).toBe(1);
  await readySeat(page);
  await expect(button(page, "Pause")).toBeEnabled();
  await delay(60_000);
  await hit("Throttle idle");
  await advance(500);
  const updating = page.locator('span[aria-hidden="true"]').filter({ hasText: "Updating view…" });
  await expect(updating).toBeVisible();
  await expect(updating).toHaveCSS("pointer-events", "none");
  await expect(updating).toHaveCSS("transition-delay", "0.25s");
  await expect(panel).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText(/graphics driver took too long/)).toBeVisible();
  await expect(button(page, "Resume")).toBeEnabled();
  await advance(8000);
  await expect(timer).toHaveText("00:01");
  await expect(button(page, "Throttle idle")).toHaveAttribute("aria-pressed", "true");
  expect(await resources(page)).toMatchObject({ peak: 1, pending: 0 });
  await delay(0);
  await hit("Retry 3D");
  await readySeat(page);
  await advance(8000);
  await expect(timer).toHaveText("00:01");
  await expect(button(page, "Throttle idle")).toHaveAttribute("aria-pressed", "true");
  await clean();
});

test("persistent stale reduced pictures pause before a retry and leave the text controls usable", async ({ page, baseURL }) => {
  const { clean, hit, advance, timer, panel } = await ramp(page, baseURL!, false, 275);
  await expect.poll(async () => (await resources(page)).pending).toBe(0);
  await page.evaluate(() => { window.flightMeter.permits = 0; });
  const keys = ["Throttle 10%", "Throttle 30%", "Throttle idle"];
  await hit("Resume");
  await hit(keys[0]);
  await advance(50);
  // Keep one newer control waiting at each successful fence. Cycle
  // three positions to avoid a reversal to the displayed lever.
  let i = 1;
  for (; i < 9; i++) {
    // The draw counter advances before React mounts the fallback. The
    // final stale picture pauses the lesson instead of queuing a fence.
    await expect.poll(async () => (await resources(page)).pending === 1 || await panel.isVisible()).toBe(true);
    if (await panel.isVisible()) break;
    const { presented } = await resources(page);
    await hit(keys[i % 3]);
    await advance(50);
    await expect(button(page, keys[i % 3])).toHaveAttribute("aria-pressed", "true");
    await page.evaluate(() => { window.flightMeter.permits = 1; });
    await expect.poll(async () => (await resources(page)).presented).toBeGreaterThan(presented);
  }
  expect(i - 1).toBeGreaterThanOrEqual(5);
  await expect(panel).toBeVisible();
  await expect(page.getByText(/view fell behind/)).toBeVisible();
  await expect(button(page, "Resume")).toBeEnabled();
  const last = keys[(i - 1) % keys.length];
  await advance(5000);
  await expect(timer).toHaveText("00:00");
  await expect(button(page, last)).toHaveAttribute("aria-pressed", "true");
  expect(await resources(page)).toMatchObject({ peak: 1, pending: 0 });
  await hit("Resume");
  await hit("Throttle idle");
  await advance(2000);
  await expect(timer).toHaveText("00:02");
  await expect(button(page, "Throttle idle")).toHaveAttribute("aria-pressed", "true");
  await clean();
});

test("hidden cockpit · context loss interrupts a held brake before the next frame", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { clean, hit, advance, timer, panel } = await ramp(page, baseURL!);
  await hit("Resume");
  await hit("Throttle 10%");
  await advance(1000);
  await hit("Radio");
  const canvas = page.locator('canvas[aria-label="Look around the cockpit"]');
  await expect(canvas).toBeHidden();
  const brake = page.getByRole("region", { name: "Taxi controls" }).getByRole("button", { name: "Brake", exact: true });
  await brake.focus();
  await page.keyboard.down("Space");
  await advance(100);
  await expect(brake).toHaveAttribute("aria-pressed", "true");
  await canvas.evaluate((node: HTMLCanvasElement) => new Promise<void>(resolve => {
    if (document.hidden || node.clientWidth || node.clientHeight) throw new Error("Expected only the cockpit hidden");
    node.addEventListener("webglcontextlost", () => {
      // The host frame could otherwise run before a resize or redraw.
      Reflect.get(window, "stepFrames")(1000);
      resolve();
    }, { once: true });
    node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
  }));
  await page.keyboard.up("Space");
  await expect(timer).toHaveText("00:01");
  await expect(button(page, "Resume")).toBeEnabled();
  await expect(button(page, "Radio")).toHaveAttribute("aria-pressed", "true");
  await hit("Resume");
  await advance(1000);
  await hit("Cockpit");
  await expect(panel).toBeVisible();
  await expect(button(page, "Pause")).toBeEnabled();
  await advance(1000);
  await expect(timer).toHaveText("00:03");
  await expect(brake).toHaveAttribute("aria-pressed", "false");
  await expect(button(page, "Throttle 10%")).toHaveAttribute("aria-pressed", "true");
  await clean();
});
