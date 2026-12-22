import { expect, test } from "@playwright/test";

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
  await page.goto("/");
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
