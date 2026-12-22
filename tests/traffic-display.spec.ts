import { expect, test } from "@playwright/test";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "../lib/constants";

test("aircraft labels move around nearby markers and can be hidden without losing selection", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => { if (msg.text().includes("[scope]")) errors.push(msg.text()); });
  const pixel = 360 / (512 * 2 ** DEFAULT_ZOOM);
  const target = (id: number, x: number, y: number) => normalizeAircraft({
    hex: String(100000 + id), flight: "N" + (1000 + id), alt_baro: 2500, gs: 0,
    lon: DEFAULT_CENTER.lon + x * pixel, lat: DEFAULT_CENTER.lat + y * pixel,
  })!;
  // The usual space to the right of N1000 is occupied by another marker.
  const aircraft = [target(0, 0, 0), target(1, 38, 0)];
  for (let i = 0; i < 100; i++) aircraft.push(target(i + 2, i % 20 * 30 - 300, 70 + Math.floor(i / 20) * 16));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft, fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.route("**/data/airports.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.goto("/");
  const display = page.getByRole("button", { name: /Aircraft display/ });
  await expect(display).toContainText("102 contacts");
  const bounds = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const pick = (dx: number) => page.mouse.click(bounds.x + bounds.width / 2 + dx, bounds.y + bounds.height / 2);
  const panel = page.getByRole("region", { name: "Aircraft details" });
  await expect(async () => {
    await pick(-32);
    await expect(panel).toContainText("N1000", { timeout: 300 });
  }).toPass({ timeout: 5000 });
  await display.click();
  const labels = page.getByRole("checkbox", { name: /Aircraft data blocks/ });
  await expect(labels).toBeChecked();
  await labels.uncheck();
  await page.getByRole("button", { name: "Close aircraft display" }).click();
  await expect(panel).toContainText("N1000");
  await page.getByRole("button", { name: "Close aircraft details" }).click();
  await pick(-32);
  await expect(panel).toHaveCount(0);
  await pick(38);
  await expect(panel).toContainText("N1001");
  await display.click();
  await labels.check();
  await page.keyboard.press("Escape");
  await expect(panel).toContainText("N1001");
  expect(errors).toEqual([]);
});
