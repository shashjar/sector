import { expect, test } from "@playwright/test";
import { simulatedReceiver } from "./clips";

test("collapse and reopen the panel without losing the map or transcription preference", async ({ page }) => {
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { configured: true } }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  const toggle = page.getByRole("switch", { name: "Transcribe" });
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  const open = page.getByRole("button", { name: "Transcript", exact: true });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await page.getByRole("radio", { name: "Satellite" }).click();
  const width = () => page.locator("main").evaluate((node) => node.clientWidth);
  const original = await width();
  await panel.getByRole("button", { name: "Hide transcript" }).click();
  await expect(panel).toBeHidden();
  expect(await width()).toBeGreaterThan(original);
  await open.click();
  await expect(toggle).not.toBeChecked();
  await page.setViewportSize({ width: 390, height: 820 });
  await expect(panel).toBeHidden();
  await open.click();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await expect(toggle).not.toBeChecked();
  await page.getByRole("contentinfo").getByRole("button", { name: "Map", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Satellite" })).toBeChecked();
  await page.setViewportSize({ width: 1200, height: 820 });
  await expect(panel).toBeVisible();
});

test("a narrow cockpit keeps receiver controls reachable beside the transcript toggle", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route("https://d.liveatc.net/**", (route) => route.fulfill({ status: 404 }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) =>
    route.fulfill({ json: { aircraft: [], fetchedAt: Date.now() } }));
  await page.goto("/");
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  const footer = page.getByRole("contentinfo");
  for (const name of ["Stop", "Recenter map on KSQL", "Try again", "Transcript"]) {
    const button = footer.getByRole("button", { name });
    await expect(button).toBeInViewport({ ratio: 1 });
    await button.click({ trial: true });
  }
  await footer.getByRole("button", { name: "Transcript" }).click();
  await expect(page.getByRole("complementary")).toContainText("Feed unavailable");
  await footer.getByRole("button", { name: "Recenter map on KSQL" }).click();
  await expect(page.getByRole("complementary")).toBeHidden();
  await footer.getByRole("button", { name: "Stop" }).click();
  await expect(footer).toContainText("No frequency tuned");
});

test("clip 61 follows live unless reading history, Latest resumes tracking", async ({ page }) => {
  const receive = await simulatedReceiver(page);
  const list = page.getByRole("complementary").getByRole("list");
  const cards = list.getByRole("listitem");
  await receive(...Array(60).fill(1));
  await expect(cards).toHaveCount(60);
  await expect(cards.last()).toBeInViewport({ ratio: 0.98 });
  await receive(2);
  await expect(cards.last()).toContainText("2.0s");
  await expect(cards.last()).toBeInViewport({ ratio: 0.98 });
  await list.evaluate((node) => { node.scrollTop = 200; });
  const latest = page.getByRole("button", { name: /Latest/ });
  await expect(latest).toBeVisible();
  await receive(3);
  await expect(cards.last()).toContainText("3.0s");
  await expect(cards.last()).not.toBeInViewport();
  await latest.click();
  await expect(cards.last()).toBeInViewport({ ratio: 0.98 });
  await receive(4);
  await expect(cards.last()).toContainText("4.0s");
  await expect(cards.last()).toBeInViewport({ ratio: 0.98 });
});
