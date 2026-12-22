import { expect, test } from "@playwright/test";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER } from "../lib/constants";

test("combine traffic criteria, validate an airport radius, then restore all aircraft on a phone", async ({ page }) => {
  const aircraft = [
    { hex: "111111", t: "C172", alt_baro: 1500 },
    { hex: "222222", t: "C172", alt_baro: 1500, lat: DEFAULT_CENTER.lat + 0.1 },
    { hex: "333333", t: "C172", alt_baro: 6000 },
    { hex: "444444", t: "C172", alt_baro: "ground" },
    { hex: "555555", t: "B738", alt_baro: 1500 },
  ].map(target => normalizeAircraft({ ...DEFAULT_CENTER, ...target }));
  await page.route("**/api/traffic?*", (route) => route.fulfill({ json: { aircraft, fetchedAt: Date.now() } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: false } }));
  await page.route(/https:\/\/[^/]+\.arcgis(?:online)?\.com\//, (route) => route.fulfill({ status: 204 }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const display = page.getByRole("button", { name: /Aircraft display/ });
  const panel = page.getByRole("region", { name: "Aircraft display" });
  const apply = page.getByRole("button", { name: "Apply filters" });
  await expect(display).toContainText("5 contacts");
  await display.click();
  const status = panel.getByLabel("Status");
  const code = panel.getByLabel("Airport identifier");
  const max = panel.getByLabel("Max altitude (ft)");
  await status.selectOption("airborne");
  await panel.getByLabel("Aircraft types").fill("c172");
  await max.fill("3000");
  await panel.getByLabel("Within (NM)").fill("3");
  await apply.click();
  await expect(panel.getByRole("alert")).toContainText("airport identifier");
  await code.fill("sql");
  await apply.click();
  await expect(display).toContainText("1 shown");
  await expect(display).toContainText("Filtered");

  await page.setViewportSize({ width: 667, height: 320 });
  await display.click();
  await expect(code).toHaveValue("KSQL");
  await expect(panel.getByLabel("Aircraft types")).toHaveValue("C172");
  await status.selectOption("ground");
  await expect(max).toBeDisabled();
  await apply.click();
  await expect(panel).toBeHidden();
  await expect(display).toContainText("1 shown");
  await display.click();
  await expect(panel.getByLabel("Max altitude (ft)")).toHaveValue("");
  await panel.getByLabel("Aircraft types").fill("B738");
  await apply.click();
  await expect(display).toContainText("0 shown");
  await display.click();
  await panel.getByRole("button", { name: "Clear filters" }).click();
  await expect(display).toContainText("5 contacts");
  await expect(display).not.toContainText("Filtered");
});
