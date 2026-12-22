import { expect, test } from "@playwright/test";
import { normalizeObservation } from "../lib/metar";

test("phone and landscape panels scroll without covering tuner or search", async ({ page }) => {
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: {
    observations: [normalizeObservation({
      icaoId: "KSQL", obsTime: Math.floor(Date.now() / 1000), cover: "SKC", visib: "10+",
    })],
  } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("https://opengeo.ncep.noaa.gov/**", (route) => route.fulfill({ status: 503 }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto("/");
  const search = page.getByRole("combobox");
  await search.fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  const radar = page.getByRole("button", { name: "Weather radar" });
  await radar.click();
  for (const [width, height] of [[320, 650], [667, 320], [768, 1024], [880, 620]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole("button", { name: "Pin weather to KSQL" })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Try again" })).toBeInViewport();
    await expect(radar).toBeInViewport();
    const traffic = page.getByText("No aircraft in view");
    await expect(traffic).toBeVisible();
    const status = (await page.getByRole("button", { name: /Aircraft display/ }).boundingBox())!;
    const radarBox = (await radar.boundingBox())!;
    const zoom = (await page.getByRole("button", { name: "Zoom in" }).boundingBox())!;
    expect(status.x + status.width < radarBox.x || status.y + status.height < radarBox.y).toBe(true);
    expect(radarBox.x + radarBox.width < zoom.x || radarBox.y + radarBox.height < zoom.y).toBe(true);
    await search.fill("KSQL");
    await search.press("Enter");
    const panel = page.getByRole("region", { name: "KSQL airport details" });
    await panel.getByRole("link", { name: "OurAirports" }).scrollIntoViewIfNeeded();
    await expect(panel).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await panel.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: /Weather report for KSQL/ }).click();
    const report = page.getByRole("region", { name: "KSQL weather report" });
    await expect(report).toBeInViewport({ ratio: 0.99 });
    expect(await report.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
  }
});
