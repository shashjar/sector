import { expect, selectMapTarget, test } from "./offlineMap";
import { DEFAULT_CENTER } from "../lib/constants";

test("choose the closest airport in overlapping touch targets and clear away from markers", async ({ page }) => {
  const { lat, lon } = DEFAULT_CENTER;
  const pixel = 360 / (512 * 2 ** 10);
  const fields = [-16, 16].map((offset, index) => ({
    type: "Feature",
    properties: { name: "Test airport", ident: index ? "RIGHT" : "LEFT", size: "large", hasTower: false, icao: null },
    geometry: { type: "Point", coordinates: [lon + offset * pixel, lat] },
  }));
  // Use just the two synthetic fields, with no unrelated chart layers.
  await page.route("**/chart/*.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route("**/data/airports.geojson", (route) => route.fulfill({
    json: { type: "FeatureCollection", features: fields },
  }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  const canvas = page.locator(".maplibregl-canvas");
  await expect(page.getByRole("combobox")).toBeEnabled();
  const bounds = (await canvas.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  for (const [dx, name] of [[-2, "LEFT"], [2, "RIGHT"]] as const) {
    await selectMapTarget(page, x + dx, y - 3);
    await expect(page.getByRole("region", { name: name + " airport details" })).toBeVisible();
    await page.mouse.click(x + dx, y - 60);
    await expect(page.getByRole("region", { name: /airport details/ })).toHaveCount(0);
  }
});
