import { expect, test } from "@playwright/test";

import { simulatedReceiver } from "./clips";

test("a completed clip updates speech age across retries and resets on a new tune", async ({ page }) => {
  await page.clock.install();
  await page.setViewportSize({ width: 320, height: 640 });
  const receive = await simulatedReceiver(page);
  const bar = page.getByRole("contentinfo");
  await receive(2);
  await expect(bar).toContainText("Possible speech just now");
  await page.clock.fastForward(62_000);
  const indicator = bar.getByText("Possible speech 1m ago");
  await expect(indicator).toBeVisible();
  await bar.getByRole("button", { name: "Try again" }).click();
  await expect(bar.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(indicator).toBeVisible();
  for (const width of [320, 360, 420, 720, 1024]) {
    await page.setViewportSize({ width, height: 640 });
    await expect(indicator).toBeInViewport({ ratio: 0.99 });
    expect(await indicator.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }

  await bar.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(bar).toContainText("No frequency tuned");
  await page.getByRole("combobox", { name: /Search airports/ }).fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  await expect(bar.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Replay", exact: true })).toBeVisible();
  await expect(bar).not.toContainText("Possible speech");
});
