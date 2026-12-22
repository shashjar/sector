import { expect, test } from "@playwright/test";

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
