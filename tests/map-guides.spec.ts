import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/traffic?*", (route) => route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("https://d.liveatc.net/**", (route) => route.abort());
  await page.route("**/data/chart/*.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
});

async function airport(page: Page, ident: string) {
  const search = page.getByRole("combobox", { name: /Search airports/ });
  await search.fill(ident);
  await page.getByRole("option", { name: new RegExp("^Show " + ident + ",") }).click();
  return page.getByRole("region", { name: ident + " airport details" });
}

// Check the rendered guide on a blank basemap between the upper and lower
// map controls, independently of external raster or chart coverage.
async function guidePixels(page: Page, color: number[]) {
  const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const png = await page.screenshot({ clip: {
    x: box.x, y: box.y + 135, width: box.width, height: box.height - 255,
  } });
  return page.evaluate(async ({ bytes, rgb }) => {
    const blob = new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], { type: "image/png" });
    const image = await createImageBitmap(blob);
    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    image.close();
    let count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (Math.abs(pixels[i] - rgb[0]) + Math.abs(pixels[i + 1] - rgb[1]) + Math.abs(pixels[i + 2] - rgb[2]) < 65) count++;
    }
    return count;
  }, { bytes: png.toString("base64"), rgb: color });
}

test("draw and clear one surveyed runway extension on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const panel = await airport(page, "KSQL");
  await panel.getByText("Extend a runway centerline").click();
  await panel.getByRole("combobox", { name: "Runway end" }).selectOption("30");
  await panel.getByRole("combobox", { name: "Length" }).selectOption("3");
  await panel.getByRole("combobox", { name: "Marks every" }).selectOption("0.5");
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await panel.getByRole("button", { name: "Show runway 30 extension" }).click();
  await expect(panel).toBeHidden();
  const clear = page.getByRole("button", { name: "Clear KSQL runway 30 centerline" });
  await expect(clear).toBeInViewport({ ratio: 1 });
  const color = [118, 231, 220];
  await expect.poll(() => guidePixels(page, color)).toBeGreaterThan(45);
  await page.getByRole("radio", { name: "Satellite" }).click();
  await expect.poll(() => guidePixels(page, color)).toBeGreaterThan(45);
  await clear.click();
  await expect.poll(() => guidePixels(page, color)).toBeLessThan(5);
  const approximate = await airport(page, "KD23");
  await expect(approximate).toContainText("Approximate centerline");
  await expect(approximate.getByText("Extend a runway centerline")).toHaveCount(0);
});

test("rings work alongside a centerline and move to a field without runway geometry", async ({ page }) => {
  await page.goto("/");
  const panel = await airport(page, "KSQL");
  await panel.getByText("Extend a runway centerline").click();
  await panel.getByRole("button", { name: "Show runway 12 extension" }).click();
  await airport(page, "KSQL");
  await panel.getByText("Distance rings", { exact: true }).click();
  await panel.getByRole("button", { name: "Show 1, 3, 5 NM rings" }).click();
  await expect(page.getByRole("button", { name: "Clear KSQL runway 12 centerline and distance rings" })).toBeVisible();
  const ring = [242, 206, 148];
  await expect.poll(() => guidePixels(page, ring)).toBeGreaterThan(200);
  const other = await airport(page, "01FL");
  await expect(other).toContainText("No runway geometry");
  await other.getByText("Distance rings", { exact: true }).click();
  await other.getByRole("button", { name: "Show 2, 5, 10 NM rings" }).click();
  await expect(page.getByRole("button", { name: "Clear 01FL distance rings" })).toBeVisible();
  await expect.poll(() => guidePixels(page, ring)).toBeGreaterThan(200);
  await page.getByRole("button", { name: "Clear 01FL distance rings" }).click();
  await expect.poll(() => guidePixels(page, ring)).toBeLessThan(10);
});
