import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/traffic?*", (route) => route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
});

test("measure by pointer or keyboard, then return to normal airport selection", async ({ page }) => {
  await page.goto("/");
  const canvas = page.locator(".maplibregl-canvas");
  const trigger = page.getByRole("button", { name: "Measure distance and bearing" });
  const readout = page.getByRole("group", { name: "Distance and true bearing" });
  const box = (await canvas.boundingBox())!;
  const center = { x: Math.floor(box.width / 2), y: Math.floor(box.height / 2) };
  await trigger.click();
  await canvas.click({ position: center });
  await expect(readout).toContainText("Choose point B");
  await canvas.click({ position: { ...center, x: center.x + 100 } });
  await expect(readout).toContainText("3.27 NM");
  await expect(readout).toContainText("090°T");
  await expect(page.getByRole("region", { name: "KSQL airport details" })).toHaveCount(0);
  await readout.getByRole("button", { name: "Measure again" }).click();
  await expect(canvas).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(readout).toContainText("Choose point B");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(readout).toContainText("270°T");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSQL");
  await page.getByRole("option", { name: /^Show KSQL,/ }).click();
  await expect(readout).toBeHidden();
  await expect(page.getByRole("region", { name: "KSQL airport details" })).toBeVisible();
});

test("map tools remain usable on phone and landscape beside receiver controls", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  for (const [width, height] of [[320, 568], [667, 320], [845, 390]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Share map view" }).click({ trial: true });
    await page.getByRole("button", { name: "Measure distance and bearing" }).click();
    const panel = page.getByRole("group", { name: "Distance and true bearing" });
    await expect(panel).toBeInViewport({ ratio: 1 });
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.getByRole("button", { name: "Mark point A at map center" }).click();
    await panel.getByRole("button", { name: "Close measurement" }).click();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeInViewport();
  }
});
