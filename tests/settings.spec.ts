import { expect, test } from "@playwright/test";
import { normalizeObservation } from "../lib/metar";
import { simulatedReceiver } from "./clips";
import { test as mapTest } from "./offlineMap";

mapTest.describe("Settings and guide backdrop", () => {
  mapTest.use({ hasTouch: true });

  mapTest("dismiss by click or tap without activating the map or closing on a drag", async ({ page }) => {
    await page.route("**/api/traffic?*", route => route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
    await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Settings and guide" });
    const dialog = page.getByRole("dialog", { name: "Settings and guide" });
    await menu.click();
    await dialog.getByLabel("Larger transcript text").check();
    await dialog.getByText("Display", { exact: true }).hover();
    await page.mouse.down();
    await page.mouse.move(5, 240);
    await page.mouse.up();
    await expect(dialog).toBeVisible();

    await page.mouse.down();
    await dialog.getByText("Display", { exact: true }).hover();
    await page.mouse.up();
    await expect(dialog).toBeVisible();

    // Click directly over the opener. The same click must not reopen the dialog.
    const opener = await menu.boundingBox();
    await page.mouse.click(opener!.x + 8, opener!.y + 8);
    await expect(dialog).toBeHidden();
    await expect(menu).toBeFocused();

    await page.setViewportSize({ width: 320, height: 568 });
    await menu.tap();
    await expect(dialog.getByLabel("Larger transcript text")).toBeChecked();
    await dialog.getByRole("button", { name: "Guide", exact: true }).tap();
    await dialog.getByText("Find a field.", { exact: true }).tap();
    await expect(dialog).toBeVisible();
    await page.touchscreen.tap(5, 240);
    await expect(dialog).toBeHidden();
    await expect(menu).toBeFocused();
  });
});

test("phone settings persist across visits including a replay-only choice before tuning", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/api/traffic?*", route => route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", route => {
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",");
    const observations = ids.map(icaoId => normalizeObservation({
      icaoId, obsTime: Math.floor(Date.now() / 1000), cover: "SKC", visib: "10+",
      temp: 10, dewp: -5, altim: 1013, rawOb: `METAR ${icaoId} 10SM SKC 10/M05`,
    }));
    return route.fulfill({ json: { observations } });
  });
  let checks = 0;
  await page.route("**/api/transcribe", route => {
    checks++;
    return route.fulfill({ json: { configured: true } });
  });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Settings and guide" });
  const dialog = page.getByRole("dialog");
  await menu.click();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  const transcribe = dialog.getByLabel("Transcribe new clips");
  await expect(transcribe).toBeChecked();
  await transcribe.uncheck();
  await dialog.getByLabel("Larger transcript text").check();
  await dialog.getByLabel("Temperature & dew point").selectOption("F");
  await dialog.getByLabel("Altimeter").selectOption("hPa");
  await dialog.getByRole("slider").fill("31");
  await dialog.getByLabel("Mute live radio").check();
  await dialog.getByText("Guide", { exact: true }).click();
  await expect(dialog).toContainText("Traffic and weather can be delayed");
  await expect(dialog).toContainText("LiveATC.net");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  const before = checks;
  await page.reload();
  await menu.click();
  await expect(dialog.getByLabel("Larger transcript text")).toBeChecked();
  await expect(dialog.getByRole("slider")).toHaveValue("31");
  await expect(dialog.getByLabel("Mute live radio")).toBeChecked();
  await expect(dialog.getByRole("status")).toHaveText("Replay only");
  await expect(transcribe).not.toBeChecked();
  expect(checks).toBe(before);
  await dialog.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: /^Weather report for/ }).click();
  const report = page.getByRole("region", { name: /weather report$/ });
  await expect(report).toContainText("50 °F");
  await expect(report).toContainText("23 °F");
  await expect(report).toContainText("1013 hPa");
  await expect(report).toContainText("10/M05");
});

test("larger text applies to the transcript and opt-out propagates without remote opt-in", async ({ page }) => {
  await page.route("**/api/ground", route => route.fulfill({ json: { transmissions: [] } }));
  const capture = await simulatedReceiver(page, () => "Testing the radio");
  await capture(2);
  const transcript = page.getByText("Testing the radio", { exact: true });
  await expect(transcript).toBeVisible();
  await page.getByRole("button", { name: "Settings and guide" }).click();
  await page.getByLabel("Larger transcript text").check();
  await page.keyboard.press("Escape");
  await expect(transcript).toHaveCSS("font-size", "16px");
  const toggle = page.getByRole("switch", { name: "Transcribe" });
  for (const value of ["true", "false"]) {
    await page.evaluate(newValue => window.dispatchEvent(new StorageEvent("storage", {
      key: "sector.replayOnly", newValue,
    })), value);
    await expect(toggle).not.toBeChecked();
  }
  await toggle.click();
  await expect(toggle).toBeChecked();
});
