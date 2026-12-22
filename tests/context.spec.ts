import { expect, test } from "@playwright/test";

test("an abbreviated reply is suggested separately from a verified aircraft match", async ({ page }) => {
  const full = "Cessna five four three two Lima";
  const short = "Three two Lima";
  const turns = [
    { speaker: "controller", original: full + ", standby.", callsignQuote: full, callsign: "N5432L", confidence: 1, match: "matched" },
    { speaker: "aircraft", original: short + ", roger.", callsignQuote: short, callsign: null, confidence: 0, match: "unmatched", matchReason: "unresolved" },
  ];
  const text = turns.map(({ original }) => original).join(" ");
  await page.route("**/api/transcribe", (route) => route.fulfill({
    json: route.request().method() === "GET" ? { configured: true } : { text },
  }));
  await page.route("**/api/ground", (route) => route.fulfill({
    json: { transmissions: turns.map((turn) => ({ ...turn, instructions: [], runwayUnverified: false, corrected: null })) },
  }));
  await page.route("**/api/wx?*", (route) => route.fulfill({ json: { observations: [] } }));
  await page.route("**/api/traffic?*", (route) => route.fulfill({ json: {
    aircraft: [{
      id: "abc123", callsign: "N5432L", type: "C172", registration: "N5432L",
      lat: 37.513, lon: -122.25, altitudeFt: 1000, onGround: false, trackDeg: null,
      groundSpeedKt: null, verticalRateFpm: null, squawk: null, positionAgeSec: 1,
    }], fetchedAt: Date.now(),
  } }));
  await page.route("https://d.liveatc.net/**", (route) =>
    route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" }));
  await page.goto("/");
  await expect(page.getByRole("switch", { name: "Transcribe" })).toBeChecked();
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  await expect(panel).toContainText("Suggested · N5432L?", { timeout: 15000 });
  await expect(panel).toContainText(short + ", roger.");
  await expect(panel.getByRole("button", { name: /N5432L/ })).toHaveCount(1);
});
