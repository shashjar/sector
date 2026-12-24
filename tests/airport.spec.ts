import { expect, test } from "@playwright/test";

test("shows both NAV and COM broadcasts when moving between airports", async ({ page }) => {
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  const search = page.getByRole("combobox");
  for (const [field, values] of [
    ["KSFO", ["118.850", "113.700", "115.800", "D-ATIS · NAV"]],
    ["KJFK", ["128.725", "115.400", "117.700", "ARR-NE"]],
    ["KSQL", ["118.025", "Ground", "CTAF"]],
  ] as const) {
    await search.fill(field);
    await page.getByRole("option", { name: new RegExp("^Show " + field + ",") }).click();
    const airport = page.getByRole("region", { name: field + " airport details" });
    for (const value of values) await expect(airport).toContainText(value);
    await expect(airport.getByRole("link", { name: /FAA NASR/ })).toHaveCount(1);
    await expect(airport.getByText(/Airport and runway data/)).toContainText(/downloaded \d{4}-\d{2}-\d{2}/);
    expect(await airport.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test("field elevation and runway data follow the airport, including missing geometry", async ({ page }) => {
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  for (const [field, values] of [
    ["KSQL", ["Field elevation 5 ft", "12/30", "2,621 × 75 ft", "Asphalt · Lighted", "Surveyed ends"]],
    ["KD23", ["09/27", "3,220 × 60 ft", "Approximate centerline"]],
    ["01FL", ["No runway geometry in this dataset."]],
  ] as const) {
    await page.getByRole("combobox").fill(field);
    await page.getByRole("option", { name: new RegExp("^Show " + field + ",") }).click();
    const runways = page.getByRole("region", { name: "Runways", exact: true });
    for (const value of values) await expect(runways).toContainText(value);
  }
});

test("search is ready only when the directory can accept a choice, including after retry", async ({ page }) => {
  const ready = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route("**/data/airports.geojson", async (route) => {
    if (++attempts > 1) return route.continue();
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
