import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

const entry = "tests/flight-fixture/outside.tsx";
const position = (page: Page, value: string) => page.getByRole("combobox", { name: "Position" }).selectOption(value);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const view = (page: Page) => page.locator("canvas");
const description = (page: Page) => page.locator("details p").first();

test("left seat, hold, magnification, descriptive review and weather use supplied snapshots", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 864 });
  await mountFlight(page, entry);
  await expect(view(page)).toHaveCSS("opacity", "1");
  await expect(description(page)).toContainText("low, broad building");
  await expect(page.locator("body")).not.toContainText(/Shed|Taxiway C|Hangar/);
  await view(page).press("ArrowLeft");
  await expect(description(page)).toContainText("5° left");
  await view(page).press("Home");
  await expect(description(page)).toContainText("Ahead, level");
  await position(page, "Fork");
  await expect(description(page)).toContainText("yellow sign");
  await expect(description(page)).not.toContainText("Taxiway C");
  await button(page, "Review").click();
  await expect(description(page)).toContainText("Taxiway C");
  await button(page, "Review").click();
  await expect(description(page)).toContainText("yellow sign");
  await expect(page.locator("body")).not.toContainText("Taxiway C");

  await position(page, "Stop");
  await expect(description(page)).toContainText("yellow stripes");
  await view(page).press("ArrowDown");
  await view(page).press("ArrowDown");
  await button(page, "4× magnification").click();
  await expect(description(page)).toContainText("10° down");
  await expect(button(page, "4× magnification")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Recenter").click();
  await expect(button(page, "4× magnification")).toHaveAttribute("aria-pressed", "false");
  await button(page, "Seat").click();
  await view(page).press("Shift+ArrowRight");
  await expect(page.getByRole("slider", { name: "Left / right" })).toHaveValue("-270");
  await view(page).press("PageUp");
  await expect(page.getByRole("slider", { name: "Fore / aft" })).toHaveValue("10");
  await view(page).press("Home");
  await expect(page.getByRole("slider", { name: "Left / right" })).toHaveValue("-280");
  await position(page, "Outbound");
  await button(page, "Change weather").click();
  await expect(page.getByRole("status")).toContainText("No outside view");
  await expect(view(page)).toHaveCSS("opacity", "0");
  await button(page, "Change weather").click();
  await expect(view(page)).toHaveCSS("opacity", "1");
});

test.describe("small screen", () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: "reduce" });
  test("touch glances, resize, context loss and fresh mount", async ({ page }) => {
    await mountFlight(page, entry);
    await expect(view(page)).toHaveCSS("opacity", "1");
    const controls = page.getByRole("group", { name: "Look around" });
    for (const key of await controls.getByRole("button").all()) {
      const rect = (await key.boundingBox())!;
      expect(Math.min(rect.height, rect.width)).toBeGreaterThanOrEqual(44);
      expect(rect.x + rect.width).toBeLessThanOrEqual(320);
    }
    await button(page, "← Left").tap();
    await expect(description(page)).toContainText("75° left");
    await button(page, "Right →").tap();
    await expect(description(page)).toContainText("75° right");
    await button(page, "Recenter").tap();
    await expect(description(page)).toContainText("Ahead, level");
    await page.setViewportSize({ width: 568, height: 320 });
    await expect.poll(() => view(page).evaluate((el: HTMLCanvasElement) => el.width)).toBe(568);
    await view(page).evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext("webgl2")!;
      gl.getExtension("WEBGL_lose_context")!.loseContext();
    });
    await expect(page.getByRole("status")).toContainText("3D view unavailable");
    await button(page, "Remove").tap();
    await expect(view(page)).toHaveCount(0);
    await button(page, "Mount").tap();
    await expect(view(page)).toHaveCSS("opacity", "1");
    await expect(description(page)).toContainText("Ahead, level");
    const canvas = await page.waitForSelector("canvas");
    await button(page, "Remove").tap();
    await expect.poll(() => canvas.evaluate(el => el.getContext("webgl2")!.isContextLost())).toBe(true);
  });
});

test("no WebGL still permits nonvisual exploration without a hidden answer", async ({ page }) => {
  await page.addInitScript(() => {
    const prototype = HTMLCanvasElement.prototype;
    prototype.getContext = new Proxy(prototype.getContext, {
      apply(target, self, args) {
        return args[0] === "webgl2" ? null : Reflect.apply(target, self, args);
      },
    });
  });
  await mountFlight(page, entry);
  await expect(page.getByRole("status")).toContainText("3D view unavailable");
  await position(page, "Fork");
  await expect(description(page)).toContainText("yellow sign");
  await expect(page.locator("body")).not.toContainText("Taxiway C");
  await button(page, "Right →").click();
  await expect(description(page)).toContainText("75° right");
  await expect(description(page)).not.toContainText("yellow sign");

  // The canvas is transparent in text mode. Preserve a visible keyboard
  // focus indicator and let larger fallback text push the controls down.
  await page.setViewportSize({ width: 320, height: 300 });
  await page.addStyleTag({ content: "html{font-size:200%}" });
  await view(page).press("ArrowLeft");
  await expect(description(page)).toContainText("70° right");
  await expect(view(page).locator("..")).toHaveCSS("outline-style", "solid");
  const status = (await page.getByRole("status").boundingBox())!;
  const left = (await button(page, "← Left").boundingBox())!;
  expect(status.y + status.height).toBeLessThanOrEqual(left.y);
});
