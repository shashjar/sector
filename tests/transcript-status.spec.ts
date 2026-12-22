import { expect, test } from "@playwright/test";

import { simulatedReceiver } from "./clips";

test("matching failures keep raw text and failed AI access pauses automatic uploads", async ({ page }) => {
  const emit = await simulatedReceiver(page, () => "San Carlos tower, request closed traffic.");
  await page.route("**/api/ground", route => route.fulfill({ status: 429, json: { error: "private" } }));
  await emit(4);
  await expect(page.getByText("Traffic matching rate limit reached", { exact: false })).toBeVisible();
  await expect(page.getByText(/request closed traffic/).first()).toBeVisible();
  await page.route("**/api/transcribe", route => route.fulfill({
    status: 503, json: { code: "access_denied", error: "private" },
  }));
  await emit(4);
  await expect(page.getByText(/AI Gateway denied access/).first()).toBeVisible();
  await expect(page.getByRole("switch", { name: "Transcribe" })).not.toBeChecked();
});
