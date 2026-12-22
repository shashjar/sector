import { expect, test } from "@playwright/test";

import { normalizeObservation } from "../lib/metar";

test("pinned weather follows the radio across the map and retunes", async ({ page }) => {
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => {
    const ids = new URL(route.request().url()).searchParams.get("ids")!.split(",");
    const observations = ids.filter((icaoId) => ["KSQL", "KSFO", "KJFK"].includes(icaoId))
      .map((icaoId) => normalizeObservation({
        icaoId, obsTime: Math.floor(Date.now() / 1000), cover: "SKC", visib: "10+",
        wdir: 330, wspd: 8, wgst: 18, rawOb: `METAR ${icaoId} 33008G18KT 10SM SKC`,
      }));
    const history = Object.fromEntries(observations.map((report) => [report!.icao, [{
      ...report, observedAt: report!.observedAt - 3_600_000, raw: `Earlier ${report!.icao}`, windSpeedKt: 6,
    }]]));
    return route.fulfill({ json: { observations, history } });
  });

  await page.goto("/");
  const search = page.getByRole("combobox");
  const weather = page.getByRole("button", { name: /^Weather report for/ });
  const pin = page.getByRole("button", { name: /Pin weather/ });

  await search.fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await pin.click();

  await search.fill("KJFK");
  await search.press("Enter");
  await expect(page.getByRole("region", { name: "KJFK airport details" })).toBeVisible();
  await expect(weather).toContainText("KSQL");
  await pin.click();
  await expect(weather).toContainText("KJFK");
  await pin.click();
  await expect(weather).toContainText("KSQL");

  await search.fill("KSFO");
  await page.getByRole("option", { name: "Tune KSFO Tower" }).click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await expect(weather).toContainText("KSFO");

  await page.setViewportSize({ width: 320, height: 640 });
  await expect(pin).toBeInViewport({ ratio: 1 });
  await weather.click();
  const report = page.getByRole("region", { name: "KSFO weather report" });
  await expect(report).toContainText("METAR KSFO");
  await expect(report).toContainText("Wind components");
  await report.getByText("Recent METARs").click();
  await expect(report.getByRole("img", { name: "increased" })).toBeVisible();
  await report.locator("details details summary").last().click();
  await expect(report.getByText("Earlier KSFO")).toBeVisible();
  expect(await report.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(report).toBeHidden();
});
