import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const entry = "tests/flight-fixture/interior.tsx";
const view = (page: Page) => page.locator("canvas");
const ready = (page: Page) => expect(view(page)).toHaveAttribute("aria-busy", "false", { timeout: 15_000 });
const description = (page: Page) => page.locator("details p").first();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const indication = (page: Page) => page.locator('p[aria-live="polite"]');
const condition = (page: Page, name: string) => page.getByRole("combobox", { name: "Condition" }).selectOption(name);
const instrument = (page: Page, id: string) => page.getByRole("combobox", { name: "Instrument" }).selectOption(id);
const textPanel = (page: Page) => page.getByRole("region", { name: "Text panel" });
test.describe.configure({ timeout: 60_000 });

test("reads the same fixed gauges in bank, keeps the current pose and restores gaze and focus", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mountFlight(page, entry);
  await ready(page);
  await expect(description(page)).toContainText("is level");
  await expect(view(page)).toHaveCSS("height", "720px");
  await view(page).click({ position: { x: 640, y: 380 } });
  const back = button(page, "← Return");
  await expect(back).toBeFocused();
  await expect(indication(page)).toContainText("Attitude · 4.8° nose up, wings level");
  await condition(page, "Bank");
  await expect(indication(page)).toContainText("20.0° right bank");
  await back.press("Escape");
  await expect(view(page)).toBeFocused();
  await expect(description(page)).toContainText("rises to the right");
  await expect(description(page)).toContainText("Ahead, 26° down");
  await ready(page);
  await view(page).click({ position: { x: 640, y: 380 } });
  await expect(indication(page)).toContainText("20.0° right bank");
  await back.click();
  await expect(description(page)).toContainText("Ahead, 26° down");
  await view(page).press("Shift+ArrowRight");
  await view(page).press("PageUp");
  await button(page, "Left").click();
  await instrument(page, "heading");
  await button(page, "Inspect").press("Enter");
  await expect(indication(page)).toContainText("357° magnetic");
  await back.press("Enter");
  await expect(button(page, "Inspect")).toBeFocused();
  await expect(description(page)).toContainText("75° left, level");
  await button(page, "Seat").click();
  await expect(page.getByRole("slider", { name: "Left / right" })).toHaveValue("-270");
  await expect(page.getByRole("slider", { name: "Fore / aft" })).toHaveValue("10");
  await button(page, "Reset seat and view").click();
  await expect(description(page)).toContainText("Ahead, 26° down");
});

test("a drag returning to its starting pixel never inspects and an opaque grip stays solid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 832 });
  await mountFlight(page, entry);
  await expect(description(page)).toContainText("Ahead, 26° down");
  await ready(page);
  const box = (await view(page).boundingBox())!;
  await page.mouse.move(box.x + 640, box.y + 380);
  await page.mouse.down();
  await page.mouse.move(box.x + 480, box.y + 380);
  await expect(description(page)).toContainText("right");
  await page.mouse.move(box.x + 640, box.y + 380);
  await page.mouse.up();
  await expect(description(page)).toContainText("Ahead, 26° down");
  await ready(page);
  await view(page).click({ position: { x: 509, y: 682 } });
  await expect(button(page, "← Return")).toHaveCount(0);
  await view(page).click({ position: { x: 871, y: 395 } });
  await expect(indication(page)).toContainText("COM 1 121.700 active");
  await condition(page, "Cold");
  await expect(indication(page)).toContainText("Dark");
  await expect(indication(page)).not.toContainText("121.700");
  await condition(page, "Ceiling");
  await expect(description(page)).toContainText("No outside view");
  await expect(view(page)).toBeVisible();
  await expect(indication(page)).toContainText("COM 1 122.450 active");
});

test("lower inspection shows physical positions through power and pose changes", async ({ page }) => {
  await mountFlight(page, entry);
  await condition(page, "Cold");
  await instrument(page, "switches");
  await button(page, "Inspect").click();
  await expect(indication(page)).toContainText("Battery off");
  await expect(indication(page)).toContainText("Ignition off");
  await condition(page, "Ready");
  await expect(indication(page)).toContainText("Ignition run");
  await button(page, "← Return").click();
  await instrument(page, "wheel");
  await condition(page, "Yoke");
  await button(page, "Inspect").click();
  await expect(indication(page)).toContainText("100% push · roll 100% right");
  await button(page, "← Return").click();
  await condition(page, "Approach");
  await instrument(page, "pedestal");
  await button(page, "Inspect").click();
  await expect(indication(page)).toContainText("Trim 27% nose up · Fuel valve open");
});

test.describe("small screen", () => {
  test.use({ viewport: { width: 320, height: 672 }, hasTouch: true, reducedMotion: "reduce" });
  test("inspects by touch, rotates, survives graphics loss and retries on the same instrument", async ({ page }) => {
    await mountFlight(page, entry);
    await expect(description(page)).toContainText("Ahead, 26° down");
    await ready(page);
    await expect(view(page)).toHaveCSS("height", "480px");
    await view(page).tap({ position: { x: 275, y: 257 } });
    await expect(indication(page)).toContainText("121.700 active");
    for (const name of ["Fit", "Detail", "← Return"]) {
      const box = (await button(page, name).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    await button(page, "Fit").tap();
    await button(page, "Detail").tap();
    await page.setViewportSize({ width: 568, height: 320 });
    await expect.poll(() => view(page).evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBe(568);
    await view(page).evaluate((canvas: HTMLCanvasElement) => {
      canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
    });
    await expect(page.getByRole("status")).toContainText("3D view unavailable");
    await expect(page.getByRole("status")).toContainText("lost its graphics context");
    await expect(textPanel(page)).toContainText("121.700 active");
    await condition(page, "Cruise");
    await expect(textPanel(page)).toContainText("122.450 active");
    await button(page, "Retry 3D").tap();
    await expect(indication(page)).toContainText("122.450 active");
    await button(page, "← Return").tap();
    await expect(description(page)).toContainText("Ahead, 26° down");
    await button(page, "Text view").tap();
    await condition(page, "Yoke");
    await expect(textPanel(page)).toContainText("100% push · roll 100% right");
    await button(page, "Seated view").tap();
    await expect(description(page)).toContainText("Ahead, 26° down");
    const canvas = await page.waitForSelector("canvas");
    await button(page, "Remove").tap();
    await expect.poll(() => canvas.evaluate(el => el.getContext("webgl2")!.isContextLost())).toBe(true);
  });
  test("no graphics at 200% text keeps cold and powered indications separate from controls", async ({ page }) => {
    await page.addInitScript(() => {
      const prototype = HTMLCanvasElement.prototype;
      prototype.getContext = new Proxy(prototype.getContext, {
        apply(target, self, args) {
          return args[0] === "webgl2" ? null : Reflect.apply(target, self, args);
        },
      });
    });
    await mountFlight(page, entry);
    await page.addStyleTag({ content: "html {font-size:200%}" });
    await expect(page.getByRole("status")).toContainText("3D view unavailable");
    await expect(page.getByRole("status")).toContainText("WebGL 2 could not start");
    await condition(page, "Cold");
    await expect(textPanel(page)).toContainText("Indication unavailable");
    await expect(textPanel(page)).toContainText("Battery off");
    await expect(textPanel(page)).not.toContainText("active,");
    await condition(page, "Cruise");
    await expect(textPanel(page)).toContainText("3000 ft MSL");
    await expect(textPanel(page)).toContainText("122.450 active");
    await expect(textPanel(page)).toContainText("Battery on");
    expect(await page.locator("main").evaluate(main => main.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("a rejected framebuffer explains the fallback without losing the panel", async ({ page }) => {
    await page.addInitScript(() => {
      WebGL2RenderingContext.prototype.checkFramebufferStatus = function () {
        return this.FRAMEBUFFER_INCOMPLETE_ATTACHMENT;
      };
    });
    await mountFlight(page, entry);
    await expect(page.getByRole("status")).toContainText("The graphics buffer could not be created.");
    await expect(textPanel(page)).toContainText("121.700 active");
    await expect(view(page)).not.toHaveAttribute("aria-busy", "true");
  });
});

test("physical cards and pointers follow indications and every material is released once", async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/interior/measure.ts");
  const result = JSON.parse(await page.locator("#fixture").innerText());
  // Angles in the panel frame. The card rotates opposite a right turn.
  expect(result.off).toEqual({
    knots: null, hundreds: -36, thousands: -3.6, horizon: null, vertical: 90, heading: null, compass: 87,
  });
  expect(result.turning).toEqual({
    knots: -68.68, hundreds: -1170, thousands: -117, horizon: 20, vertical: 165, heading: 357, compass: 357,
  });
  expect(result.outside).toMatchObject({ knots: null, vertical: null });
  expect(result.tracked).toBeGreaterThan(0);
  expect(result.releasedOnce).toBe(true);
  expect(result.children).toBe(0);
});

test("the settled ramp skips redundant 3D draws and still responds to control travel and resize", async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/interior/idle.ts");
  const root = page.locator("#fixture");
  await expect(root).toContainText("resized", { timeout: 30000 });
  const { initial, idle, moved, resized } = JSON.parse(await root.innerText());
  expect(initial).toBeGreaterThan(0);
  expect(idle).toBe(initial);
  expect(moved).toBe(idle + 1);
  expect(resized).toBeGreaterThan(moved);
});

test("released glances, controls and hidden draws never replace a restored view", async ({ page }) => {
  await mountFlight(page, "tests/flight-fixture/interior/glance.ts");
  const root = page.locator("#fixture");
  await expect(root).toContainText("released", { timeout: 30_000 });
  expect(JSON.parse(await root.innerText())).toEqual({
    first: false, during: true, after: 1, restored: 1, moving: true, returned: 1, resize: true,
    hidden: true, resuming: true, resumed: 1, released: true,
  });
});

test("a moving yoke and traffic require the right picture before a pick or sighting", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await mountFlight(page, "tests/flight-fixture/interior/assisted.ts");
  const root = page.locator("#fixture");
  await expect(root).toContainText("recovered", { timeout: 30_000 });
  expect(JSON.parse(await root.innerText())).toEqual({
    initial: true, blocked: true, catchingUp: true, recovered: true, steady: true, shown: [375, 376, 380, 381],
  });
});
