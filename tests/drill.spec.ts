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
