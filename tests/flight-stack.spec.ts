import { expect, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { inspection, panelOrigin, panelRake } from "../lib/practice/flight/interior/inspection";
import { panelY, stackLayout, type StackId } from "../lib/practice/flight/interior/panel";
import { scan, setCabinCamera, viewport } from "../lib/practice/flight/projection";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";
import { waitForControls } from "./flight-fixture/seat/ready";

test.describe.configure({ timeout: 120_000 });
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
const stack = (p: Page) => p.getByRole("region", { name: "Radio stack" });
const capture = (p: Page, name: string) => p.screenshot({ path: test.info().outputPath(name + ".png") });
const step = async (p: Page, ms = 64) => {
  await p.clock.runFor(ms);
  await p.clock.runFor(32);
};
async function press(p: Page, name: string) {
  await button(p, name).press("Enter", { timeout: 10_000 });
  await step(p);
}
async function mount(p: Page) {
  await p.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await mountFlight(p, "tests/flight-fixture/stack.tsx");
  await button(p, "Enter simulation").press("Enter");
  await expect(p.locator("details p").first()).toContainText("is level", { timeout: 30_000 });
  await p.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
  await press(p, "Resume");
}

// Project points from flight-deck.md. Never query control centers from the
// meshes or trigger a substitute button when testing a physical target.
async function project(p: Page, id: StackId) {
  await waitForControls(p);
  const rect = (await p.locator("canvas").boundingBox())!;
  const part = stackLayout.find(unit => unit.id === id)!;
  const area = viewport(Math.round(rect.width), Math.round(rect.height));
  const lens = inspection(part, scan.eyeM, area);
  area.focal = lens.focalPx;
  const camera = new PerspectiveCamera();
  setCabinCamera(camera, lens.look, area);
  return (x: number, y: number, z: number) => {
    const point = new Vector3(0.035 + x / 1000, panelY(part.u) + y / 1000, z / 1000)
      .applyAxisAngle(new Vector3(1, 0, 0), panelRake).add(panelOrigin).project(camera);
    return {
      x: rect.x + area.left + (point.x + 1) * area.width / 2,
      y: rect.y + area.top + (1 - point.y) * area.height / 2,
    };
  };
}

async function rotate(p: Page, at: Awaited<ReturnType<typeof project>>, ring: "inner" | "outer",
  degrees: number, y = 0) {
  const inner = ring === "inner", r = inner ? 5 : 10.5;
  const point = (bearing: number) => {
    const rad = bearing * Math.PI / 180;
    return at(52 + Math.sin(rad) * r, y + Math.cos(rad) * r, inner ? 28.45 : 16.45);
  };
  const from = point(-90), to = point(-90 + degrees);
  await waitForControls(p);
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 3 });
  await p.mouse.up();
  await step(p);
}

test("keeps keyboard focus in the cockpit when changing COM 1 presentation", async ({ page }) => {
  await mount(page);
  await press(page, "Radios");
  await button(page, "Text view").focus();
  await page.keyboard.down("Enter");
  await step(page);
  await expect(button(page, "Seated view")).toBeFocused();
  // A held key must not activate the replacement button on repeat.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(button(page, "Seated view")).toBeFocused();
  await expect(stack(page).getByLabel("COM 1 active MHz")).toBeVisible();
  await press(page, "Seated view");
  await waitForControls(page);
  await expect(page.getByLabel("Look around the cockpit")).toBeFocused();
  await expect(stack(page).getByLabel("COM 1 active MHz")).toBeVisible();
});

test("two concentric knobs, canceled key travel and a working radio while monitoring weather", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await capture(page, "scan");
  await expect(page.getByText("Keep 122.450 MHz for calls.", { exact: false })).toBeVisible();
  await expect(page.getByText("Unavailable in this preview · panel", { exact: false })).toHaveCount(0);
  await press(page, "Radios");
  await capture(page, "first");
  await press(page, "COM 2");
  await press(page, "Fit");
  const at = await project(page, "com2");
  const radio = stack(page);
  await expect(radio).toContainText("122.450");
  await expect(radio).toContainText("124.575");
  await capture(page, "com2");
  await rotate(page, at, "outer", 20);
  await expect(radio).toContainText("125.575");
  await rotate(page, at, "outer", -20);
  await expect(radio).toContainText("124.575");
  await rotate(page, at, "inner", 20);
  await expect(radio).toContainText("124.600");
  await expect(page.getByLabel("COM 2 active MHz")).toHaveText("119.850");
  const key = at(17, 0, 5.25);
  await waitForControls(page);
  await page.mouse.move(key.x, key.y);
  await page.mouse.down();
  await step(page);
  await expect(button(page, "Transfer COM 2")).toHaveAttribute("data-held", "true");
  await capture(page, "pressed");
  await page.mouse.move(key.x - 50, key.y);
  await page.mouse.up();
  await step(page);
  await expect(button(page, "Transfer COM 2")).toHaveAttribute("data-held", "false");
  await expect(page.getByLabel("COM 2 active MHz")).toHaveText("119.850");
  await waitForControls(page);
  await page.mouse.click(key.x, key.y);
  await step(page);
  await expect(page.getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await press(page, "Audio");
  await press(page, "Fit");
  const monitor = (await project(page, "audio"))(2, 0, 5.25);
  await page.mouse.click(monitor.x, monitor.y);
  await step(page);
  await expect(radio).toContainText("TX selected 1 · 122.450 · RX 1 + 2");
  await expect(button(page, "Monitor COM 2")).toHaveAttribute("aria-pressed", "true");
  await capture(page, "monitor");
  await press(page, "Detail");
  await page.locator("canvas").press("Home");
  await step(page);
  await press(page, "Radios");
  await expect(radio).toContainText("TX selected 1 · 122.450 · RX 1 + 2");
  await press(page, "COM 2");
  await expect(page.getByLabel("COM 2 active MHz")).toHaveText("124.600");
  await capture(page, "weather");
  await press(page, "Stop");
  const history = page.getByRole("region", { name: "Stack history" });
  await expect(history.getByRole("listitem")).toHaveCount(5);
  await expect(history.getByRole("listitem").nth(2)).toContainText("119.850 active, 124.600 standby MHz");
  await expect(history.getByRole("listitem").nth(3)).toContainText("124.600 active, 119.850 standby MHz");
  await expect(history.getByRole("listitem").last()).toContainText("TX 1 · 122.450");
  await expect(history.getByRole("listitem").last()).toContainText("RX 1 · 122.450 / 2 · 124.600");
  await capture(page, "history");
});

test("keyboard corrections, actual NAV channel spacing and a loaded route without guidance", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await press(page, "Radios");
  const dialog = page.getByRole("dialog", { name: "Standby entry" });
  const radio = stack(page);
  await button(page, "Edit NAV standby MHz, 111.500").focus();
  await page.keyboard.down("Enter");
  await step(page);
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await step(page);
  await expect(dialog.getByRole("textbox")).toBeFocused();
  await dialog.getByRole("textbox").fill("111.525");
  await expect(dialog).toContainText("50 kHz steps");
  await expect(button(page, "Set and resume")).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await capture(page, "invalid");
  await press(page, "Cancel");
  await expect(dialog).not.toBeVisible();
  await expect(radio).toContainText("Paused");
  await expect(button(page, "Edit NAV standby MHz, 111.500")).toBeDisabled();
  await press(page, "Resume");
  const dial = button(page, "Increase NAV inner kHz");
  await dial.focus();
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  await step(page);
  await expect(button(page, "Edit NAV standby MHz, 111.550")).toBeEnabled();
  await expect(page.getByLabel("NAV active MHz")).toHaveText("113.200");
  await button(page, "Transfer NAV").focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await step(page);
  await expect(page.getByLabel("NAV active MHz")).toHaveText("111.550");
  await press(page, "Edit COM 1 standby MHz, 121.400");
  await dialog.getByRole("textbox").fill("124.610");
  await expect(button(page, "Set and resume")).toBeDisabled();
  await dialog.getByRole("textbox").fill("124.625");
  await press(page, "Set and resume");
  await expect(button(page, "Edit COM 1 standby MHz, 124.625")).toBeEnabled();
  await expect(page.getByLabel("COM 1 active MHz")).toHaveText("122.450");

  await press(page, "Route");
  await expect(radio).toContainText("CDI · NAV · Flagged · No guidance");
  await press(page, "Add");
  await press(page, "Load");
  await expect(radio).toContainText("Add at least two waypoints.");
  await press(page, "Add");
  await press(page, "Load");
  await expect(radio).toContainText("Remove adjacent duplicates");
  await press(page, "Decrease route position");
  await press(page, "Delete");
  await press(page, "Increase route fix");
  await press(page, "Add");
  await press(page, "Increase route fix");
  await press(page, "Add");
  await press(page, "Load");
  await expect(radio).toContainText("Loaded · DAM → QUARRY → BRIDGE");
  await expect(radio).toContainText("Active · None");
  await press(page, "Increase route position");
  await press(page, "Activate");
  await expect(radio).toContainText("Only DAM → QUARRY can be activated");
  await expect(radio).toContainText("Active · None");
  await capture(page, "unsupported");
  await press(page, "Source");
  await expect(radio).toContainText("CDI · GPS · Flagged · No guidance");
  await press(page, "Decrease route position");
  await press(page, "Activate");
  await expect(radio).toContainText("Active · DAM → QUARRY");
  await expect(radio).toContainText("CDI · GPS · Flagged · No guidance");
  await capture(page, "activated");
  await press(page, "Text view");
  await expect(radio).toContainText("Active · DAM → QUARRY");
  await press(page, "Source");
  await expect(radio).toContainText("CDI · NAV · Flagged · No guidance");
  await press(page, "Seated view");
  await expect(radio).toContainText("Active · DAM → QUARRY");
  await expect(radio).toContainText("CDI · NAV · Flagged · No guidance");
});

test("ACT ignores a dark press, drops a hold through boot and accepts one fresh press", async ({ page }) => {
  await mount(page);
  for (const key of ["Radios", "Route", "Add", "Increase route fix", "Add", "Load"]) await press(page, key);
  const radio = stack(page);
  await expect(radio).toContainText("Loaded · DAM → QUARRY");
  for (const state of ["Off", "On"]) {
    for (const key of ["← Return", "Switches", "Avionics", state, "Radios", "Route"]) await press(page, key);
    if (state === "Off") {
      await press(page, "Activate");
      await expect(radio).toContainText("Displays dark");
      await expect(radio).not.toContainText("QUARRY");
    }
  }
  await expect(radio).toContainText("Avionics starting");
  await button(page, "Activate").focus();
  await page.keyboard.down("Space");
  await step(page, 1100);
  await expect(radio).toContainText("Loaded · DAM → QUARRY");
  await page.keyboard.up("Space");
  await step(page);
  await expect(radio).toContainText("Active · None");
  await press(page, "Decrease route position");
  await button(page, "Activate").focus();
  await page.keyboard.down("Enter");
  await step(page);
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await step(page);
  await expect(radio).toContainText("Active · DAM → QUARRY");
  await press(page, "Stop");
  const history = page.getByRole("region", { name: "Stack history" });
  const actions = history.getByRole("listitem").filter({ hasText: "Activate leg" });
  await expect(actions).toHaveCount(2);
  await expect(actions.first()).toContainText("No change");
  await expect(actions.last()).toContainText("Active leg 1");
});

test("independent selectors, pending code and a cold avionics restart", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await press(page, "Radios");
  const radio = stack(page);
  await press(page, "Audio");
  await press(page, "Increase MIC selection");
  await expect(radio).toContainText("TX selected 2 · 119.850 · RX 2");
  await button(page, "Monitor COM 1").press("Space");
  await step(page);
  await expect(radio).toContainText("TX selected 2 · 119.850 · RX 1 + 2");
  const volume = button(page, "Increase volume");
  await volume.press("Home");
  await step(page);
  await expect(radio).toContainText("TX selected 2 · 119.850 · RX none");
  await volume.press("End");
  await step(page);
  await expect(radio).toContainText("100%");
  await press(page, "Decrease volume");
  await expect(radio).toContainText("99%");
  await press(page, "Code");
  await expect(radio).toContainText("Code 1200");
  for (const digit of ["1", "2", "3"]) await press(page, digit);
  await press(page, "Detail");
  await expect(radio).toContainText("Code 1200 · Entry 123·");
  await press(page, "Clear last");
  await expect(radio).toContainText("Entry 12··");
  await press(page, "Cancel");
  await press(page, "Increase transponder mode");
  await press(page, "Increase transponder mode");
  await expect(radio).toContainText("ALT");
  for (const digit of ["4", "3", "2", "1", "6"]) await press(page, digit);
  await expect(radio).toContainText("Code 4321 · Entry 6···");
  await press(page, "Fit");
  await capture(page, "code");

  async function avionics(state: "Off" | "On") {
    await press(page, "← Return");
    await press(page, "Switches");
    await press(page, "Avionics");
    await press(page, state);
    await press(page, "Radios");
  }
  await avionics("Off");
  await expect(radio).toContainText("Displays dark");
  await expect(radio).not.toContainText("122.450");
  await press(page, "Transfer COM 1");
  await press(page, "Audio");
  await expect(radio).toContainText("99%");
  await expect(radio).toContainText("COM 2");
  await expect(button(page, "Monitor COM 1")).not.toHaveAttribute("aria-pressed");
  await press(page, "Code");
  await expect(radio).toContainText("ALT");
  await expect(radio).not.toContainText("4321");
  await press(page, "5");
  await capture(page, "dark");
  await avionics("On");
  await expect(radio).toContainText("Avionics starting");
  await step(page, 1100);
  await expect(radio).toContainText("TX selected 2 · 119.850 · RX 1 + 2");
  await expect(page.getByLabel("COM 1 active MHz")).toHaveText("122.450");
  await press(page, "Code");
  await expect(radio).toContainText("Code 4321 · Entry ····");
});

test("losing the canvas or the active interval cancels any uncommitted cap", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 768 });
  await mount(page);
  await press(page, "Radios");
  await press(page, "COM 2");
  const transfer = button(page, "Transfer COM 2");
  const active = page.getByLabel("COM 2 active MHz");
  async function hold() {
    await press(page, "Fit");
    const k = (await project(page, "com2"))(17, 0, 5.25);
    await page.mouse.move(k.x, k.y);
    await page.mouse.down();
    await step(page);
    await expect(transfer).toHaveAttribute("data-held", "true");
  }
  await hold();
  await press(page, "Pause");
  await expect(transfer).toHaveAttribute("data-held", "false");
  await press(page, "Resume");
  await page.mouse.up();
  await step(page);
  await expect(active).toHaveText("119.850");

  await hold();
  await press(page, "Text view");
  await expect(transfer).toHaveAttribute("data-held", "false");
  await page.mouse.up();
  await step(page);
  await expect(active).toHaveText("119.850");
  await press(page, "Increase COM 2 inner kHz");
  await press(page, "Seated view");

  await hold();
  await page.locator("canvas").evaluate((node: HTMLCanvasElement) => new Promise<void>(resolve => {
    node.addEventListener("webglcontextlost", () => resolve(), { once: true });
    node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
  }));
  await page.mouse.up();
  await step(page);
  await expect(button(page, "Retry 3D")).toBeVisible();
  await expect(transfer).toHaveAttribute("data-held", "false");
  await expect(active).toHaveText("119.850");
  await press(page, "Resume");
  await press(page, "Transfer COM 2");
  await expect(active).toHaveText("124.600");
  await press(page, "Retry 3D");
  await expect(active).toHaveText("124.600");
  await hold();
  await press(page, "Stop");
  await page.mouse.up();
  await expect(page.getByRole("region", { name: "Stack history" }).getByRole("listitem")).toHaveCount(2);
  await press(page, "Try again");
  await press(page, "Resume");
  await press(page, "Radios");
  await press(page, "COM 2");
  await expect(active).toHaveText("119.850");
  await expect(transfer).toHaveAttribute("data-held", "false");
});

test.describe("Touch and text controls in a narrow cockpit", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });

  test("turns the selector, cancels a physical press and transfers by touch", async ({ page }) => {
    await mount(page);
    expect(await page.evaluate(() => window.innerWidth)).toBe(320);
    const radio = stack(page);
    async function tap(name: string) {
      await button(page, name).tap({ timeout: 10_000 });
      await step(page);
    }
    await tap("Radios");
    await tap("Audio");
    await tap("Fit");
    const at = await project(page, "audio");
    const mic = at(-67, 0, 20.45);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchCancel" | "touchEnd", ...points: { x: number; y: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    // Move across the selector as a hand would. A single instantaneous
    // jump and release can turn the gesture into a fling in Chromium,
    // swallowing the next tap before any browser click is dispatched.
    await touch("touchStart", mic);
    for (const [x, y] of [[-65, 5], [-63, 9], [-59, 12]]) {
      await touch("touchMove", at(x, y, 20.45));
      await step(page);
    }
    await touch("touchEnd");
    await step(page);
    await expect(radio).toContainText("TX selected 2 · 119.850 · RX 2");
    await tap("Decrease MIC selection");
    await expect(radio).toContainText("TX selected 1 · 122.450 · RX 1");
    await tap("COM 2");
    await tap("Fit");
    await tap("Increase COM 2 inner kHz");
    await expect(button(page, "Edit COM 2 standby MHz, 124.600")).toBeEnabled();
    const key = (await project(page, "com2"))(17, 0, 5.25);
    await capture(page, "phone");
    const transfer = button(page, "Transfer COM 2");
    const active = page.getByLabel("COM 2 active MHz");
    await touch("touchStart", key);
    await step(page);
    await expect(transfer).toHaveAttribute("data-held", "true");
    await touch("touchCancel");
    await cdp.detach();
    await step(page);
    await expect(transfer).toHaveAttribute("data-held", "false");
    await expect(active).toHaveText("119.850");
    await waitForControls(page);
    await page.touchscreen.tap(key.x, key.y);
    await step(page);
    await expect(active).toHaveText("124.600");
    await tap("Audio");
    await tap("Monitor COM 2");
    await expect(radio).toContainText("TX selected 1 · 122.450 · RX 1 + 2");
    await capture(page, "phone-monitor");
    await page.setViewportSize({ width: 568, height: 320 });
    await step(page);
    if (await button(page, "Resume").count()) await tap("Resume");
    await tap("Code");
    await tap("Fit");
    await capture(page, "landscape");
    await tap("2");
    await expect(radio).toContainText("Entry 2···");
    await page.setViewportSize({ width: 320, height: 640 });
    await step(page);
    if (await button(page, "Resume").count()) await tap("Resume");
    await tap("Text view");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    for (const name of ["Route", "Code", "Audio", "COM 1", "COM 2"]) {
      await tap(name);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320);
      const smallButtons = await radio.getByRole("button").evaluateAll(elements => elements.filter(el => {
        const r = el.getBoundingClientRect();
        return r.width < 44 || r.height < 44;
      }).map(el => el.getAttribute("aria-label") ?? el.textContent));
      expect(smallButtons, name).toEqual([]);
    }
    await expect(active).toHaveText("124.600");
    await tap("Edit COM 2 standby MHz, 119.850");
    await expect(page.getByRole("dialog")).toBeVisible();
    await capture(page, "phone-entry");
    await page.keyboard.press("Escape");
    await expect(radio).toContainText("Paused");
  });
});

test.describe("Opening in landscape", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 568, height: 320 }, reducedMotion: "reduce" });
  test("initial fit after selecting Radios", async ({ page }) => {
    await mount(page);
    await press(page, "Radios");
    const nav = (await project(page, "com1"))(17, -18 * Math.sqrt(1.04), 5.25);
    await capture(page, "initial-landscape");
    expect((await page.locator("header").boundingBox())?.y).toBe(0);
    await page.touchscreen.tap(nav.x, nav.y);
    await step(page);
    await expect(page.getByLabel("NAV active MHz")).toHaveText("111.500");
    await press(page, "Code");
    const key = await project(page, "transponder");
    for (const d of [4, 1, 2, 3]) {
      const point = key(-66 + d * 19, -17 * Math.sqrt(1.04), 5.25);
      await waitForControls(page);
      await page.touchscreen.tap(point.x, point.y);
      await step(page);
    }
    await expect(stack(page)).toContainText("Code 4123 · Entry ····");
  });
});
