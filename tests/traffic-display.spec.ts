import { expect, test, type Page } from "@playwright/test";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER, DEFAULT_ZOOM } from "../lib/constants";

async function denseTraffic(page: Page) {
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
  await page.route(/\/data\/(airports|runways)\.geojson$/, (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.goto(`/#map=${DEFAULT_CENTER.lat},${DEFAULT_CENTER.lon},${DEFAULT_ZOOM}&layer=street`);
  const display = page.getByRole("button", { name: /Aircraft display/ });
  await expect(display).toContainText("102 contacts");
  const bounds = (await page.locator(".maplibregl-canvas").boundingBox())!;
  return { bounds, display, errors };
}

test("aircraft labels move around nearby markers and can be hidden without losing selection", async ({ page }) => {
  const { bounds, display, errors } = await denseTraffic(page);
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

test("a narrow map paints both data blocks and keeps crowded markers visible when labels are off", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { bounds, display, errors } = await denseTraffic(page);
  // Count light ink on a blank basemap. Sampling regions instead of comparing
  // complete screenshots keeps this independent of font rasterization and DPR.
  const sample = async () => {
    const png = await page.screenshot({ scale: "css", clip: {
      x: Math.round(bounds.x + bounds.width / 2) - 110,
      y: Math.round(bounds.y + bounds.height / 2) - 110,
      width: 220, height: 130,
    } });
    return page.evaluate(async encoded => {
      const image = new Image();
      image.src = "data:image/png;base64," + encoded;
      await image.decode();
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const visible = (x: number, y: number, width: number, height: number) => {
        const rgba = context.getImageData(110 + x, 110 + y, width, height).data;
        let ink = 0;
        for (let i = 0; i < rgba.length; i += 4) if (rgba[i] > 100) ink++;
        return ink > 8;
      };
      return {
        left: visible(-62, -14, 48, 28),
        right: visible(52, -14, 48, 28),
        markers: [0, 38].every(x => visible(x - 7, -7, 14, 14)),
        // The dense row at +70 latitude pixels projects ~88px north at KSQL.
        row: [-90, -60, -30, 0, 30, 60, 90].every(x => visible(x - 7, -95, 14, 14)),
      };
    }, png.toString("base64"));
  };
  const markers = { markers: true, row: true };
  await expect.poll(sample).toEqual({ ...markers, left: true, right: true });
  await display.click();
  await page.getByRole("checkbox", { name: /Aircraft data blocks/ }).uncheck();
  await page.keyboard.press("Escape");
  await expect.poll(sample).toEqual({ ...markers, left: false, right: false });
  expect(errors).toEqual([]);
});
