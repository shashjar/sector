import { expect, test } from "@playwright/test";
import { normalizeAircraft } from "../lib/adsb";
import { DEFAULT_CENTER } from "../lib/constants";

for (const [status, code, label] of [
  [200, null, "No aircraft in view"],
  [429, null, "Traffic feed cooling down"],
  [502, "access_denied", "Traffic access denied"],
  [503, "unconfigured", "Traffic setup required"],
  [503, null, "Traffic feed unreachable"],
] as const) {
  test(`aircraft display reports ${label}`, async ({ page }) => {
    await page.route("**/api/traffic?*", route => route.fulfill({
      status, json: status === 200 ? { aircraft: [], fetchedAt: Date.now() } : { code, error: "private details" },
    }));
    await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
    await page.goto("/");
    await page.getByRole("button", { name: `Aircraft display · ${label}` }).click();
    await expect(page.getByRole("region", { name: "Aircraft display" })).toContainText(label);
    await expect(page.locator("body")).not.toContainText("private details");
  });
}

for (const [name, minutes] of [["fast", 2], ["slow", -2]] as const) {
  test(`current aircraft appear and expire on time when the device clock is two minutes ${name}`, async ({ page }) => {
    const aircraft = normalizeAircraft({
      hex: "abc123", flight: "N123", seen_pos: 1, lat: DEFAULT_CENTER.lat, lon: DEFAULT_CENTER.lon,
    });
    let answered = false;
    await page.clock.install({ time: Date.now() + minutes * 60_000 });
    await page.route("**/api/traffic?*", route => {
      // Leave the refresh unanswered. An error would replace the count.
      if (answered) return;
      answered = true;
      return route.fulfill({
        headers: { date: new Date().toUTCString() }, json: { aircraft: [aircraft], fetchedAt: Date.now() },
      });
    });
    await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
    await page.goto("/");
    const display = page.getByRole("button", { name: /Aircraft display/ });
    await expect(display).toContainText(/\b1 contact/);
    await page.clock.fastForward(30_000);
    await expect(display).toContainText("0 contacts");
  });
}
