import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function start(page: Page, phase: string, fromMemory = false) {
  await page.clock.install();
  await page.route(/\/api\/|liveatc\.net/, (route) => route.fulfill({ status: 503 }));
  await page.goto("/practice/ksql");
  await page.getByLabel("Start at").selectOption(phase);
  if (fromMemory) await button(page, "From memory").click();
  await page.getByRole("checkbox", { name: "Five-minute drill" }).check();
  await button(page, "Start drill").click();
  await expect(page.getByRole("timer")).toHaveText("5:00");
}

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("keep the response and focus at zero and offer untimed review from the debrief", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await start(page, "Circuit 2", true);
  await expect(page.getByRole("heading", { name: "Traffic ahead" })).toBeVisible();
  await expect(button(page, "Show hint")).toHaveCount(0);
  await button(page, "Mark for review").click();
  const response = page.getByLabel("Your response");
  await response.fill("My practice call");
  await page.clock.fastForward(300_000);
  await expect(page.getByRole("timer")).toHaveText("0:00");
  await expect(page.getByRole("status")).toContainText("Finish this decision");
  await expect(response).toBeFocused();
  await expect(response).toHaveValue("My practice call");
  await expect(page.getByLabel("Jump to step")).toBeDisabled();
  await expect(button(page, "End drill")).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await response.fill("My revised call");
  await button(page, "Compare call").click();
  await expect(response).toHaveValue("My revised call");
  await button(page, "Finish drill").click();
  await expect(page.getByText(/Started at Circuit 2 · 1 decision reviewed/)).toBeVisible();
  await page.getByRole("button", { name: /Try from memory/ }).click();
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(page.getByLabel("Jump to step")).toBeEnabled();
  await expect(button(page, "From memory")).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Five-minute drill" })).not.toBeChecked();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("sector.practice.")))).toEqual([]);
});

test.describe("Touch drill", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("draw all eight compass directions by touch and keyboard at double text size", async ({ page }) => {
    await start(page, "Rejoin");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const directions = page.getByRole("button", { name: /^Draw / });
    await expect(directions).toHaveCount(8);
    const sizes = await directions.evaluateAll(items => items.map(item => {
      const { width, height } = item.getBoundingClientRect();
      return Math.min(width, height);
    }));
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
    const map = page.getByRole("img", { name: /Draw from/ });
    const stroke = map.locator("polyline").first();
    for (const name of ["west", "northwest", "north", "northeast", "east", "southeast", "south", "southwest"]) {
      const target = button(page, "Draw " + name);
      const dx = name.includes("west") ? -1 : name.includes("east") ? 1 : 0;
      const dy = name.includes("north") ? -1 : name.includes("south") ? 1 : 0;
      const clear = button(page, "Clear");
      const center = await clear.boundingBox();
      const box = await target.boundingBox();
      expect(Math.sign(box!.x - center!.x)).toBe(dx);
      expect(Math.sign(box!.y - center!.y)).toBe(dy);
      if (name === "northwest" || name === "southeast") await target.press("Enter");
      else await target.tap();
      const [x, y, endX, endY] = (await stroke.getAttribute("points"))!.split(/[ ,]/).map(Number);
      expect([Math.sign(endX - x), Math.sign(endY - y)]).toEqual([dx, dy]);
    }
    await page.setViewportSize({ width: 568, height: 300 });
    const compass = page.getByRole("group", { name: "Sketch direction" });
    await compass.evaluate(element => element.scrollIntoView({ block: "center" }));
    await expect(compass).toBeInViewport({ ratio: 0.98 });
    await expect(map).toBeInViewport({ ratio: 0.98 });
    await button(page, "Clear").tap();
    await expect(button(page, "Review answer")).toBeDisabled();
  });

  test("keep a large-text response readable while typing, at zero and through retry", async ({ page }) => {
    await start(page, "Circuit 2");
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const response = page.getByLabel("Your response");
    await response.tap();
    await page.setViewportSize({ width: 320, height: 380 });
    await page.keyboard.type("Piper in sight, full stop.");
    // The center used to remain visible even with only 8 px of text showing.
    const visible = { ratio: 0.98 };
    await expect(response).toBeInViewport(visible);
    await expect(button(page, "Pause timer")).toBeInViewport(visible);
    await page.setViewportSize({ width: 320, height: 320 });
    await expect(response).toBeInViewport(visible);
    await page.clock.fastForward(301_000);
    await expect(page.getByRole("timer")).toHaveText("0:00");
    await expect(page.getByText("Simulation", { exact: true })).toBeInViewport(visible);
    await expect(button(page, "End drill")).toBeInViewport(visible);
    await expect(response).toBeFocused();
    await expect(response).toBeInViewport(visible);
    await expect(response).toHaveValue("Piper in sight, full stop.");
    await button(page, "Compare call").tap();
    await expect(page.getByRole("heading", { name: "One possible call" })).toBeInViewport(visible);
    await button(page, "Try again").tap();
    await expect(response).toHaveValue("");
    await response.tap();
    await expect(response).toBeInViewport(visible);
  });
});

test("pause hidden time, retain manual pause across visibility and count only active time between steps", async ({ page }) => {
  await start(page, "Taxi");
  await page.clock.fastForward(20_000);
  await setHidden(page, true);
  await page.clock.fastForward(360_000);
  const timer = page.getByRole("timer");
  await expect(timer).toHaveText(/^4:3[89]$|^4:40$/);
  await setHidden(page, false);
  await button(page, "Pause timer").click();
  await expect(button(page, "Resume timer")).toBeVisible();
  const paused = await timer.innerText();
  await setHidden(page, true);
  await setHidden(page, false);
  await page.clock.fastForward(360_000);
  await expect(timer).toHaveText(paused);
  await button(page, "Resume timer").click();
  await button(page, "Show hint").click();
  await button(page, "Toe brakes").click();
  await button(page, "Review answer").click();
  await button(page, "Continue").click();
  await expect(page.getByRole("heading", { name: "First contact" })).toBeVisible();
  await page.clock.fastForward(260_000);
  await expect(timer).toHaveText(/^0:[12]\d$/);
  await button(page, "Compare call").click();
  await expect(button(page, "Continue")).toBeVisible();
  await page.clock.fastForward(20_000);
  await expect(button(page, "Finish drill")).toBeVisible();
  await button(page, "End drill").click();
  await expect(page.getByText(/Started at Taxi · 2 decisions reviewed/)).toBeVisible();
});

test("keep a sketch at expiry and support early exit and a fresh drill at shutdown", async ({ page }) => {
  await start(page, "Rejoin");
  await button(page, "Draw northeast").click();
  await page.clock.fastForward(301_000);
  await expect(button(page, "Review answer")).toBeEnabled();
  await button(page, "Review answer").click();
  await expect(page.getByText(/Dashed ·/)).toBeVisible();
  await button(page, "Finish drill").click();
  await button(page, "Set up another practice").click();
  await page.getByLabel("Start at").selectOption("Shutdown");
  await button(page, "Start drill").click();
  await expect(page.getByRole("timer")).toHaveText("5:00");
  await expect(page.getByRole("heading", { name: "Back at the ramp" })).toBeVisible();
  await button(page, "End drill").click();
  await expect(page.getByText(/Started at Shutdown · 0 decisions reviewed/)).toBeVisible();
  await button(page, "Set up another practice").click();
  await button(page, "Start drill").click();
  await button(page, "Review answer").click();
  await button(page, "Finish drill").click();
  await expect(page.getByText(/Started at Shutdown · 1 decision reviewed/)).toBeVisible();
});
