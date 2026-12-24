import { expect, selectMapTarget, test } from "./offlineMap";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER } from "../lib/constants";

test("follow moves with the selected aircraft, keeps zoom and releases the camera on a drag", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => { if (msg.text().includes("[scope]")) errors.push(msg.text()); });
  const aircraft = normalizeAircraft({ hex: "abc123", flight: "N5432L", ...DEFAULT_CENTER })!;
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [aircraft], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  // Only one aircraft can be selected in this fixture. Overlay parsing
  // and overlapping airport targets are covered separately.
  await page.route("**/chart/*.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route("**/data/airports.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const display = page.getByRole("button", { name: /Aircraft display/ });
  const trails = page.getByRole("checkbox", { name: /Aircraft trails/ });
  await display.click();
  await expect(trails).not.toBeChecked();
  await trails.click();
  await page.keyboard.press("Escape");
  await expect(page.getByText("1 contact", { exact: true })).toBeVisible();
  const bounds = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  const follow = page.getByRole("button", { name: "Follow aircraft" });
  await selectMapTarget(page, x, y);
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  const view = () => page.evaluate(() => JSON.parse(localStorage.getItem("sector.mapView.v1")!));
  await expect.poll(view).toMatchObject({ zoom: 10 });
  const initial = await view();
  aircraft.lon += 0.02;
  await expect.poll(async () => (await view()).longitude, { timeout: 12_000 })
    .toBeCloseTo(initial.longitude + 0.02, 5);
  expect((await view()).zoom).toBe(initial.zoom);
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 10, { steps: 3 });
  await page.mouse.up();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await display.click();
  await expect(trails).toBeChecked();
  await trails.click();
  await expect(trails).not.toBeChecked();
  expect(errors).toEqual([]);
});
