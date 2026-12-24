import { expect, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { inspection, lowerControls } from "../lib/practice/flight/interior/inspection";
import { cabinPoint, scan, setCabinCamera, viewport, type Body } from "../lib/practice/flight/projection";
import type { CockpitCommand } from "../app/practice/flight/cockpit/model";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";
import { waitForControls } from "./flight-fixture/seat/ready";

test.describe.configure({ timeout: 120_000 });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const canvas = (page: Page) => page.locator("canvas");
const capture = (page: Page, file: string) => page.screenshot({ path: test.info().outputPath(file + ".png") });
const strip = (page: Page) => page.getByRole("region", { name: "Reach controls" });
const actions = async (page: Page) => JSON.parse((await page.locator("[data-commands]").getAttribute("data-commands"))!) as CockpitCommand[];
const value = (page: Page) => strip(page).locator("[data-setting]");
const commands = async (page: Page) => (await actions(page)).flatMap(c => c.kind === "control" ? c.frame.actions : []);
const step = async (page: Page, ms = 64) => {
  await page.clock.runFor(ms);
  await page.clock.runFor(32);
};
async function mount(page: Page, preset = "Cold") {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await mountFlight(page, "tests/flight-fixture/reach.tsx");
  await button(page, preset).click();
  await button(page, "Enter simulation").press("Enter");
  await expect(page.locator("details p").first()).toContainText("is level", { timeout: 30_000 });
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
  await button(page, "Resume").press("Enter");
  await step(page);
}

type Group = (typeof lowerControls)[number]["id"];
async function inspect(page: Page, name: string) {
  await strip(page).getByRole("group", { name: "Look at controls" }).getByRole("button", { name, exact: true }).click();
  await step(page);
  await expect(button(page, "Fit")).toBeVisible();
  await waitForControls(page);
}

// Pick by physical positions from flight-deck.md, never by querying the mesh,
// extending hit boxes or injecting clicks on the accessible equivalent.
async function lens(page: Page, group: Group, eye = scan.eyeM) {
  const rect = (await canvas(page).boundingBox())!;
  const area = viewport(rect.width, rect.height);
  const detail = inspection(lowerControls.find(g => g.id === group)!, eye, area);
  area.focal = detail.focalPx;
  const camera = new PerspectiveCamera();
  setCabinCamera(camera, detail.look, area);
  return (position: Body) => {
    const p = cabinPoint(position).project(camera);
    return { x: rect.x + area.left + (1 + p.x) * area.width / 2, y: rect.y + area.top + (1 - p.y) * area.height / 2 };
  };
}

const rocker = (right: number, up: boolean, on: boolean): Body => {
  const p = new Vector3(0, up ? 0.006 : -0.006, 0.005).applyAxisAngle(new Vector3(1, 0, 0), (on ? -1 : 1) * Math.PI / 15);
  return [0.525 - p.z, right, 0.99 + p.y];
};

async function rockers(page: Page, source: "keyboard" | "pointer" | "touch") {
  const controls = ["battery", "alternator", "avionics"];
  for (const [i, name] of controls.entries()) {
    if (source === "keyboard") {
      await strip(page).getByRole("group", { name: "Selected hardware" })
        .getByRole("button", { name, exact: false }).press("Enter");
      await strip(page).getByRole("button", { name: "On", exact: true }).press("Space");
    } else {
      await waitForControls(page);
      const point = (await lens(page, "switches"))(rocker([-0.49, -0.43, -0.37][i], true, false));
      if (source === "touch") await page.touchscreen.tap(point.x, point.y);
      else await page.mouse.click(point.x, point.y);
    }
    await step(page);
    expect(await actions(page)).toEqual(controls.slice(0, i + 1).map(control => ({
      kind: "control", frame: { source, actions: [{ kind: "set", control, value: true }] },
    })));
    if (!i) await expect(strip(page)).toContainText("Battery on · Bus 24 V");
    await expect(strip(page).locator("[data-setting]")).toBeInViewport({ ratio: 1 });
    await expect(canvas(page)).toBeInViewport({ ratio: 0.95 });
  }
  await expect(button(page, "Gestures")).toHaveAttribute("aria-pressed", "false");
  if (source !== "keyboard") await waitForControls(page);
}

test("looks down at cold rockers and moves only the chosen switch", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await capture(page, "scan");
  await inspect(page, "Switches");
  await capture(page, "switches");
  const project = await lens(page, "switches");
  const upper = project(rocker(-0.49, true, false));
  const neighbor = project(rocker(-0.43, true, false));
  await page.mouse.move(upper.x, upper.y);
  await page.mouse.down();
  await page.mouse.move(neighbor.x, neighbor.y);
  await page.mouse.up();
  await step(page);
  expect(await actions(page)).toEqual([]);
  await rockers(page, "pointer");
  await capture(page, "power");
  await button(page, "Lean").click();
  await step(page, 256);
  await waitForControls(page);
  await expect(value(page)).toContainText("Avionics on");
  await capture(page, "key-lean-powered");
});

test("a delayed switch view declines the gesture once and clears the notice when ready", async ({ page }) => {
  await mount(page);
  const view = canvas(page);
  await view.evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext("webgl2")!;
    gl.clientWaitSync = () => gl.TIMEOUT_EXPIRED;
  });
  await button(page, "Switches").click();
  await step(page);
  await expect(view).toHaveAttribute("aria-busy", "true");
  const cue = page.getByText("Updating view…", { exact: true });
  await expect(cue).toBeVisible();
  const point = (await lens(page, "switches"))(rocker(-.49, true, false));
  await page.mouse.click(point.x, point.y);
  await step(page);
  await expect(strip(page)).toContainText("View changing.");
  expect(await actions(page)).toEqual([]);
  await capture(page, "waiting");
  await view.evaluate((canvas: HTMLCanvasElement) => {
    Reflect.deleteProperty(canvas.getContext("webgl2")!, "clientWaitSync");
  });
  await waitForControls(page);
  await expect(cue).toBeHidden();
  await expect(strip(page)).not.toContainText("View changing.");
  expect(await actions(page)).toEqual([]);
  await page.mouse.click(point.x, point.y);
  await step(page);
  expect(await commands(page)).toEqual([{ kind: "set", control: "battery", value: true }]);
});

test("operates the same three switches by keyboard without hints", async ({ page }) => {
  await mount(page);
  await strip(page).getByRole("button", { name: "Switches" }).press("Enter");
  await step(page);
  await rockers(page, "keyboard");
});

test("a lean keeps the paused inspection separate from the pilot’s original seat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page, "Ready");
  await button(page, "Pause").press("Enter");
  const timer = page.getByRole("timer");
  const stopped = await timer.innerText();
  const view = canvas(page);
  const description = page.locator("details p").first();
  await view.press("Shift+ArrowRight");
  await view.press("PageUp");
  await view.press("ArrowLeft");
  await inspect(page, "Floor");
  await button(page, "Detail").press("Enter");
  await view.press("ArrowLeft");
  await step(page);
  await waitForControls(page);
  const upright = await view.screenshot();
  await button(page, "Lean").press("Enter");
  await step(page, 256);
  await waitForControls(page);
  await expect(button(page, "Sit back")).toBeFocused();
  await capture(page, "floor-lean");
  await view.focus();
  expect((await view.screenshot()).equals(upright)).toBe(false);
  await button(page, "Sit back").press("Space");
  await step(page, 256);
  await waitForControls(page);
  await expect(button(page, "Lean")).toBeFocused();
  await view.focus();
  expect((await view.screenshot()).equals(upright)).toBe(true);

  await button(page, "Lean").press("Enter");
  await step(page, 32);
  await page.keyboard.press("Escape");
  await step(page, 1040);
  await waitForControls(page);
  await expect(view).toBeFocused();
  await expect(description).toContainText("5° left, 26° down");
  await expect(timer).toHaveText(stopped);
  await button(page, "Text view").press("Enter");
  await button(page, "Seated view").press("Enter");
  await button(page, "Seat").click();
  await expect(page.getByRole("slider", { name: "Left / right" })).toHaveValue("-270");
  await expect(page.getByRole("slider", { name: "Fore / aft" })).toHaveValue("10");
  await inspect(page, "Pedals");
  await button(page, "Lean").press("Enter");
  await step(page, 32);
  await button(page, "Resume").press("Enter");
  await step(page, 256);
  await waitForControls(page);
  await expect(description).toContainText("Ahead, 66.1° down");
  await inspect(page, "Engine");
  await expect(button(page, "Sit back")).toHaveCount(0);
  await expect(button(page, "Lean")).toHaveCount(0);
  await expect(description).toContainText("26.6° right");
  await inspect(page, "Switches");
  const down = (await lens(page, "switches", [0.01, -0.27, 1.70]))(rocker(-0.49, false, true));
  await button(page, "Lean").press("Enter");
  // The old rocker is still on screen before the first animation frame.
  await page.mouse.click(down.x, down.y);
  await expect(strip(page)).toContainText("View changing");
  await view.press("Home");
  await step(page);
  await waitForControls(page);
  await expect(strip(page)).not.toContainText("View changing");
  await expect(description).toContainText("Ahead, 26° down");
  await expect(page.getByRole("slider", { name: "Left / right" })).toHaveValue("-280");
  expect(await actions(page)).toEqual([]);
});

test.describe("One hand on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 600 } });
  test("leans past the shaft by touch with reduced motion and keeps the setting", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mount(page);
    await inspect(page, "Switches");
    const hidden = (await lens(page, "switches"))([0.515, -0.28, 0.99]);
    await page.touchscreen.tap(hidden.x, hidden.y);
    await step(page);
    await expect(strip(page)).toContainText("Fixed part.");
    await capture(page, "key-obstructed-320");
    await button(page, "Lean").tap();
    // No animation frame has elapsed. Reduced motion goes straight to
    // the bearing from the shifted eye to the switch panel center.
    await expect(page.locator("details p").first()).toContainText("26.3° left, 51.4° down");
    await step(page, 16);
    await waitForControls(page);
    await expect(strip(page)).not.toContainText("Fixed part.");
    await expect(button(page, "Sit back")).toBeInViewport({ ratio: 1 });
    await expect(canvas(page)).toBeInViewport({ ratio: 0.95 });
    await capture(page, "key-lean-320");
    const key = (await lens(page, "switches", [0.06, -0.15, 1.64]))([0.487, -0.274, 0.984]);
    await page.touchscreen.tap(key.x, key.y);
    await step(page);
    await expect(value(page)).toContainText("Key OFF");
    await expect(button(page, "Run")).toBeInViewport({ ratio: 0.99 });
    expect(await actions(page)).toEqual([]);
    await button(page, "Run").tap();
    await step(page);
    await expect(value(page)).toContainText("Key RUN");
    await button(page, "Sit back").tap();
    await step(page);
    await waitForControls(page);
    await expect(value(page)).toContainText("Key RUN");
    await page.addStyleTag({ content: "html {font-size: 200% !important}" });
    await button(page, "Lean").tap();
    await step(page);
    await waitForControls(page);
    const tools = page.getByRole("group", { name: "Inspection", exact: true });
    expect(await tools.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await strip(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await capture(page, "key-enlarged-320");
    await button(page, "Sit back").tap();
    await button(page, "← Return").tap();
    expect(await commands(page)).toEqual([{ kind: "set", control: "ignition", value: "run" }]);
  });

  for (const width of [320, 568]) {
    test(`touches three neighboring rockers exactly once at ${width}`, async ({ page }) => {
      if (width === 568) await page.setViewportSize({ width, height: 300 });
      await mount(page);
      await capture(page, "scan-" + width);
      await inspect(page, "Switches");
      await capture(page, "switches-" + width);
      await rockers(page, "touch");
      await capture(page, "power-" + width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
  }
});

test("captures the throttle without changing it, then pushes through a full stroke off canvas", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await inspect(page, "Engine");
  const project = await lens(page, "levers");
  const idle = project([0.4325, -0.08, 0.99]);
  const full = project([0.5125, -0.08, 0.99]);
  await page.mouse.move(idle.x, idle.y);
  await page.mouse.down();
  await step(page);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.up();
  await expect(button(page, "Resume")).toBeVisible();
  await expect(value(page)).toContainText("Throttle 0% · 0 rpm");
  expect(await commands(page)).toEqual([]);
  await button(page, "Resume").press("Enter");
  await step(page);
  await page.mouse.move(idle.x, idle.y);
  await page.mouse.down();
  // One complete gesture can precede the next 50 ms sample.
  await page.mouse.move(full.x, full.y);
  // Keep pushing along the projected stem, across the edge of the view.
  await page.mouse.move(idle.x + (30 - idle.y) * (full.x - idle.x) / (full.y - idle.y), 30);
  await page.mouse.up();
  await step(page);
  await expect(value(page)).toContainText("Throttle 100% · 0 rpm");
  await expect(page.getByRole("slider", { name: "Throttle" })).toHaveAttribute("aria-valuetext", "100%");
  const trail = await commands(page);
  expect(trail.length).toBeGreaterThan(0);
  expect(trail.every(a => a.kind === "set" && a.control === "throttle" && a.value > 0.97)).toBe(true);
  await capture(page, "engine");
});

async function lean(page: Page) {
  await button(page, "Pause").press("Enter");
  await button(page, "Seat").click();
  await page.getByRole("slider", { name: "Fore / aft" }).press("End");
  await page.getByRole("slider", { name: "Left / right" }).press("End");
  await page.getByRole("slider", { name: "Height" }).press("Home");
  await button(page, "Seat").click();
  await button(page, "Resume").press("Enter");
  await step(page);
}

type Point = { x: number; y: number };
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return {
    touch: (type: "touchStart" | "touchMove" | "touchCancel" | "touchEnd", ...points: Point[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, id) => ({ ...p, id })) }),
    detach: () => cdp.detach(),
  };
}

test.describe("Reaching with two hands", () => {
  test.use({ hasTouch: true, viewport: { width: 1280, height: 832 }, reducedMotion: "reduce" });
  test("respects the shaft, follows the key after a lean, then releases on cancellation", async ({ page }) => {
    await mount(page);
    await inspect(page, "Switches");
    const first = await lens(page, "switches");
    const hidden = first([0.515, -0.28, 0.99]);
    await page.touchscreen.tap(hidden.x, hidden.y);
    await step(page);
    await expect(strip(page)).toContainText("Fixed part.");
    expect(await commands(page)).toEqual([]);
    const upper = first(rocker(-0.49, true, false));
    await page.touchscreen.tap(upper.x, upper.y);
    await step(page);
    await expect(value(page)).toContainText("Battery on");
    await button(page, "← Return").click();
    await lean(page);
    await inspect(page, "Switches");
    const key = await lens(page, "switches", [0.09, -0.15, 1.62]);
    // The near end of the key is visible even where the shaft covers the stripe.
    const off = key([0.487, -0.274, 0.984]);
    const run = key([0.487, -0.28, 0.9815]);
    const start = key([0.487, -0.286, 0.984]);
    const stripe = key([0.4865, -0.274, 0.996]);
    const { touch, detach } = await fingers(page);
    await capture(page, "lean");
    await touch("touchStart", off);
    await touch("touchMove", run);
    await step(page);
    await expect(value(page)).toContainText("Key RUN · 0 rpm");
    await touch("touchMove", start);
    await step(page);
    await expect(value(page)).toHaveText(/Key START · [1-9]\d* rpm/);
    await waitForControls(page);
    await capture(page, "start");
    await touch("touchStart", start, stripe);
    await step(page);
    await expect(strip(page)).toContainText("Key held at Start");
    await touch("touchCancel");
    await expect(button(page, "Resume")).toBeVisible();
    await expect(value(page)).toContainText("Key RUN");
    await button(page, "Resume").press("Enter");
    await step(page);
    await expect(value(page)).toContainText("Key RUN");
    expect(await commands(page)).toEqual([
      { kind: "set", control: "battery", value: true },
      { kind: "set", control: "ignition", value: "run" },
      { kind: "hold", control: "start", value: 1 },
    ]);
    await detach();
  });

  test("can hold rudder and brake independently but cannot turn a pan into a switch press", async ({ page }) => {
    await mount(page);
    await inspect(page, "Pedals");
    await button(page, "Lean").tap();
    await step(page);
    await waitForControls(page);
    const eye: Body = [0.09, -0.28, 1.70];
    const pedals = await lens(page, "pedals", eye);
    const left = pedals([0.54, -0.39, 0.66]);
    const toe = pedals([0.54, -0.17, 0.70]);
    const rect = (await canvas(page).boundingBox())!;
    const space = { x: rect.x + 45, y: rect.y + 55 };
    const slide = { x: space.x + 105, y: space.y + 12 };
    const description = page.locator("details p").first();
    const before = await description.textContent();
    const { touch, detach } = await fingers(page);
    await capture(page, "pedals");
    await touch("touchStart", left);
    await touch("touchStart", left, toe);
    await step(page);
    await expect(value(page)).toHaveText("Left · Brake 15°");
    await button(page, "Sit back").click();
    await step(page);
    await expect(button(page, "Sit back")).toBeVisible();
    await expect(value(page)).toHaveText("Left · Brake 15°");
    const leftKey = (await button(page, "Rudder left").boundingBox())!;
    const rightKey = (await button(page, "Rudder right").boundingBox())!;
    expect(leftKey.y).toBeCloseTo(rightKey.y);
    await waitForControls(page);
    await capture(page, "braking");
    await touch("touchStart", left, toe, space);
    await touch("touchMove", left, toe, slide);
    await step(page);
    expect(await description.textContent()).toBe(before);
    await touch("touchEnd");
    await step(page);
    await expect(value(page)).toHaveText("Centered · Brake 0°");
    const expected = await commands(page);
    expect(expected.slice(0, 2)).toEqual([
      { kind: "hold", control: "rudder", value: -1 }, { kind: "hold", control: "brake", value: 1 },
    ]);
    expect(expected.slice(2)).toHaveLength(2);
    expect(expected.slice(2)).toEqual(expect.arrayContaining([
      { kind: "release", control: "rudder" }, { kind: "release", control: "brake" },
    ]));
    await inspect(page, "Switches");
    await expect(description).toContainText("10.8° left");
    const upper = (await lens(page, "switches"))(rocker(-0.49, true, false));
    const initial = await description.textContent();
    await touch("touchStart", space);
    await touch("touchStart", space, upper);
    await touch("touchMove", slide, upper);
    await touch("touchEnd");
    await step(page);
    expect(await description.textContent()).not.toBe(initial);
    expect(await commands(page)).toEqual(expected);
    await detach();
  });
});

test("returns the yoke to the pilot, resists camera keys and yields to typing", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page, "Ready");
  await inspect(page, "Yoke");
  await button(page, "Assist yoke").focus();
  await page.keyboard.down("Enter");
  await step(page);
  // An auto-repeat after the switch of owner must not take the yoke back.
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await step(page);
  await expect(button(page, "Take yoke")).toBeFocused();
  await waitForControls(page);
  const point = (await lens(page, "wheel"))([0.316, -0.145, 1.105]);
  await page.mouse.click(point.x, point.y);
  await step(page);
  await expect(strip(page)).toContainText("Yoke held by assist");
  await expect(strip(page).getByRole("group", { name: "Yoke actions" }).getByRole("button")).toBeDisabled();
  expect(await actions(page)).toEqual([{ kind: "handoff", yoke: "assist" }]);
  await button(page, "Take yoke").press("Enter");
  await step(page);
  await waitForControls(page);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 140, point.y + 140);
  await page.keyboard.press("Home");
  await step(page);
  await expect(value(page)).toHaveText("Pull 60 mm · Right 90°");
  await expect(button(page, "Fit")).toBeVisible();
  await capture(page, "pull");
  // Tab remains available. Moving focus while holding interrupts the grip.
  await page.keyboard.press("Tab");
  await expect(button(page, "Resume")).toBeVisible();
  await page.mouse.up();
  await expect(value(page)).toHaveText("Centered · 0°");
  await button(page, "Resume").press("Enter");
  await step(page);
  await expect(value(page)).toHaveText("Centered · 0°");
  await waitForControls(page);
  const orientation = page.locator("details p").first();
  const facing = await orientation.textContent();
  await strip(page).getByRole("group", { name: "Yoke actions" }).getByRole("button").focus();
  await page.keyboard.down("q");
  await step(page);
  await expect(orientation).toContainText("75° left, level.");
  await page.keyboard.up("q");
  await step(page);
  await waitForControls(page);
  expect(await orientation.textContent()).toBe(facing);
  const trail = await actions(page);
  expect(trail[1]).toEqual({ kind: "handoff", yoke: "pilot" });
  await button(page, "Type a note").press("Enter");
  const input = page.getByRole("textbox", { name: "Note" });
  await input.pressSequentially("brake q e");
  await expect(input).toHaveValue("brake q e");
  await button(page, "Discard note").press("Enter");
  await button(page, "Resume").press("Enter");
  await step(page);
  expect(await actions(page)).toEqual(trail);
});

async function loseGraphics(page: Page) {
  await canvas(page).evaluate((node: HTMLCanvasElement) => new Promise<void>(resolve => {
    node.addEventListener("webglcontextlost", () => resolve(), { once: true });
    node.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
  }));
  await step(page);
  await expect(button(page, "Retry 3D")).toBeVisible();
}

test("graphics recovery follows a lean but never takes focus from a draft", async ({ page }) => {
  await mount(page);
  await inspect(page, "Switches");
  await button(page, "Lean").press("Enter");
  await step(page, 16);
  await expect(button(page, "Sit back")).toBeFocused();
  await loseGraphics(page);
  await expect(button(page, "Retry 3D")).toBeFocused();
  await button(page, "Retry 3D").press("Enter");
  await step(page, 256);
  await waitForControls(page);
  await expect(canvas(page)).toBeFocused();
  await expect(button(page, "Sit back")).toBeVisible();
  await button(page, "Type a note").press("Enter");
  const note = page.getByRole("textbox", { name: "Note" });
  await note.fill("Check after the call");
  await loseGraphics(page);
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("Check after the call");
  expect(await actions(page)).toEqual([]);
});

test("preserves the real switches after losing the 3D view during a held key", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await mount(page, "Ready");
  await inspect(page, "Switches");
  await button(page, "Ignition").press("Enter");
  await button(page, "Hold Start").focus();
  await page.keyboard.down("Space");
  await step(page, 128);
  // A running engine cannot be driven by the starter.
  await expect(value(page)).toHaveText("Key START · 750 rpm");
  await loseGraphics(page);
  await expect(page.getByText("3D view unavailable.", { exact: false })).toBeVisible();
  await expect(button(page, "Resume")).toBeVisible();
  await page.keyboard.up("Space");
  await expect(button(page, "Retry 3D")).toBeFocused();
  await button(page, "Resume").press("Enter");
  await step(page);
  await expect(button(page, "Run")).toHaveAttribute("aria-pressed", "true");
  const panel = page.getByRole("region", { name: "Text panel" });
  await expect(panel).toContainText("Battery on");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await button(page, "Battery").press("Space");
  await step(page);
  await expect(panel).toContainText("Battery off");
  await expect(panel).toContainText("Indication unavailable");
  await expect(button(page, "Avionics")).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.addStyleTag({ content: "html { font-size: 100% }" });
  await button(page, "Retry 3D").press("Enter");
  await step(page);
  await expect(canvas(page)).toBeVisible();
  await button(page, "Battery").press("Enter");
  await expect(value(page)).toHaveText("Battery off · Bus dark");
});

test("keeps a dark flap indication distinct from a moved selector and a powered transition", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mount(page);
  await inspect(page, "Engine");
  const project = await lens(page, "levers");
  const first = project([0.48, 0.105, 0.99]);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const angle of [10, 20]) {
    const target = project([0.48, 0.105, 0.99 - angle * 0.002]);
    await page.mouse.move(target.x, target.y);
    await step(page);
    await expect(value(page)).toHaveText("Selected " + angle + "° · Indication unavailable");
  }
  await page.mouse.up();
  expect(await commands(page)).toEqual([
    { kind: "set", control: "flapsDeg", value: 10 }, { kind: "set", control: "flapsDeg", value: 20 },
  ]);
  await inspect(page, "Switches");
  await button(page, "On").press("Space");
  await step(page);
  await inspect(page, "Engine");
  await button(page, "Flap selector").press("Enter");
  await expect(value(page)).toHaveText("Selected 20° · Indication unavailable");
  await step(page, 1000);
  await expect(value(page)).toHaveText(/Selected 20° · Indicated [1-9]°/);
  await capture(page, "flaps");
});
