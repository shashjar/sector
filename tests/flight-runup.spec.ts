import { expect, type Page } from "@playwright/test";
import { fixtureTest as test } from "./flight-fixture/isolation";
import { mountFlight } from "./flight-fixture/mount";

test.setTimeout(100_000);
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const reading = (page: Page, name: string) => page.getByLabel("Simulation measurements").getByLabel(name, { exact: true });
const capture = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(name + ".png") });
const sheet = (page: Page) => page.getByRole("region", { name: "Run-up checks" });

async function fits(page: Page) {
  await expect(page.getByText("Simulation", { exact: true })).toBeInViewport({ ratio: 1 });
  const overflow = await page.locator("main").evaluate(node => ({
    page: node.scrollWidth - node.clientWidth,
    buttons: [...node.querySelectorAll("button")].filter(b => b.offsetWidth && (
      b.offsetWidth < 44 || b.offsetHeight < 44 || b.scrollWidth > b.clientWidth + 1)).map(b => b.textContent),
  }));
  expect(overflow).toEqual({ page: 0, buttons: [] });
}

test("recover an interrupted engine check, recheck the altered configuration and compare the decision", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await mountFlight(page, "tests/flight-fixture/runup.tsx");
  const press = (name: string) => button(page, name).press("Enter");
  await expect(reading(page, "Engine")).toHaveText("750 rpm");
  await capture(page, "ready");
  await press("Check Parking handle");
  await press("Check Configuration");
  for (const key of ["Push", "Pull", "Roll left", "Roll right", "Left pedal", "Right pedal"]) await press(key);
  await press("Check Pilot inputs");
  await press("50%");
  await expect(page.getByText("Ground call pending")).toBeVisible();
  await expect(reading(page, "Engine")).toHaveText("856 rpm");
  await press("Avionics switch");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByText(/Paused at/)).toBeVisible();
  await expect(page.getByText(/Call pending/)).toBeVisible();
  await press("Resume in steps");
  await press("Avionics switch");
  await press("+2 s");
  await expect(button(page, "Recheck Configuration")).toBeDisabled();
  await capture(page, "pending");
  await press("Defer call");
  await press("Recheck Configuration");
  await expect(sheet(page)).toContainText("Pilot inputs");
  await press("+5 s");
  await expect(reading(page, "Travel")).toHaveText("0.00 m");
  await expect(reading(page, "Engine")).toHaveText("1650 rpm");
  await expect(reading(page, "Oil")).toHaveText("55 psi");
  await press("Check Brake hold");
  await press("Idle");
  await expect(button(page, "Check Back at idle")).toBeDisabled();
  await press("+5 s");
  await press("Check Back at idle");
  await press("Report Area behind");
  await press("Report Briefing");
  await press("Continue study");
  await expect(page.getByText("Bench observations recorded")).toBeVisible();
  await expect(page.getByText(/remain unverified/)).toBeVisible();
  await capture(page, "compared");
  await press("Retry same case");
  await expect(button(page, "Check Parking handle")).toBeEnabled();
  await expect(reading(page, "Engine")).toHaveText("750 rpm");
});

test.describe("small phone", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 680 } });
  test("notice movement, discontinue and retry without losing the pending cue", async ({ page }) => {
    await mountFlight(page, "tests/flight-fixture/runup.tsx");
    const tap = (name: string) => button(page, name).tap();
    await tap("Start interrupted · Full demand selected");
    await expect(reading(page, "Speed")).toHaveText("0.02 m/s");
    await expect(reading(page, "Travel")).toHaveText("<0.01 m");
    await tap("+2 s");
    await expect(reading(page, "Travel")).toHaveText("0.84 m");
    await expect(reading(page, "Speed")).toHaveText("0.82 m/s");
    await fits(page);
    await capture(page, "phone-moving");
    await tap("Pause");
    await expect(page.getByText(/Call pending/)).toBeVisible();
    await tap("Resume in steps");
    await tap("Checks ↓");
    await expect(button(page, "Controls ↑")).toBeInViewport({ ratio: 1 });
    await expect(button(page, "Set idle")).toBeInViewport({ ratio: 1 });
    await tap("Pause");
    await tap("Resume in steps");
    await expect(button(page, "Set idle")).toBeInViewport({ ratio: 1 });
    await tap("Set idle");
    await tap("Controls ↑");
    await tap("+0.5 s");
    await expect(reading(page, "Speed")).toHaveText("0.00 m/s");
    await expect(reading(page, "Travel")).toHaveText("1.05 m");
    await tap("Discontinue");
    await expect(page.getByText(/later stop/)).toBeVisible();
    await capture(page, "phone-retry");
    await tap("Retry same case");
    await expect(reading(page, "Speed")).toHaveText("0.02 m/s");
    await expect(page.getByText("Ground call pending")).toBeVisible();
    await tap("Continue study");
    await expect(page.getByText("Checks unresolved")).toBeVisible();
    await tap("Try from idle");
    await expect(reading(page, "Travel")).toHaveText("0.00 m");
    await tap("Stow view");
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await fits(page);
    await tap("50%");
    await tap("Checks ↓");
    await expect(button(page, "Set idle")).toBeInViewport({ ratio: 1 });
    await fits(page);
    await capture(page, "phone-large");
    await page.setViewportSize({ width: 320, height: 380 });
    await tap("Set idle");
    await tap("Controls ↑");
    await expect(button(page, "Defer call")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("Ground call pending")).toBeInViewport({ ratio: 1 });
    await capture(page, "phone-short");
    await tap("Defer call");
    await tap("Check Parking handle");
    await expect(page.getByText("✓ Recorded", { exact: true })).toBeVisible();
    await tap("Pause");
    await fits(page);
    await tap("Resume in steps");
    await tap("Discontinue");
    await fits(page);
  });
});

test("while a check is open the shared clock moves the aircraft and blur suspends it", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await mountFlight(page, "tests/flight-fixture/runup.tsx");
  await button(page, "Stow view").click();
  await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
  await button(page, "100%").click();
  await button(page, "Run").click();
  await page.clock.runFor(1960);
  await expect(reading(page, "Speed")).toHaveText("0.80 m/s");
  await expect(reading(page, "Travel")).toHaveText("0.80 m");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.clock.fastForward(120_000);
  await expect(page.getByText(/Paused at 2.00 s/)).toBeVisible();
  await button(page, "Resume in steps").click();
  await expect(page.getByText("Ground call pending")).toBeVisible();
  await expect(reading(page, "Travel")).toHaveText("0.80 m");
  await button(page, "Run").click();
  await page.clock.fastForward(500);
  await expect(page.getByText(/Clock interrupted/)).toBeVisible();
  await expect(reading(page, "Travel")).toHaveText("0.80 m");
});
