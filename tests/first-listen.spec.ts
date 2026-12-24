import { expect, test, type Page } from "@playwright/test";

async function load(page: Page) {
  const connections: string[] = [];
  await page.route("https://d.liveatc.net/**", route => {
    connections.push(route.request().url());
    return route.fulfill({ status: 404 });
  });
  await page.route("**/api/transcribe", route => route.fulfill({ json: { configured: true } }));
  await page.route("**/api/wx?*", route => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", route => route.fulfill({ json: {
    aircraft: [{ id: "abc123", callsign: "N5432L", type: "C172", registration: "N5432L",
      lat: 40.645, lon: -73.78, altitudeFt: 1000, onGround: false, trackDeg: 212,
      groundSpeedKt: 90, verticalRateFpm: 0, squawk: null, positionAgeSec: 1 }],
    fetchedAt: Date.now(),
  } }));
  await page.goto("/");
  return connections;
}

test("guide waits for a tune, works through an offline receiver and leaves the chosen target following", async ({ page }) => {
  // Finish outside a camera animation so the guide resize follows the idle-map path.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const connections = await load(page);
  await page.getByText("Guide my first listen").click();
  const guide = page.getByRole("region", { name: "First listen" });
  await guide.getByText("Show KJFK").click();
  await expect(guide).toContainText("Transcribe sends clips");
  const airport = page.getByRole("region", { name: "KJFK airport details" });
  await expect(airport).toBeVisible();
  expect(connections).toEqual([]);
  await airport.getByRole("button", { name: /KJFK Tower/ }).click();
  await expect(guide).toContainText("Receiver offline");
  expect(connections[0]).toContain("kjfk_twr");
  // A second click can mask a missed selection. Wait for one actionable
  // control and check the resulting state within the same eight-second budget.
  await test.step("Select one visible aircraft", async () => {
    await guide.getByRole("button", { name: "Pick a target" }).click();
    await expect(guide).toContainText("4 / 4");
  }, { timeout: 8000 });
  const details = page.getByRole("region", { name: "Aircraft details" });
  await expect(details.getByRole("heading", { name: "N5432L" })).toBeVisible();
  await expect(details.getByText("Estimated map position", { exact: true })).toBeVisible();
  const follow = details.getByRole("button", { name: "Follow aircraft" });
  await follow.click();
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  const height = () => page.locator(".maplibregl-canvas").evaluate(canvas => (canvas as HTMLCanvasElement).height);
  const before = await height();
  await guide.getByText("Finish").click();
  await expect(guide).toHaveCount(0);
  await expect.poll(height).toBeGreaterThan(before);
  await expect(follow).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("contentinfo")).toContainText("KJFK Tower");
});

test("on a phone a first-time listener can skip audio and end the guide at any time", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const requests = await load(page);
  await page.getByRole("button", { name: "Settings and guide" }).click();
  await page.getByRole("button", { name: "Guide", exact: true }).click();
  await page.getByRole("dialog").getByText("Guide my first listen").click();
  const guide = page.getByRole("region", { name: "First listen" });
  await guide.getByText("Show KJFK").click();
  await expect(guide.getByText("Skip audio")).toBeInViewport({ ratio: 1 });
  await guide.getByText("Skip audio").click();
  await expect(guide).toContainText("Select an aircraft");
  await guide.getByText("End guide").click();
  await expect(guide).toHaveCount(0);
  expect(requests).toEqual([]);
});
