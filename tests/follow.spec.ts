import type { Page } from "@playwright/test";
import { expect, hoverMapTarget, selectMapTarget, test } from "./offlineMap";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER } from "../lib/constants";

async function openMap(page: Page) {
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
  await expect(display.getByText("1 contact", { exact: true })).toBeVisible();
  return { aircraft, display, errors };
}

test("follow moves with the selected aircraft, keeps zoom and releases the camera on a drag", async ({ page }) => {
  const { aircraft, display, errors } = await openMap(page);
  const trails = page.getByRole("checkbox", { name: /Aircraft trails/ });
  await display.click();
  await expect(trails).not.toBeChecked();
  await trails.click();
  await page.keyboard.press("Escape");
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

test("phone details leave the aircraft in view before, during and after Follow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const { display, errors } = await openMap(page);
  const map = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const x = map.x + map.width / 2;
  const y = map.y + map.height / 2;
  await selectMapTarget(page, x, y);
  const panel = page.getByRole("region", { name: "Aircraft details" });
  const summary = panel.getByText("Last reported position", { exact: true });
  const follow = panel.getByRole("button", { name: "Follow aircraft" });
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  const toolbar = (await display.boundingBox())!;
  const top = toolbar.y + toolbar.height;

  async function checkTarget(px: number, py: number) {
    // Include the 13px selection ring and its 2px stroke in the clear area.
    expect(py - 15).toBeGreaterThan(top);
    expect(py + 15).toBeLessThan((await panel.boundingBox())!.y);
    await hoverMapTarget(page, px, py);
  }

  // A map tap moves the aircraft a quarter width right. Follow centers it
  // vertically in the open area. The disclosure must leave both views alone.
  await checkTarget(x + map.width / 4, y);
  await summary.click();
  const explanation = panel.getByText(/may have moved/);
  await expect(explanation).toBeInViewport({ ratio: 1 });
  await checkTarget(x + map.width / 4, y);
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  const followedY = (top + (await panel.boundingBox())!.y) / 2;
  await checkTarget(x, followedY);
  await summary.press("Enter");
  await expect(explanation).toBeHidden();
  await checkTarget(x, followedY);
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "false");
  await summary.click();
  const history = panel.getByText(/No recent clips/);
  await history.scrollIntoViewIfNeeded();
  await expect(history).toBeInViewport({ ratio: 1 });
  await expect(follow).toBeInViewport({ ratio: 1 });
  await checkTarget(x, followedY);
  expect(errors).toEqual([]);
});

test("a short phone still leaves the selection ring clear of the sheet", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 });
  const { errors } = await openMap(page);
  const map = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const y = map.y + map.height / 2;
  await selectMapTarget(page, map.x + map.width / 2, y);
  const panel = page.getByRole("region", { name: "Aircraft details" });
  const follow = panel.getByRole("button", { name: "Follow aircraft" });
  await expect(follow).toBeInViewport({ ratio: 1 });
  expect(y + 15).toBeLessThan((await panel.boundingBox())!.y);
  await hoverMapTarget(page, map.x + map.width * 0.75, y);
  expect(errors).toEqual([]);
});
