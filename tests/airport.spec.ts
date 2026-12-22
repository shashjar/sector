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
