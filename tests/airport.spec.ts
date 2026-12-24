import type { Page } from "@playwright/test";
import { expect, test } from "./offlineMap";
import { normalizeObservation } from "../lib/metar";

// These rapid field changes check the packaged airport, runway and frequency
// data. Avoid animating cross-country pans or parsing unrelated chart overlays.
// The startup case below and map.spec.ts exercise the normal chart stack.
async function openDirectory(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/chart/*.geojson", route =>
    route.fulfill({ json: { type: "FeatureCollection", features: [] } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  const [directory] = await Promise.all([page.waitForResponse("**/data/airports.geojson"), page.goto("/")]);
  expect(directory.ok()).toBe(true);
  const search = page.getByRole("combobox");
  await expect(search).toBeEnabled();
  return search;
}

test("shows both NAV and COM broadcasts when moving between airports", async ({ page }) => {
  const search = await openDirectory(page);
  for (const [field, values] of [
    ["KSFO", ["118.850", "113.700", "115.800", "D-ATIS · NAV"]],
    ["KJFK", ["128.725", "115.400", "117.700", "ARR-NE"]],
    ["KSQL", ["118.025", "Ground", "CTAF"]],
  ] as const) {
    await search.fill(field);
    await page.getByRole("option", { name: new RegExp("^Show " + field + ",") }).click();
    const airport = page.getByRole("region", { name: field + " airport details" });
    await Promise.all([
      ...values.map(value => expect(airport).toContainText(value)),
      expect(airport.getByRole("link", { name: /FAA NASR/ })).toHaveCount(1),
      expect(airport.getByText(/Airport and runway data/)).toContainText(/downloaded \d{4}-\d{2}-\d{2}/),
    ]);
    expect(await airport.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test("field elevation and runway data follow the airport, including missing geometry", async ({ page }) => {
  const search = await openDirectory(page);
  for (const [field, values] of [
    ["KSQL", ["Field elevation 5 ft", "12/30", "2,621 × 75 ft", "Asphalt · Lighted", "Surveyed ends"]],
    ["KD23", ["09/27", "3,220 × 60 ft", "Approximate centerline"]],
    ["01FL", ["No runway geometry in this dataset."]],
  ] as const) {
    await search.fill(field);
    await page.getByRole("option", { name: new RegExp("^Show " + field + ",") }).click();
    const airport = page.getByRole("region", { name: field + " airport details" });
    const runways = airport.getByRole("region", { name: "Runways", exact: true });
    await Promise.all(values.map(value => expect(runways).toContainText(value)));
  }
});

test("search is ready only when the directory can accept a choice, including after retry", async ({ page }) => {
  const ready = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route("**/data/airports.geojson", async (route) => {
    if (++attempts > 1) return route.fallback();
    await ready.promise;
    await route.fulfill({ status: 503 });
  });
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const input = page.getByRole("combobox");
  await expect(input).toBeDisabled();
  const header = page.getByRole("banner");
  await expect(header).toContainText("Reading conditions");
  ready.resolve();
  await expect(header).toContainText("Weather stations unavailable");
  await page.getByRole("button", { name: /Airports unavailable/ }).click();
  await input.fill("KSQL");
  await input.press("Enter");
  await expect(page.getByRole("region", { name: "KSQL airport details" })).toBeVisible();
  await expect(header).toContainText("No METAR within 30 NM of KSQL");
  expect(attempts).toBe(2);
});

test("KSQL weather and search become usable before the first map tile arrives", async ({ page, offlineMap }) => {
  const directory = Promise.withResolvers<void>();
  const requestedDirectory = Promise.withResolvers<void>();
  const tiles = offlineMap.holdTiles();
  let lookups = 0;
  const requested: string[] = [];
  await page.route("**/data/airports.geojson", async route => {
    lookups++;
    requestedDirectory.resolve();
    await directory.promise;
    return route.fallback();
  });
  await page.route("**/api/traffic?*", route =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", route => {
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",");
    requested.push(...ids);
    const observations = ids.filter(id => id === "KSQL").map(icaoId => normalizeObservation({
      icaoId, obsTime: Math.floor(Date.now() / 1000), wspd: 0, cover: "SKC", visib: "10+",
    }));
    return route.fulfill({ json: { observations } });
  });
  try {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Either request can win the race. Observe both while still held.
    await Promise.all([tiles.firstRequest, requestedDirectory.promise]);
    const search = page.getByRole("combobox");
    await expect(search).toBeDisabled();
    await expect(page.getByRole("banner")).toContainText("Reading conditions");
    expect(lookups).toBe(1);
    expect(requested).toEqual([]);

    directory.resolve();
    await expect(search).toBeEnabled();
    const weather = page.getByRole("button", { name: /^Weather report for/ });
    await expect(weather).toContainText("KSQL");
    await expect(weather).toContainText("calm");
    expect(requested).toContain("KSQL");
    await search.fill("KSQL");
    await search.press("Enter");
    await expect(page.getByRole("region", { name: "KSQL airport details" })).toBeVisible();

    const delivered = page.waitForResponse(response => response.url().includes("/MapServer/tile/"));
    tiles.release();
    expect((await delivered).ok()).toBe(true);
    await expect(weather).toContainText("KSQL");
  } finally {
    directory.resolve();
    tiles.release();
  }
});
