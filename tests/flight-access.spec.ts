import { expect, test, type Locator, type Page } from "@playwright/test";
import { isolated } from "./flight-fixture/isolation";
import { capture } from "./flight-fixture/localFlight";
import { manualFrames } from "./flight-fixture/manualFrames";
import { stepPilot } from "./flight-fixture/textSteps";

test.skip(process.env.SECTOR_FLIGHT_PREVIEW !== "1", "Requires the flight preview build");
test.describe.configure({ timeout: 240_000 });
test.use({ reducedMotion: "reduce" });

async function entry(page: Page, base: string, touch = false) {
  const clean = await isolated(page, base);
  page.setDefaultTimeout(18_000);
  const radio = (name: string) => page.getByRole("radio", { name, exact: true });
  const select = (name: string) => page.getByRole("combobox", { name, exact: true });
  await page.goto("/practice/flight");
  await expect(radio("First call")).toBeChecked();
  if (touch) await page.getByText("Local flight", { exact: true }).tap();
  else await radio("Local flight").press("Space");
  await expect(radio("Bravo example")).toBeChecked();
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  return { clean, radio, select };
}

// Test DOM exposure once, including visually clipped live regions. Spoken
// output, ordering and input methods still need the human protocol.
function announcements(page: Page, hasText: RegExp) {
  return page.locator('[role="log"], [role="alert"], [role="status"], [aria-live="polite"], [aria-live="assertive"]')
    .filter({ visible: true, hasText });
}

async function exposedLogs(page: Page) {
  const reader = await page.context().newCDPSession(page);
  try {
    const { nodes } = await reader.send("Accessibility.getFullAXTree");
    return nodes.filter(n => !n.ignored && n.role?.value === "log").map(n => n.name?.value).sort();
  } finally {
    await reader.detach();
  }
}

async function visibleSelection(choice: Locator) {
  await expect(choice).toBeChecked();
  const radio = (await choice.boundingBox())!;
  const label = (await choice.locator("..").boundingBox())!;
  expect(Math.min(radio.width, radio.height)).toBeGreaterThanOrEqual(14);
  expect(Math.min(label.width, label.height)).toBeGreaterThanOrEqual(44);
}

async function layout(page: Page, width: number, height: number, text = 100) {
  await page.setViewportSize({ width, height });
  await page.evaluate(size => { document.documentElement.style.fontSize = size + "%"; }, text);
  await expect.poll(() => page.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]))
    .toEqual([width, height, width]);
}

test("start points remain distinct after focus moves in forced colors", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1340, height: 854 });
  const { radio, clean, select } = await entry(page, baseURL!);
  await radio("Bravo example").press("ArrowRight");
  await page.keyboard.press("Tab");
  const choices = page.getByRole("group", { name: "Start from" }).locator("label");
  const positions = await choices.evaluateAll(nodes => nodes.map(node => {
    const { x, y } = node.getBoundingClientRect();
    return [x, y];
  }));
  await capture(page, "entry");
  await page.emulateMedia({ forcedColors: "active" });
  await capture(page, "entry-contrast");
  await visibleSelection(radio("Cruise example"));
  expect(positions).toHaveLength(4);
  expect(new Set(positions.map(p => p[0])).size).toBe(2);
  expect(new Set(positions.map(p => p[1])).size).toBe(2);
  await radio("Ramp to hold").press("Space");
  await radio("Cold cockpit").press("ArrowRight");
  await page.keyboard.press("Tab");
  await capture(page, "entry-ground");
  await visibleSelection(radio("Already running"));
  await layout(page, 320, 568, 200);
  await radio("Already running").press("ArrowLeft");
  await visibleSelection(radio("Cold cockpit"));
  await capture(page, "entry-zoom");
  // Neither select should shrink to an arrow beside its long label.
  expect((await select("Ground scenario").boundingBox())!.width).toBeGreaterThan(250);
  await radio("Local flight").press("Space");
  await select("Departure").press("End");
  await capture(page, "departure-zoom");
  expect((await select("Departure").boundingBox())!.width).toBeGreaterThan(250);
  await clean();
});

test.describe("phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });

  test("repair a missed hold, hear only the interrupted amendment and stop for a repeat", async ({ page, baseURL }) => {
    const { radio, clean, select } = await entry(page, baseURL!, true);
    const { b, hit, act, call, number, advance } = stepPilot(page, true);
    await radio("West ramp").locator("..").tap();
    await page.getByRole("checkbox", { name: "Include a taxi amendment" }).tap();
    await select("Pace").selectOption("steps");
    await hit("Enter simulation");
    const outside = page.getByRole("region", { name: "Outside description" });
    await expect(outside).toContainText("horizon");
    await expect(page.locator("canvas")).toHaveCount(0);
    await hit("Resume");
    await hit("Radio");
    await hit("Tune radios");
    await act("Transfer COM 2");
    const beforeMonitor = await number();
    await page.getByRole("checkbox", { name: "MON 2" }).tap();
    await expect.poll(number).toBe(beforeMonitor + 1);
    await advance(30);
    await hit("Hide radios");
    const atis = page.getByRole("log", { name: "ATIS caption" });
    const ground = page.getByRole("log", { name: "Ground caption" });
    await expect(atis).toContainText("information Alfa");
    const words = await atis.getByText(/information Alfa/).elementHandle();
    await call("Alder Bend Ground, Skyhawk 734KT at West ramp, request taxi with Alfa.", 20);
    await expect(ground).toContainText("Cross Runway 18");
    await expect(announcements(page, /Cross Runway 18/)).toHaveCount(1);
    await hit("Cockpit");
    await layout(page, 320, 390);
    await expect(outside.getByRole("status")).toBeInViewport({ ratio: .95 });
    await expect(b("Pause")).toBeInViewport({ ratio: .95 });
    await expect(announcements(page, /Cross Runway 18/)).toHaveCount(1);
    await capture(page, "call-390");
    await layout(page, 320, 568, 200);
    await hit("Radio");
    await expect(announcements(page, /information Alfa/)).toHaveCount(1);
    const exchange = page.getByRole("region", { name: "Ground exchange" });
    await exchange.getByText(/Cross Runway 18/).scrollIntoViewIfNeeded();
    await capture(page, "ground-zoom");
    await call("Runway 27 via Alpha, cross 18 at Alpha, Bravo, N734KT.", 20);
    await expect(ground).toContainText("read back hold short");

    // Simulate the visual space taken by a keyboard while fixing the call.
    await hit("Your call");
    const then = await number();
    const draft = page.getByRole("textbox", { name: "Your call" });
    await draft.fill("Hold short of Runway 27, N734KT");
    await layout(page, 320, 374, 200);
    await draft.pressSequentially(".");
    await expect(draft).toBeFocused();
    await expect(draft).toBeInViewport({ ratio: .95 });
    await expect(draft).toHaveAccessibleDescription("COM 1 · TX 121.700");
    await capture(page, "draft");
    await expect(exchange.getByText("COM 1 · TX 121.700", { exact: true })).toBeInViewport({ ratio: .95 });
    await expect(page.locator("header")).toContainText("Paused");
    await page.keyboard.press("Shift+Tab");
    await expect(b("Cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(b("Continue call")).toBeFocused();
    await hit("Continue call");
    await expect(draft).toHaveValue("Hold short of Runway 27, N734KT.");
    expect(await number()).toBe(then);
    await act("Send and resume");
    await layout(page, 320, 568);
    await advance(20);

    const trace = (name: RegExp) => page.getByRole("button", { name }).tap();
    async function sketch(changed: boolean) {
      await hit("Diagram");
      await trace(/Trace Alpha To Alpha west/);
      if (!changed) {
        await trace(/Trace across Runway 18/);
        await trace(/Trace Alpha/);
        await trace(/Trace Bravo/);
      }
      await hit("Mark stop here");
      await act("Save my sketch");
    }
    await sketch(false);
    await hit("Cockpit");
    await hit("Look right");
    await act("Parking brake");
    // Throttle changes are 50 ms steps too. Ten seconds to 4 m/s,
    // then coast on the selected setting before braking west of 18.
    await act("Throttle 30%");
    await advance(8, 1, .5, .25, .1, .1);
    await act("Throttle 10%");
    await advance(60, 60, 5, 1, .1, .1);
    await expect(ground).toContainText("Transmission interrupted");
    expect(await exposedLogs(page)).toEqual(["ATIS caption", "Ground caption"]);
    await expect(ground).toContainText("Alpha, … Runway 18.");
    await expect(announcements(page, /amended taxi/)).toHaveCount(1);
    await expect(page.locator("main")).not.toContainText(/hold short of Runway 18/i);
    await expect(b("Brake")).toBeInViewport({ ratio: .95 });
    await capture(page, "moving");
    await act("Throttle idle");
    await select("Hold duration").selectOption({ label: "2.5s" });
    const braking = await number();
    await hit("Brake");
    await expect.poll(number).toBe(braking + 51);
    await act("Parking brake");
    const taxi = page.getByRole("region", { name: "Taxi controls" });
    await expect(taxi).toContainText("0.00 m/s");
    await expect(taxi).toContainText("18 line · 7.8 m");
    await expect(b("Wait here")).toHaveCount(0);
    await hit("Radio");
    expect(await exposedLogs(page)).toEqual(["ATIS caption", "Ground caption"]);
    await expect(announcements(page, /amended taxi/)).toHaveCount(1);
    await call("Ground, N734KT, say again.", 20);
    await expect(ground).toContainText("hold short of Runway 18");
    await call("Alpha, hold short of Runway 18, N734KT.", 20);
    await sketch(true);
    await expect(b("Wait here")).toBeEnabled();
    await hit("Cockpit");
    expect(await words.evaluate(node => node.isConnected)).toBe(true);
    await page.emulateMedia({ forcedColors: "active" });
    for (const width of [568, 569]) {
      await layout(page, width, 320);
      await expect(b("Brake")).toBeInViewport({ ratio: .95 });
      await expect(b("Wait here")).toBeInViewport({ ratio: .95 });
      await expect(b("Pause")).toBeInViewport({ ratio: .95 });
      await expect(b("Look right")).toHaveAttribute("aria-pressed", "true");
      await expect(b("Cockpit")).toHaveCSS("text-decoration-line", "underline");
      await expect(b("Look right")).toHaveCSS("text-decoration-line", "underline");
      await expect(outside.getByRole("status")).toBeInViewport({ ratio: .95 });
      await capture(page, "landscape-" + width);
    }
    await act("Wait here");
    await expect(b("Waiting…")).toBeVisible();
    await clean();
  });
});

test.describe("tablet", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 768, height: 1024 } });

  test("two fingers on the live controls, interruption and recovery", async ({ page, baseURL }) => {
    const { radio, clean } = await entry(page, baseURL!, true);
    const { b, hit } = stepPilot(page, true);
    await radio("West ramp").locator("..").tap();
    await hit("Enter simulation");
    const deck = page.getByRole("region", { name: "Trainer A cockpit" });
    const canvas = deck.locator("canvas");
    await expect(canvas).toHaveAttribute("aria-busy", "false", { timeout: 40_000 });
    await expect(canvas).toBeInViewport({ ratio: 0.9 });
    const advance = await manualFrames(page);
    await hit("Resume");
    await advance();
    const finger = async (name: string, id: number) => {
      const control = b(name);
      await expect(control).toBeInViewport({ ratio: .95 });
      const { x, y, width, height } = (await control.boundingBox())!;
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
      return { x: x + width / 2, y: y + height / 2, id };
    };
    const brake = await finger("Brake", 1);
    const rudder = await finger("Steer right", 2);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd" | "touchCancel", ...touchPoints: typeof brake[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", brake);
    await touch("touchStart", brake, rudder);
    await advance();
    await expect(b("Brake")).toHaveAttribute("aria-pressed", "true");
    await expect(b("Steer right")).toHaveAttribute("aria-pressed", "true");
    await expect(b("Brake")).toHaveCSS("text-decoration-line", "underline");
    await expect(canvas).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
    await capture(page, "tablet-holds");
    await touch("touchCancel");
    await advance();
    await expect(b("Resume")).toBeEnabled();
    await expect(b("Brake")).toHaveAttribute("aria-pressed", "false");
    await expect(b("Steer right")).toHaveAttribute("aria-pressed", "false");
    await hit("Resume");
    await advance();
    await expect(b("Parking brake")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas).toBeInViewport({ ratio: 0.9 });
    await clean();
  });
});

test("keyboard and switch activation on final take priority over a draft", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1366, height: 850 });
  const { clean, radio, select } = await entry(page, baseURL!);
  const { b, hit, toFinal, number } = stepPilot(page, false);
  await radio("Bravo example").press("ArrowRight");
  await select("Pace").selectOption("steps");
  await hit("Enter simulation");
  await expect(b("Resume")).toBeEnabled({ timeout: 45_000 });
  await toFinal();
  expect(await exposedLogs(page)).toEqual(["Latest Tower channel receipt"]);
  await expect(announcements(page, /cleared to land/i)).toHaveCount(1);
  const newClearance = page.getByText("Go-around · New landing clearance needed", { exact: true });
  await expect(newClearance).toHaveCount(0);
  await hit("Look right");
  await hit("Your call");
  const draft = page.getByRole("textbox", { name: "Your call" });
  const text = "Tower, Skyhawk 734KT";
  await draft.pressSequentially(text);
  await capture(page, "inbound");
  const before = await number();
  const priority = b("Go around and resume");
  await expect(priority).toBeInViewport({ ratio: .95 });
  await expect(draft).toBeFocused();
  // Keyboard or switch access can generate a click with no pointer sequence.
  await priority.evaluate((el: HTMLButtonElement) => el.click());
  await expect.poll(number).toBe(before + 1);
  await capture(page, "around");
  await expect(b("Continue call")).toBeFocused();
  const outside = page.getByRole("region", { name: "Outside description" });
  await expect(outside.getByRole("status")).toBeInViewport({ ratio: .95 });
  await expect(announcements(page, /cleared to land/i)).toHaveCount(1);
  await expect(b("Going around")).toBeInViewport({ ratio: .95 });
  await expect(newClearance).toBeInViewport({ ratio: .95 });
  await expect(announcements(page, /New landing clearance needed/)).toHaveCount(1);
  await expect(b("Look right")).toHaveAttribute("aria-pressed", "true");
  await hit("Pause");
  await expect(b("Resume")).toBeFocused();
  await hit("Continue call");
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(text);
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(b("Send and resume")).toBeDisabled();
  expect(await number()).toBe(before + 1);
  await clean();
});
