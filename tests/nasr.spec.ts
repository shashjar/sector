import { expect, test } from "@playwright/test";
import { primary, upcoming } from "../lib/nasr";

for (const cycle of [primary, upcoming]) {
  test(`charts and frequencies share the ${cycle.chart.effectiveDate} cycle`, async ({ page }) => {
    await page.clock.install({ time: new Date(cycle.start + 1000) });
    await page.route("**/api/traffic?*", route => route.fulfill({ json: { aircraft: [], fetchedAt: cycle.start } }));
    await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
    await page.route("**/api/transcribe", route => route.fulfill({ json: { configured: false } }));
    await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, route => route.fulfill({ status: 204 }));
    const sources = new Set<string>();
    page.on("response", response => {
      const path = new URL(response.url()).pathname;
      if (response.ok() && /\/chart\/.*geojson$|\/frequencies\.json$/.test(path)) sources.add(path);
    });
    await page.goto("/");
    await page.getByRole("combobox").fill("KATL");
    await page.getByRole("option", { name: /^Show KATL,/ }).click();
    const airport = page.getByRole("region", { name: "KATL airport details" });
    // Different published approach channels prove the data changed, not just the caption.
    const channel = cycle === primary ? "128.000" : "135.325";
    const frequencies = airport.getByRole("list", { name: "FAA frequencies" });
    await expect(frequencies.getByText(channel, { exact: true }).first()).toBeVisible();
    await expect(airport).toContainText("FAA NASR · " + cycle.chart.effectiveDate);
    await airport.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: /Chart key/ }).click();
    const key = page.getByRole("region", { name: "Aeronautical chart key" });
    await expect(key).toContainText("FAA NASR · " + cycle.chart.effectiveDate);
    await expect.poll(() => [...sources].sort()).toEqual([
      ...["airspace", "fixes", "labels", "navaids"].map(name => cycle.base + "/chart/" + name + ".geojson"),
      cycle.base + "/frequencies.json",
    ]);
  });
}
