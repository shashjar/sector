import { expect, test } from "./offlineMap";

import { normalizeObservation } from "../lib/metar";

test("changing layers and zooming keeps the weather source and airport data intact", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  const assets: string[] = [];
  page.on("request", (request) => {
    if (/\/(airports|runways)\.geojson$/.test(request.url())) assets.push(request.url());
  });
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => {
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",");
    const observations = ids.map((icaoId) => normalizeObservation({
      icaoId, obsTime: Math.floor(Date.now() / 1000), cover: "SKC", visib: "10+",
    }));
    return route.fulfill({ json: { observations } });
  });
  // Weather starts once the directory and map are ready to poll.
  await Promise.all([page.waitForResponse("**/api/wx?*"), page.goto("/")]);
  const weather = page.getByRole("button", { name: /^Weather report for/ });
  await expect(weather).toContainText("KSQL");
  await expect(page.getByRole("radio", { name: "Aeronautical" })).toBeChecked();
  for (const name of ["Street", "Sectional", "Satellite", "Aeronautical"]) {
    await page.getByRole("radio", { name }).click();
    await expect(weather).toContainText("KSQL");
  }
  await page.getByRole("button", { name: /Chart key/ }).click();
  await expect(page.getByRole("region", { name: "Aeronautical chart key" })).toContainText("FAA NASR");
  await page.keyboard.press("Escape");
  const search = page.getByRole("combobox");
  await search.fill("KJFK");
  await search.press("Enter");
  await expect(weather).toContainText("KJFK");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.locator(".maplibregl-ctrl-scale")).not.toHaveText("3 nm");
  expect(assets).toHaveLength(2);
  expect(errors).toEqual([]);
});

test("source credits follow the map and stay clear of the scale on phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  // The first traffic poll signals that MapLibre has attached the viewport.
  await Promise.all([page.waitForResponse("**/api/traffic?*"), page.goto("/")]);
  const source = page.getByRole("link", { name: "Powered by Esri" });
  const scale = page.locator(".maplibregl-ctrl-scale");
  await expect(scale).toBeVisible();
  for (const [layer, credit] of Object.entries({
    Street: "Intermap", Satellite: "Earthstar", Sectional: "FAA Aeronautical", Aeronautical: "FAA NASR",
  })) {
    await page.getByRole("radio", { name: layer }).click();
    await expect(source).toBeInViewport();
    const bounds = (await scale.boundingBox())!;
    expect(bounds.x + bounds.width).toBeLessThan((await source.boundingBox())!.x);
    await page.getByRole("button", { name: "Map data credits" }).click();
    const credits = page.getByRole("region", { name: "Map data credits" });
    await Promise.all([
      expect(credits).toContainText(credit),
      expect(credits.getByRole("link", { name: "ODbL 1.0" })).toBeVisible(),
    ]);
    await page.keyboard.press("Escape");
  }
});
