import { expect, test, type Page } from "@playwright/test";

import { DEFAULT_CENTER } from "../lib/constants";

// Inspect the rendered map, including MapLibre glyph loading, independently
// of third-party tile availability or changes in satellite imagery.
async function runwayMarks(page: Page) {
  const bounds = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const image = await page.screenshot({ clip: {
    x: Math.round(bounds.x + bounds.width / 2) - 150,
    y: Math.round(bounds.y + bounds.height / 2) - 150,
    width: 300, height: 300,
  } });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const context = new OffscreenCanvas(300, 300).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = context.getImageData(0, 0, 300, 300).data;
    // Bright white appears on the four labels, never on the muted lines.
    const labels = [70, 230].flatMap((cy) => [50, 250].map((cx) => {
      let bright = 0;
      for (let y = cy - 10; y < cy + 10; y++) {
        for (let x = cx - 14; x < cx + 14; x++) {
          const i = 4 * (y * 300 + x);
          if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 230) bright++;
        }
      }
      return bright > 4;
    }));
    const coverage = [70, 230].map((cy) => {
      let columns = 0;
      for (let x = 80; x < 220; x++) {
        for (let y = cy - 4; y <= cy + 4; y++) {
          if (pixels[4 * (y * 300 + x)] > 120) { columns++; break; }
        }
      }
      return columns;
    });
    return { labels: labels.filter(Boolean).length, solid: coverage[0] > 130,
      dashed: coverage[1] > 30 && coverage[1] < 115 };
  }, image.toString("base64"));
}

test("labels both ends of surveyed and projected runways and suppresses them on Sectional", async ({ page }) => {
  const pixel = 360 / (512 * 2 ** 13);
  const { lat, lon } = DEFAULT_CENTER;
  const features = [true, false].map((surveyed) => {
    const y = lat + (surveyed ? 80 : -80) * pixel * Math.cos(lat * Math.PI / 180);
    return {
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[lon - 100 * pixel, y], [lon + 100 * pixel, y]] },
      properties: { airport: "KSQL", designator: surveyed ? "09L/27R" : "09R/27L", surveyed },
    };
  });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/data/runways.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features } }));
  await page.route("**/data/chart/*.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) =>
    route.fulfill({ status: 204 }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const scale = page.locator(".maplibregl-ctrl-scale");
  for (const nm of ["1", "0.8", "0.4"]) {
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(scale).toHaveText(`${nm} nm`);
  }
  for (const name of ["Aeronautical", "Satellite", "Street", "Sectional"]) {
    await page.getByRole("radio", { name }).click();
    const visible = name !== "Sectional";
    await expect.poll(() => runwayMarks(page)).toEqual({
      labels: visible ? 4 : 0, solid: visible, dashed: visible,
    });
  }
});
