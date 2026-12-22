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
  let connected = false;
  await page.route("https://d.liveatc.net/**", (route) => {
    if (connected) return route.fulfill({ status: 404 });
    connected = true;
    return route.fulfill({ path: "tests/fixtures/tone.mp3", contentType: "audio/mpeg" });
  });
  await page.goto("/");
  await expect(page.getByRole("switch", { name: "Transcribe" })).toBeChecked();
  await page.getByRole("combobox").fill("KSQL");
  await page.getByRole("option", { name: "Tune KSQL Tower" }).click();
  const panel = page.getByRole("complementary", { name: "Transmissions" });
  await expect(panel).toContainText("Suggested · N5432L?", { timeout: 15000 });
  await expect(panel).toContainText(short + ", roger.");
  const verified = panel.getByRole("button", { name: /N5432L/ });
  await expect(verified).toHaveCount(1);
  await verified.click();
  const aircraft = page.getByRole("region", { name: "Aircraft details" });
  await expect(aircraft).toContainText("C172");
  await expect(aircraft).toContainText("1,000 ft");
  await expect(aircraft).toContainText("Recent exchanges · 1 clip");
  await expect(aircraft).not.toContainText(short + ", roger.");
});
