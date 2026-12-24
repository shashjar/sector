import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { button, ready } from "./flight-fixture/localFlight";
import { manualFrames } from "./flight-fixture/manualFrames";
import { mountFlight } from "./flight-fixture/mount";
import { stepPilot } from "./flight-fixture/textSteps";

test.describe.configure({ timeout: 180_000 });
const request = "Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.";
const omission = "Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.";
const repair = "Hold short of Runway 27, N734KT.";
const ask = "Ground, N734KT, say again.";
const taxi = "Skyhawk seven tree four Kilo Tango, Runway two seven, taxi via Alpha, Bravo. Cross Runway one eight at Alpha. Hold short of Runway two seven.";
const read = (page: Page) => page.evaluate(() => window.flightVoiceProbe.read());
const released = { pending: false, speaking: false, clips: 0, players: 0 };
async function presented(page: Page) {
  const cockpit = page.getByRole("region", { name: "Trainer A cockpit" });
  const drawn = cockpit.locator('canvas[aria-busy="false"]');
  const retry = cockpit.getByRole("button", { name: "Retry 3D" });
  await expect(drawn.or(retry)).toBeVisible({ timeout: 30_000 });
  if (await retry.isVisible()) {
    const panel = cockpit.getByRole("region", { name: "Text panel" });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("100 ft MSL");
    await expect(panel).toContainText("COM 1 121.700 active");
    return null;
  }
  return drawn;
}
async function capture(page: Page, name: string) {
  const canvas = name.startsWith("desktop") ? await presented(page) : null;
  const box = await canvas?.boundingBox();
  const shot = await page.screenshot({ scale: "css", path: test.info().outputPath(name + ".png") });
  if (!canvas) return;
  if (!box) throw new Error("Cockpit disappeared during capture");
  // The daylight West ramp fills the upper middle of the seated view.
  // Check actual screenshot pixels, independently of hardware readiness.
  const lit = await page.evaluate(async ({ png, x, y, width, height }) => {
    const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const context = new OffscreenCanvas(1, 1).getContext("2d")!;
    context.drawImage(image, x + width * .4, y + height * .1, width * .2, height * .15, 0, 0, 1, 1);
    image.close();
    return context.getImageData(0, 0, 1, 1).data[1];
  }, { png: shot.toString("base64"), ...box });
  expect(lit).toBeGreaterThan(40);
}

async function enter(page: Page, phone = false, tower = false) {
  page.setDefaultTimeout(12_000);
  await mountFlight(page, "tests/flight-fixture/voice.tsx");
  const b = (name: string) => button(page, name);
  const hit = (name: string) => phone ? b(name).tap() : b(name).press("Enter");
  if (phone) expect(await page.evaluate(() => innerWidth)).toBe(320);
  if (!tower) {
    if (phone) await page.getByText("West ramp", { exact: true }).tap();
    else await page.getByRole("radio", { name: "West ramp" }).press("Space");
  }
  await hit("Enter simulation");
  if (tower) {
    await expect(b("Continue to Tower")).toBeEnabled({ timeout: 50_000 });
    await hit("Continue to Tower");
    await expect(page.getByRole("region", { name: "Flight controls", exact: true }).last()).toContainText("69.8");
  } else {
    await expect(page.getByRole("region", { name: "Taxi controls" })).toContainText("West ramp");
  }
  // The initial cockpit is visible on phone until Radio is selected.
  // Let its first real draw complete before substituting the pilot clock.
  await presented(page);
  const advance = await manualFrames(page);
  const act = async (name: string) => { await hit(name); await advance(50); };
  await act("Resume");
  if (phone) await act("Radio");
  const log = page.getByRole("log", { name: tower ? "Latest Tower channel receipt" : "Ground caption" });
  const draft = page.getByRole("textbox", { name: "Your call" });
  const arm = page.getByRole("checkbox", { name: "Simulate a recording" });
  const panel = page.getByRole("region", { name: "Voice rehearsal" });
  const information = async () => {
    await hit("Tune radios");
    await act("Transfer COM 2");
    const monitor = page.getByRole("checkbox", { name: "MON 2" });
    if (phone) await monitor.tap();
    else await monitor.press("Space");
    await advance(23_000);
    await hit("Hide radios");
    await expect(page.getByRole("log", { name: "ATIS caption" })).toContainText("information Alfa");
  };
  const call = async (text: string, listen = true) => {
    await hit("Your call");
    await expect(draft).toBeFocused();
    await draft.fill(text);
    await act("Send and resume");
    if (listen) await hit("Enable listening");
    await advance(20_000);
  };
  return { b, hit, act, advance, log, draft, arm, panel, call, information };
}

// Same pilot inputs, clock and Practice station on a fresh page each
// time. A real permission prompt, service or speech call fails the test.
async function compare(page: Page, phone: boolean, typed: boolean) {
  if (typed) await page.addInitScript(() => { window.flightTypedOnly = true; });
  const { hit, advance, log, arm, call, panel, b, information } = await enter(page, phone);
  if (typed) await expect(panel).toHaveCount(0);
  else await expect(b("Enable listening")).toBeEnabled();
  await information();
  await call(request, !typed);
  await expect(log).toContainText("Cross Runway 18");
  const initial = await log.innerText();
  await hit("Replay Ground");
  await advance(50);
  if (!typed && phone) {
    await hit("Private reply");
    await expect(arm).not.toBeChecked();
    await arm.tap();
    await hit("Start take");
    await expect(panel.getByText("Recording", { exact: true })).toBeVisible();
    await hit("End take");
    await hit("Play take");
    await expect(b("Stop playback")).toBeInViewport();
    expect(await read(page)).toMatchObject({ clips: 1, players: 1, replays: 1 });
    await capture(page, "phone-reply");
    await expect(log).toHaveText(initial);
  }
  await call(omission, !typed);
  await expect(log).toContainText("read back hold short");
  expect(await read(page)).toMatchObject({ ...released, spoken: typed ? [] : [taxi] });
  const correction = await log.innerText();
  if (!typed) {
    await log.scrollIntoViewIfNeeded();
    await capture(page, phone ? "phone-correction" : "desktop-correction");
  }
  await call(repair, !typed);
  // The later 743KT call is scheduled only after Ground accepts the repair.
  await expect(log).toContainText("Skyhawk 743KT, Alder Bend Ground, stand by.");
  const final = await log.innerText();
  const at = await page.getByRole("timer").innerText();
  const steering = page.getByRole("region", { name: "Taxi controls" });
  await expect(steering).toContainText("0.00 m/s");
  if (!typed) {
    await log.scrollIntoViewIfNeeded();
    await capture(page, phone ? "phone-repaired" : "desktop-repaired");
  }
  await hit("Stop");
  const record = page.getByRole("heading", { name: "Submitted and received" }).locator("..");
  for (const line of [request, omission, repair]) await expect(record.getByText(line, { exact: true })).toHaveCount(1);
  expect(await read(page)).toMatchObject({ ...released, spoken: typed ? [] : [taxi], captures: +(!typed && phone) });
  expect(await page.evaluate(() => document.documentElement.dataset.privateOperation)).toBeUndefined();
  return { initial, correction, final, at, history: await record.innerText() };
}

test("listening keeps the same taxi request, missed hold, correction and clock as typed", async ({ page }) => {
  const observed = await compare(page, false, false);
  expect(observed).toEqual(await compare(page, false, true));
});

test("Tower speech can be interrupted by a transfer without losing the caption or a typed draft", async ({ page }) => {
  const { hit, act, b, advance, log, call, draft } = await enter(page, false, true);
  const summary = page.locator("summary").filter({ hasText: /Audio & COM/ });
  await summary.press("Enter");
  await act("Transfer COM 2");
  await page.getByRole("radio", { name: "MIC 2", exact: true }).press("Space");
  await advance();
  await summary.press("Enter");
  await page.evaluate(() => window.flightVoiceProbe.set({ playback: "hold" }));
  await call(ready);
  await expect(log).toContainText(/hold short/i);
  expect(await read(page)).toMatchObject({ speaking: true });
  await summary.press("Enter");
  await act("Transfer COM 2");
  await expect(b("Enable listening")).toBeEnabled();
  await page.evaluate(() => window.flightVoiceProbe.late());
  const result = await read(page);
  expect(result).toMatchObject({ ...released, cancels: 1 });
  expect(result.spoken).toHaveLength(1);
  await expect(log).toContainText(/hold short/i);
  await summary.press("Enter");
  await hit("Your call");
  const text = "Hold short of Runway 27, N734KT.";
  await draft.fill(text);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(draft).toHaveValue(text);
  await hit("Stop");
  expect(await read(page)).toMatchObject(released);
});

test("a stalled line falls back to the caption and only a fresh repeat can play", async ({ page }) => {
  const { b, hit, panel, log, call, information } = await enter(page);
  await information();
  await page.evaluate(() => window.flightVoiceProbe.set({ playback: "stall" }));
  await call(request);
  await expect(log).toContainText("Cross Runway 18");
  await expect(panel).toContainText(/too slow/);
  await expect(b("Enable listening")).toBeEnabled();
  await page.evaluate(() => { window.flightVoiceProbe.late(); window.flightVoiceProbe.set({ playback: "complete" }); });
  await hit("Enable listening");
  expect(await read(page)).toMatchObject({ ...released, spoken: [taxi], cancels: 1 });
  await call(ask);
  expect(await read(page)).toMatchObject({ ...released, spoken: [taxi, taxi] });
  await hit("Stop");
});

for (const phone of [false, true]) test.describe(phone ? "Touch release" : "Keyboard release", () => {
  if (phone) test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 700 } });
  test("holding Stop across a device failure cannot enable a new listener", async ({ page }) => {
    const { b, panel, information, call, hit } = await enter(page, phone);
    await information();
    await page.evaluate(() => window.flightVoiceProbe.set({ playback: "hold" }));
    await call(request);
    const stop = b("Stop listening");
    await stop.scrollIntoViewIfNeeded();
    const touch = phone ? await page.context().newCDPSession(page) : null;
    if (touch) {
      const rect = (await stop.boundingBox())!;
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
      });
    } else {
      await stop.focus();
      await page.keyboard.down("Space");
    }
    await page.evaluate(() => window.flightVoiceProbe.fail());
    await expect(panel).toContainText("Playback stopped");
    if (touch) {
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await touch.detach();
    } else await page.keyboard.up("Space");
    await expect(b("Enable listening")).toHaveAttribute("aria-pressed", "false");
    if (phone) await hit("Enable listening");
    else {
      await expect(b("Enable listening")).toBeFocused();
      // A deliberate activation from an accessibility switch can still
      // enable the next listener without a preceding physical key.
      await b("Enable listening").evaluate(node => (node as HTMLButtonElement).click());
    }
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    await hit("Stop");
    expect(await read(page)).toMatchObject({ ...released, spoken: [taxi] });
  });
});

test.describe("narrow touch radio", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 700 } });
  test("text steps can enable a visible radio without moving time or replaying the last call", async ({ page }) => {
    await mountFlight(page, "tests/flight-fixture/voice.tsx");
    expect(await page.evaluate(() => innerWidth)).toBe(320);
    const { b, hit, act, timer: clock, advance } = stepPilot(page, true);
    await page.getByText("West ramp", { exact: true }).tap();
    await page.getByRole("combobox", { name: "Pace", exact: true }).selectOption("steps");
    await hit("Enter simulation");
    await hit("Resume");
    await hit("Radio");
    const enable = b("Enable listening");
    await expect(clock).toHaveText("00:00.00");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(enable).toBeEnabled();
    await hit("Enable listening");
    await advance(0.05);
    await hit("Diagram");
    await expect(page.getByRole("region", { name: "Voice rehearsal" })).toHaveCount(0);
    await hit("Radio");
    await expect(clock).toHaveText("00:00.05");
    await expect(enable).toBeEnabled();
    await hit("Tune radios");
    await act("Transfer COM 2");
    await page.getByRole("checkbox", { name: "MON 2" }).tap();
    await hit("Hide radios");
    await expect(clock).toHaveText("00:00.15");
    await advance(30);
    await expect(page.getByRole("log", { name: "ATIS caption" })).toContainText("information Alfa");

    await hit("Your call");
    await page.getByRole("textbox", { name: "Your call" }).fill(request);
    await act("Send and resume");
    await hit("Enable listening");
    await advance(20);
    await expect(page.getByRole("log", { name: "Ground caption" })).toContainText("Cross Runway 18");
    expect(await read(page)).toMatchObject({ ...released, spoken: [taxi] });
    const at = await clock.innerText();
    await hit("Diagram");
    await hit("Radio");
    await hit("Enable listening");
    await hit("Pause");
    await expect(enable).toBeDisabled();
    await hit("Resume");
    await hit("Enable listening");
    await expect(clock).toHaveText(at);
    expect(await read(page)).toMatchObject({ ...released, spoken: [taxi] });
    await hit("Stop");
  });

  test("a private playback leaves exactly the same hold repair as the typed run", async ({ page }) => {
    const observed = await compare(page, true, false);
    expect(observed).toEqual(await compare(page, true, true));
  });

  test("denial, steering, hidden pane, pause and stop revoke only the active lease", async ({ page }) => {
    const { b, hit, act, advance, panel, arm } = await enter(page, true);
    await page.evaluate(() => window.flightVoiceProbe.set({ take: "deny" }));
    await hit("Private reply");
    await arm.tap();
    await hit("Start take");
    const notice = panel.getByText(/Simulated request denied/);
    await expect(notice).toBeInViewport();
    await expect(arm).not.toBeChecked();
    await capture(page, "phone-denied");
    await page.evaluate(() => window.flightVoiceProbe.set({ take: "ask" }));
    await arm.tap();
    await hit("Start take");
    await expect(panel).toContainText("Waiting for permission");
    await act("Left to N");
    await expect(b("Cancel")).toHaveAttribute("aria-pressed", "true");
    await act("Cancel");
    await hit("Cockpit");
    await page.evaluate(() => window.flightVoiceProbe.late());
    await expect(panel).toHaveCount(0);
    expect(await read(page)).toMatchObject(released);
    await hit("Radio");
    await advance();
    await hit("Enable listening");
    await hit("Private reply");
    await arm.tap();
    await hit("Start take");
    await hit("Pause");
    await expect(b("Resume")).toBeEnabled();
    expect(await read(page)).toMatchObject(released);
    await act("Resume");
    await expect(b("Enable listening")).toBeEnabled();
    await expect(arm).not.toBeChecked();
    await arm.tap();
    await hit("Start take");
    await hit("Stop");
    await page.evaluate(() => window.flightVoiceProbe.late());
    expect(await read(page)).toMatchObject({ ...released, captures: 4 });
    await expect(panel).toHaveCount(0);
  });
});
