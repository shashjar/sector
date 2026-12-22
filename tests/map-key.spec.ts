import { expect, test, type Page } from "@playwright/test";

import { DEFAULT_CENTER, DEFAULT_ZOOM } from "../lib/constants";
import { normalizeObservation } from "../lib/metar";
import chart from "../public/data/chart/manifest.json";

const categories = ["VFR", "MVFR", "IFR", "LIFR"] as const;
const towers = ["KSQL", "KSFO", "KSTS", "KPAO"];
const spacing = 56;

async function emptyMap(page: Page) {
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/data/runways.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route("**/chart/*.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) =>
    route.fulfill({ status: 204 }));
}

// Check the final rendered pixels. MapLibre can silently skip invalid sprites
// even if the corresponding feature state and style expression look right.
async function markers(page: Page) {
  const box = (await page.locator(".maplibregl-canvas").boundingBox())!;
  const data = await page.screenshot({ clip: {
    x: Math.round(box.x + box.width / 2) - 2 * spacing,
    y: Math.round(box.y + box.height / 2) - 12,
    width: 4 * spacing, height: 24,
  } });
  return page.evaluate(async ({ base64, step }) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    image.close();
    return Array.from({ length: 4 }, (_, i) => {
      const pixels = ctx.getImageData(i * step + step / 2 - 12, 0, 24, 24).data;
      const near = (r: number, g: number, b: number) => {
        let count = 0;
        for (let j = 0; j < pixels.length; j += 4) {
          if (Math.abs(pixels[j] - r) + Math.abs(pixels[j + 1] - g) + Math.abs(pixels[j + 2] - b) < 80) count++;
        }
        return count;
      };
      const colors = [near(63, 185, 80), near(88, 166, 255), near(248, 81, 73), near(210, 168, 255), near(200, 211, 221)];
      return { symbol: colors.findIndex((count) => count > 8), receiver: near(240, 162, 2) > 2 };
    });
  }, { base64: data.toString("base64"), step: spacing });
}

test("weather shapes age back to neutral rings while receiver badges remain", async ({ page }) => {
  await emptyMap(page);
  const observed = Date.parse(chart.nextEffectiveDate + "T09:01:00Z") - 3_600_000;
  await page.clock.install({ time: new Date(observed) });
  const pixel = 360 / (512 * 2 ** DEFAULT_ZOOM);
  const features = towers.map((ident, i) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [DEFAULT_CENTER.lon + (i - 1.5) * pixel * spacing, DEFAULT_CENTER.lat] },
    properties: { ident, icao: ident, name: ident, size: "medium", hasTower: true },
  }));
  await page.route("**/data/airports.geojson", (route) =>
    route.fulfill({ json: { type: "FeatureCollection", features } }));
  const observations = towers.map((icaoId, i) => normalizeObservation({
    icaoId, obsTime: observed / 1000, fltCat: categories[i],
  }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations } }));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Chart key.*Study only/ })).toBeVisible();
  await expect.poll(() => markers(page)).toEqual(towers.map((id, i) => ({ symbol: i, receiver: id !== "KSTS" })));

  await page.clock.fastForward(76 * 60_000);
  await expect(page.getByRole("button", { name: /Chart key/ }).getByRole("status")).toHaveText("Past cycle");
  await page.getByRole("button", { name: "Map data credits" }).click();
  await expect(page.getByRole("region", { name: "Map data credits" })).toContainText("Past cycle · 28 days since start");
  await page.keyboard.press("Escape");
  await expect.poll(() => markers(page)).toEqual(towers.map((id) => ({ symbol: 4, receiver: id !== "KSTS" })));
});

test("map sources separate layer ages from provider metadata, including long sessions", async ({ page }) => {
  await emptyMap(page);
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.clock.install({ time: new Date(chart.effectiveDate + "T09:01:01Z") });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const credits = page.getByRole("region", { name: "Map data credits" });
  await page.getByRole("button", { name: /Chart key/ }).click();
  await page.getByRole("button", { name: "Source dates and briefing links" }).click();
  await expect(credits).toContainText("Cycle age · less than 1 hour");
  await expect(credits.getByRole("link", { name: "FAA NASR" })).toHaveAttribute("href", chart.url);
  await expect(credits).toContainText("Check device clock");
  await page.clock.fastForward(86_400_000);
  await expect(credits).toContainText("Cycle age · 1 day");
  await expect(credits.getByRole("link", { name: "Esri Dark Gray Canvas" })).toHaveAttribute("href", /World_Dark_Gray_Base\/MapServer$/);
  await expect(credits).toContainText("Tile date and age unknown");
  await expect(credits).toBeInViewport({ ratio: 0.99 });
  const brief = credits.getByRole("navigation", { name: "US briefing sources" });
  await expect(brief.getByRole("link", { name: "NOTAM Search" })).toHaveAttribute("href", "https://notams.aim.faa.gov/notamSearch/");
  await expect(brief.getByRole("link", { name: "Temporary restrictions" })).toHaveAttribute("href", "https://tfr.faa.gov/");
  await expect(brief.getByRole("link", { name: "Flight Service" })).toHaveAttribute("href", "https://www.1800wxbrief.com/Website/");
  await expect(brief.getByRole("link", { name: "Aviation Weather Center" })).toHaveAttribute("href", "https://aviationweather.gov/");
  for (const link of await brief.getByRole("link").all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noreferrer");
  }
  await credits.getByRole("button", { name: "Close" }).click();
  await page.keyboard.press("Escape");
  for (const [name, info] of [["Street", "Tile date and age unknown"], ["Satellite", "Capture date and age unknown"],
    ["Sectional", "effective date and age of the displayed tiles are unknown"]]) {
    await page.getByRole("radio", { name }).click();
    if (name === "Sectional") await expect(page.getByRole("button", { name: /Map key.*Edition unverified/ })).toBeInViewport();
    await page.getByRole("button", { name: "Map data credits" }).click();
    await expect(credits).toContainText(info);
    await expect.poll(() => credits.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(credits).not.toContainText("Cycle age");
    expect(await credits.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await credits.getByRole("link", { name: "ODbL 1.0" }).scrollIntoViewIfNeeded();
    await page.keyboard.press("Escape");
  }
});

test("each basemap explains its overlays and the key scrolls on a phone", async ({ page }) => {
  await emptyMap(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.goto("/");
  for (const name of ["Aeronautical", "Street", "Satellite", "Sectional"]) {
    await page.getByRole("radio", { name }).click();
    await page.getByRole("button", { name: /^(Chart|Map) key/ }).click();
    const key = page.getByRole("region", { name: name + " chart key" });
    await expect(key).toBeInViewport({ ratio: 0.99 });
    expect(await key.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    for (const term of [...categories, "LiveATC receiver", "Selected aircraft", "groundspeed in knots"]) {
      await expect(key).toContainText(term);
    }
    await expect(key.getByRole("link", { name: "adsb.lol" })).toHaveAttribute("href", "https://www.adsb.lol/");
    await expect(key.getByRole("link", { name: "ODbL 1.0" })).toBeVisible();
    await expect(key.getByText("US airspace")).toHaveCount(name === "Aeronautical" ? 1 : 0);
    await expect(key.getByText(/Approximate centerline/)).toHaveCount(name === "Sectional" ? 0 : 1);
    if (name === "Sectional") await expect(key.getByRole("link", { name: /FAA Chart/ })).toBeVisible();
    await key.getByText(/official charts/).scrollIntoViewIfNeeded();
    await key.getByRole("button", { name: "Close chart key" }).click();
    await expect(key).toBeHidden();
  }
});
