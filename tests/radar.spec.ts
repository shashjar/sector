import { expect, test } from "@playwright/test";

test("radar is opt-in and keeps a single observation time across basemap changes", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));

  const timestamp = new Date(Date.now() - 60_000).toISOString();
  const tiles: URL[] = [];
  let fail = false;
  await page.route("https://opengeo.ncep.noaa.gov/**", async (route) => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*" };
    if (url.searchParams.get("request") === "GetCapabilities") {
      return route.fulfill({
        headers, contentType: "text/xml",
        body: `<Layer><Dimension name="time" default="${timestamp}"/></Layer>`,
      });
    }
    tiles.push(url);
    return fail ? route.fulfill({ headers, status: 503 }) :
      route.fulfill({ headers, path: "app/icon.png", contentType: "image/png" });
  });

  await page.goto("/");
  const radar = page.getByRole("button", { name: "Weather radar" });
  await expect(radar).toHaveAttribute("aria-pressed", "false");
  expect(tiles).toHaveLength(0);
  await radar.click();
  await expect(radar).toContainText(`CONUS ${timestamp.slice(11, 16)}Z`);
  await page.getByRole("radio", { name: "Satellite" }).click();
  await expect(radar).toHaveAttribute("aria-pressed", "true");
  expect(tiles.length).toBeGreaterThan(0);
  for (const tile of tiles) {
    expect(tile.searchParams.get("time")).toBe(timestamp);
    expect(tile.searchParams.get("bbox")?.split(",").map(Number).every(Number.isFinite)).toBe(true);
  }

  await radar.click();
  await expect(radar).toHaveAttribute("aria-pressed", "false");
  fail = true;
  await radar.click();
  await expect(radar).toContainText("Unavailable");
  await radar.click();
  expect(errors).toEqual([]);
});
